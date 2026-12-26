import { spawn } from "node:child_process"
import { randomUUID } from "node:crypto"
import {
  query as sdkQuery,
  type Options,
  type PermissionMode as ClaudePermissionMode,
  type PermissionResult,
  type HookCallback,
  type PermissionUpdate,
  type Query,
  type SDKMessage,
  type SDKUserMessage,
  type SettingSource,
} from "@anthropic-ai/claude-agent-sdk"
import { SKIPPED_ANSWER, type ApprovalChoice, type Usage } from "../model/runs.ts"
import type {
  Agent,
  AgentModelInfo,
  AgentTurnHandle,
  PermissionMode,
  TurnCallbacks,
  TurnRequest,
} from "./types.ts"

const DEFAULT_IDLE_MS = 180_000
const DEFAULT_MAX_LINE_BYTES = 4 * 1024 * 1024
const DEFAULT_SETTING_SOURCES: SettingSource[] = ["user", "project", "local"]
const INTERRUPT_WAIT_MS = 1500
const MODELS_CACHE_MS = 5 * 60_000
const FALLBACK_MODELS: AgentModelInfo[] = [
  { id: "default", displayName: "Default", isDefault: true },
  { id: "opus", displayName: "Opus" },
  { id: "sonnet", displayName: "Sonnet" },
  { id: "haiku", displayName: "Haiku" },
]
const VALID_TODO_STATUSES = new Set(["pending", "in_progress", "completed", "cancelled"])

export type ClaudeQueryFn = (params: {
  prompt: string | AsyncIterable<SDKUserMessage>
  options?: Options
}) => Query

export interface ClaudeAgentOptions {
  queryFn?: ClaudeQueryFn
  executablePath?: string
  idleMs?: number
  maxLineBytes?: number
  settingSources?: SettingSource[]
  defaultMode?: PermissionMode
}

export function mapPermissionMode(mode: PermissionMode): ClaudePermissionMode {
  switch (mode) {
    case "default":
      return "default"
    case "plan":
      return "plan"
    case "accept_edits":
      return "acceptEdits"
    case "auto":
      return "auto"
  }
}

/**
 * Rewrites every permission suggestion to `destination: "session"` so approving for the
 * session in Gots never silently persists rules to disk (`localSettings`, `projectSettings`, etc.).
 */
export function sanitizeSessionSuggestions(suggestions: PermissionUpdate[]): PermissionUpdate[] {
  return suggestions.map((entry) => ({
    ...entry,
    destination: "session",
  }))
}

export function classifyClaudeError(err: unknown): string {
  const code = (err as NodeJS.ErrnoException | undefined)?.code
  const raw = err instanceof Error ? err.message : String(err ?? "Unknown Claude Code error")
  if (code === "ENOENT" || /\bENOENT\b/i.test(raw)) {
    return "Claude Code was not found. Install it and make sure 'claude' is on your PATH."
  }
  if (
    /not logged in|please run \/login|\bunauthorized\b|authentication|api key|\b401\b/i.test(raw)
  ) {
    return "Claude Code is not signed in. Run 'claude' and sign in, then try again."
  }
  if (/auto mode/i.test(raw)) {
    return raw.trim() || "Auto mode is not available for this Claude account."
  }
  return raw.trim() || "Claude Code failed unexpectedly."
}

const PLAN_DENIED_TOOLS = new Set(["Write", "Edit", "MultiEdit", "NotebookEdit"])
const READ_ONLY_COMMANDS = new Set([
  "ls",
  "pwd",
  "cat",
  "head",
  "tail",
  "wc",
  "file",
  "stat",
  "which",
  "echo",
  "rg",
  "grep",
  "find",
])
const READ_ONLY_GIT_SUBCOMMANDS = new Set([
  "status",
  "log",
  "diff",
  "show",
  "branch",
  "rev-parse",
  "ls-files",
  "grep",
  "blame",
  "tag",
])
// `git branch` and `git tag` only list when every flag is one of these and no name is given.
const GIT_LIST_FLAGS = new Set([
  "--list",
  "-l",
  "-r",
  "--remotes",
  "--all",
  "-v",
  "-vv",
  "--verbose",
  "--show-current",
  "--column",
  "--no-column",
  "--ignore-case",
  "-i",
])
const GIT_LIST_FLAGS_WITH_VALUE = new Set([
  "--contains",
  "--no-contains",
  "--merged",
  "--no-merged",
  "--points-at",
  "--sort",
  "--format",
])
// Options that write a file or run another program, even under a reading subcommand.
const GIT_WRITING_OPTION = /^(--output(=|$)|--ext-diff$|-O|--open-files-in-pager)/
const FIND_WRITING_OPTION = /^-(delete|exec|execdir|ok|okdir|fprint|fprint0|fprintf|fls)$/

function isGitListing(sub: string, args: string[]): boolean {
  const listMode = args.includes("--list") || args.includes("-l")
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (!arg.startsWith("-")) {
      if (listMode) continue
      return false
    }
    const flag = arg.split("=", 1)[0]
    if (GIT_LIST_FLAGS_WITH_VALUE.has(flag)) {
      if (!arg.includes("=") && args[i + 1] !== undefined && !args[i + 1].startsWith("-")) i++
      continue
    }
    // `-a` lists every branch, but annotates a new tag.
    if (arg === "-a" && sub === "branch") continue
    if (sub === "tag" && /^-n\d*$/.test(arg)) continue
    if (!GIT_LIST_FLAGS.has(arg)) return false
  }
  return true
}

export function isReadOnlyShellCommand(command: string): boolean {
  const trimmed = command.trim()
  if (!trimmed) return false
  if (/[><|;&`\n\r]|\$\(/.test(trimmed)) return false
  const tokens = trimmed.split(/\s+/)
  const bin = tokens[0]
  if (bin === "git") {
    const sub = tokens[1]
    if (typeof sub !== "string" || !READ_ONLY_GIT_SUBCOMMANDS.has(sub)) return false
    const args = tokens.slice(2)
    if (args.some((tok) => GIT_WRITING_OPTION.test(tok))) return false
    if (sub === "branch" || sub === "tag") return isGitListing(sub, args)
    return true
  }
  if (!READ_ONLY_COMMANDS.has(bin)) return false
  if (bin === "find" && tokens.some((tok) => FIND_WRITING_OPTION.test(tok))) return false
  if (bin === "rg" && tokens.some((tok) => tok === "--pre" || tok.startsWith("--pre="))) {
    return false
  }
  return true
}

const PLAN_SAVED_MESSAGE =
  "The plan is saved for the user to review. Stop here and end your turn; the user will switch " +
  "out of plan mode and tell you to go ahead."

/**
 * What plan mode refuses, or null. ExitPlanMode hands the plan to the host, which keeps it for the
 * user, and is refused so the turn ends in plan mode rather than starting work unasked.
 */
async function planModeRefusal(
  toolName: string,
  input: Record<string, unknown>,
  callbacks: TurnCallbacks | undefined,
): Promise<string | null> {
  if (PLAN_DENIED_TOOLS.has(toolName)) return "Plan mode does not allow modifying files."
  if (toolName === "Bash") {
    const cmd = typeof input.command === "string" ? input.command : ""
    if (!isReadOnlyShellCommand(cmd)) return "Plan mode only allows read-only commands."
  }
  if (toolName === "ExitPlanMode") {
    const plan = typeof input.plan === "string" ? input.plan : ""
    if (plan.trim() && callbacks?.savePlan) {
      await callbacks.savePlan(plan).catch(() => null)
    }
    return PLAN_SAVED_MESSAGE
  }
  return null
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

function previewOfTool(toolName: string, input: unknown): string | undefined {
  if (!isPlainRecord(input)) return undefined
  for (const key of ["command", "file_path", "path", "pattern", "query", "url"]) {
    const val = input[key]
    if (typeof val === "string" && val.trim()) {
      return val.trim().slice(0, 120)
    }
  }
  return toolName
}

function toolResultText(content: unknown): string {
  if (typeof content === "string") return content
  if (Array.isArray(content)) {
    return content
      .map((item) => {
        if (typeof item === "string") return item
        if (isPlainRecord(item) && typeof item.text === "string") return item.text
        return ""
      })
      .filter(Boolean)
      .join("\n")
  }
  if (content === undefined || content === null) return ""
  return JSON.stringify(content)
}

function sumUsage(raw: unknown): Usage | undefined {
  if (!isPlainRecord(raw)) return undefined
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0)
  // Claude reports uncached input, cache creation, and cache read separately; sum all three.
  const inputTokens =
    num(raw.input_tokens) + num(raw.cache_creation_input_tokens) + num(raw.cache_read_input_tokens)
  const outputTokens = num(raw.output_tokens)
  return {
    input_tokens: inputTokens,
    output_tokens: outputTokens,
    total_tokens: inputTokens + outputTokens,
  }
}

interface NormalizedQuestion {
  id: string
  question: string
  choices: string[]
  multiSelect: boolean
}

function normalizeQuestions(rawQuestions: unknown): NormalizedQuestion[] {
  if (!Array.isArray(rawQuestions)) return []
  return rawQuestions.flatMap((entry, idx) => {
    if (!isPlainRecord(entry) || typeof entry.question !== "string" || !entry.question.trim()) {
      return []
    }
    const options = Array.isArray(entry.options) ? entry.options : []
    const choices = options
      .map((opt) => {
        if (typeof opt === "string") return opt.trim()
        if (isPlainRecord(opt) && typeof opt.label === "string") return opt.label.trim()
        return ""
      })
      .filter(Boolean)
    return [
      {
        id: typeof entry.id === "string" && entry.id ? entry.id : `q${idx}`,
        question: entry.question.trim(),
        choices,
        multiSelect: entry.multiSelect === true || entry.multi_select === true,
      },
    ]
  })
}

function raceWithAbort<T>(promise: Promise<T>, signal: AbortSignal, fallback: T): Promise<T> {
  if (signal.aborted) return Promise.resolve(fallback)
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => resolve(fallback)
    signal.addEventListener("abort", onAbort, { once: true })
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort)
        resolve(value)
      },
      (err) => {
        signal.removeEventListener("abort", onAbort)
        reject(err)
      },
    )
  })
}

class AsyncChannel<T> implements AsyncIterable<T> {
  #queue: T[] = []
  #waiters: Array<(res: IteratorResult<T>) => void> = []
  #closed = false

  push(item: T): void {
    if (this.#closed) return
    const waiter = this.#waiters.shift()
    if (waiter) waiter({ value: item, done: false })
    else this.#queue.push(item)
  }

  close(): void {
    if (this.#closed) return
    this.#closed = true
    while (this.#waiters.length > 0) {
      this.#waiters.shift()!({ value: undefined, done: true })
    }
  }

  [Symbol.asyncIterator](): AsyncIterator<T> {
    return {
      next: () => {
        if (this.#queue.length > 0) {
          return Promise.resolve({ value: this.#queue.shift()!, done: false })
        }
        if (this.#closed) {
          return Promise.resolve({ value: undefined, done: true })
        }
        return new Promise((resolve) => this.#waiters.push(resolve))
      },
      return: () => {
        this.close()
        return Promise.resolve({ value: undefined, done: true })
      },
    }
  }
}

interface ActiveClaudeTurn {
  callbacks: TurnCallbacks
  output: string
  pendingThinking: string
  emittedThinkingForMsg: Set<string>
  streamedTextForMsg: Set<string>
  currentStreamMsgId: string
  emittedToolStarts: Set<string>
  emittedToolEnds: Set<string>
  clarifyToolIds: Set<string>
  toolNames: Map<string, string>
  todoPayloads: Map<
    string,
    { revision: number; todos: Array<{ id: string; content: string; status: string }> }
  >
  accumulatedUsage?: Usage
  outputAtLastResult: number
  stopping: boolean
  settled: boolean
  resolveDone: () => void
  done: Promise<void>
}

interface WarmSession {
  key: string
  cwd: string
  additionalDirsKey: string
  instructions: string
  mode: PermissionMode
  model?: string
  agentSessionId?: string
  childPid?: number
  channel: AsyncChannel<SDKUserMessage>
  query: Query
  abortController: AbortController
  idleTimer?: ReturnType<typeof setTimeout>
  activeTurn?: ActiveClaudeTurn
  closed: boolean
}

function makeUserMessage(prompt: string, sessionId?: string): SDKUserMessage {
  return {
    type: "user",
    message: { role: "user", content: prompt },
    parent_tool_use_id: null,
    uuid: randomUUID(),
    session_id: sessionId ?? "",
  } as SDKUserMessage
}

function addUsage(a?: Usage, b?: Usage): Usage | undefined {
  if (!a && !b) return undefined
  const input = (a?.input_tokens ?? 0) + (b?.input_tokens ?? 0)
  const output = (a?.output_tokens ?? 0) + (b?.output_tokens ?? 0)
  return { input_tokens: input, output_tokens: output, total_tokens: input + output }
}

export class ClaudeAgent implements Agent {
  readonly kind = "claude" as const
  #queryFn: ClaudeQueryFn
  #executablePath?: string
  #idleMs: number
  #maxLineBytes: number
  #settingSources: SettingSource[]
  #defaultMode: PermissionMode
  #sessions = new Map<string, WarmSession>()
  #todoRevisionByKey = new Map<string, number>()
  #tasksByKey = new Map<string, Array<{ id: string; content: string; status: string }>>()
  #cachedModels?: { at: number; models: AgentModelInfo[] }

  constructor(options: ClaudeAgentOptions = {}) {
    this.#queryFn = options.queryFn ?? sdkQuery
    this.#executablePath = options.executablePath
    this.#idleMs = options.idleMs ?? DEFAULT_IDLE_MS
    this.#maxLineBytes = options.maxLineBytes ?? DEFAULT_MAX_LINE_BYTES
    this.#settingSources = options.settingSources ?? [...DEFAULT_SETTING_SOURCES]
    this.#defaultMode = options.defaultMode ?? "default"
  }

  #clearIdle(session: WarmSession): void {
    if (session.idleTimer) {
      clearTimeout(session.idleTimer)
      session.idleTimer = undefined
    }
  }

  #scheduleIdle(session: WarmSession): void {
    this.#clearIdle(session)
    if (session.closed || session.activeTurn) return
    session.idleTimer = setTimeout(() => {
      this.#closeSession(session)
    }, this.#idleMs)
    session.idleTimer.unref?.()
  }

  #closeSession(session: WarmSession): void {
    if (session.closed) return
    session.closed = true
    this.#clearIdle(session)
    if (this.#sessions.get(session.key) === session) {
      this.#sessions.delete(session.key)
    }
    session.channel.close()
    try {
      session.query.close()
    } catch {
      // Process may already be closed.
    }
    try {
      session.abortController.abort()
    } catch {
      // Ignore abort listener errors.
    }
  }

  async #finishTurn(
    session: WarmSession,
    turn: ActiveClaudeTurn,
    event:
      | { type: "completed"; output: string; usage?: Usage; sessionId?: string }
      | { type: "cancelled"; output?: string; usage?: Usage; sessionId?: string }
      | { type: "failed"; error: string; output?: string; usage?: Usage; sessionId?: string },
  ): Promise<void> {
    if (turn.settled) return
    turn.settled = true
    if (session.activeTurn === turn) {
      session.activeTurn = undefined
    }
    await turn.callbacks.emit(event)
    turn.resolveDone()
  }

  #createSession(
    key: string,
    request: TurnRequest,
    mode: PermissionMode,
    resumeId?: string,
  ): WarmSession {
    const channel = new AsyncChannel<SDKUserMessage>()
    const abortController = new AbortController()
    const additionalDirsKey = (request.additionalDirectories ?? []).join("\0")
    const session: WarmSession = {
      key,
      cwd: request.cwd,
      additionalDirsKey,
      instructions: request.instructions ?? "",
      mode,
      model: request.model,
      agentSessionId: resumeId,
      channel,
      query: undefined as unknown as Query,
      abortController,
      closed: false,
    }

    const canUseTool: NonNullable<Options["canUseTool"]> = async (
      toolName,
      input,
      toolOptions,
    ): Promise<PermissionResult | null> => {
      const turn = session.activeTurn
      if (!turn || turn.settled || turn.stopping || turn.callbacks.isStopping()) {
        return { behavior: "deny", message: "Turn cancelled." }
      }

      if (toolName === "AskUserQuestion") {
        const rawQuestions = Array.isArray(input.questions) ? input.questions : []
        const questions = normalizeQuestions(rawQuestions)
        const toolCallId = toolOptions.toolUseID
        turn.clarifyToolIds.add(toolCallId)
        if (!turn.emittedToolStarts.has(toolCallId)) {
          turn.emittedToolStarts.add(toolCallId)
          await turn.callbacks.emit({
            type: "tool_started",
            toolCallId,
            tool: "clarify",
            argumentsJson: JSON.stringify({
              questions: questions.map((q) => ({
                id: q.id,
                question: q.question,
                choices: q.choices,
                multi_select: q.multiSelect,
              })),
            }),
            preview: questions[0]?.question,
          })
        }

        const answers: Record<string, string> = {}
        const responses: Array<{
          question: string
          choices_offered: string[] | null
          status: "answered" | "skipped" | "unanswered"
          user_response: string | string[] | null
        }> = []

        for (const q of questions) {
          const rawAnswer = await raceWithAbort(
            turn.callbacks.requestClarify({
              question: q.question,
              choices: q.choices,
              multiSelect: q.multiSelect,
              questionCount: questions.length,
            }),
            toolOptions.signal,
            null,
          )
          if (rawAnswer === null || turn.stopping || turn.callbacks.isStopping()) {
            if (!turn.emittedToolEnds.has(toolCallId)) {
              turn.emittedToolEnds.add(toolCallId)
              await turn.callbacks.emit({
                type: "tool_completed",
                toolCallId,
                tool: "clarify",
                result: JSON.stringify({ responses, outcome: "cancelled" }),
                error: true,
              })
            }
            return { behavior: "deny", message: "Question cancelled.", interrupt: true }
          }
          if (rawAnswer === SKIPPED_ANSWER || !rawAnswer.trim()) {
            responses.push({
              question: q.question,
              choices_offered: q.choices.length ? q.choices : null,
              status: "skipped",
              user_response: null,
            })
            continue
          }
          if (q.multiSelect) {
            let picks: string[]
            try {
              const parsed: unknown = JSON.parse(rawAnswer)
              picks = Array.isArray(parsed) ? parsed.map(String) : [rawAnswer]
            } catch {
              picks = [rawAnswer]
            }
            responses.push({
              question: q.question,
              choices_offered: q.choices.length ? q.choices : null,
              status: "answered",
              user_response: picks,
            })
            answers[q.question] = picks.join(", ")
          } else {
            responses.push({
              question: q.question,
              choices_offered: q.choices.length ? q.choices : null,
              status: "answered",
              user_response: rawAnswer,
            })
            answers[q.question] = rawAnswer
          }
        }

        if (!turn.emittedToolEnds.has(toolCallId)) {
          turn.emittedToolEnds.add(toolCallId)
          await turn.callbacks.emit({
            type: "tool_completed",
            toolCallId,
            tool: "clarify",
            result: JSON.stringify({ responses, outcome: "submitted" }),
            error: false,
          })
        }
        return {
          behavior: "allow",
          updatedInput: { ...input, questions: rawQuestions, answers },
        }
      }

      if (session.mode === "plan") {
        const refusal = await planModeRefusal(toolName, input, turn.callbacks)
        if (refusal) return { behavior: "deny", message: refusal }
      }

      const canSession =
        Boolean(toolOptions.suggestions?.length) &&
        !toolOptions.autoModeUnchecked &&
        !toolOptions.suppressAlwaysAllowRule
      const choices: ApprovalChoice[] = canSession ? ["once", "session", "deny"] : ["once", "deny"]
      const command = previewOfTool(toolName, input) ?? toolName
      const description =
        typeof input.description === "string"
          ? input.description
          : typeof toolOptions.description === "string"
            ? toolOptions.description
            : undefined

      const choice = await raceWithAbort(
        turn.callbacks.requestApproval({ command, description, choices }),
        toolOptions.signal,
        "deny" as ApprovalChoice,
      )

      if (choice === "deny" || turn.stopping || turn.callbacks.isStopping()) {
        return { behavior: "deny", message: "The user denied this tool call." }
      }
      if (choice === "session" && canSession && toolOptions.suggestions) {
        return {
          behavior: "allow",
          updatedInput: input,
          updatedPermissions: sanitizeSessionSuggestions(toolOptions.suggestions),
        }
      }
      return { behavior: "allow", updatedInput: input }
    }

    // canUseTool is skipped for calls an allow rule or auto mode approves, so plan mode's refusals
    // also run as a PreToolUse hook, which always runs.
    const planGuard: HookCallback = async (hookInput) => {
      if (session.mode !== "plan" || hookInput.hook_event_name !== "PreToolUse") return {}
      const toolInput = isPlainRecord(hookInput.tool_input) ? hookInput.tool_input : {}
      const turn = session.activeTurn
      const callbacks = turn && !turn.settled ? turn.callbacks : undefined
      const refusal = await planModeRefusal(hookInput.tool_name, toolInput, callbacks)
      if (!refusal) return {}
      return {
        hookSpecificOutput: {
          hookEventName: "PreToolUse",
          permissionDecision: "deny",
          permissionDecisionReason: refusal,
        },
      }
    }

    const queryOptions: Options = {
      cwd: request.cwd,
      includePartialMessages: true,
      persistSession: true,
      permissionMode: mapPermissionMode(mode),
      settingSources: this.#settingSources,
      ...(this.#executablePath ? { pathToClaudeCodeExecutable: this.#executablePath } : {}),
      ...(resumeId ? { resume: resumeId } : {}),
      ...(request.model ? { model: request.model } : {}),
      ...(request.additionalDirectories?.length
        ? { additionalDirectories: request.additionalDirectories }
        : {}),
      ...(request.instructions
        ? {
            systemPrompt: {
              type: "preset" as const,
              preset: "claude_code" as const,
              append: request.instructions,
            },
          }
        : {}),
      abortController,
      canUseTool,
      hooks: { PreToolUse: [{ hooks: [planGuard], onFailure: "block" }] },
      env: {
        ...process.env,
        CLAUDE_CODE_ENABLE_TODO_TOOLS: process.env.CLAUDE_CODE_ENABLE_TODO_TOOLS ?? "1",
        CLAUDE_CODE_ENABLE_TASKS: process.env.CLAUDE_CODE_ENABLE_TASKS ?? "0",
      },
      spawnClaudeCodeProcess: (spawnOpts) => {
        const child = spawn(spawnOpts.command, spawnOpts.args, {
          cwd: spawnOpts.cwd,
          env: spawnOpts.env,
          signal: spawnOpts.signal,
          stdio: ["pipe", "pipe", "pipe"],
        })
        child.stderr?.resume()
        if (typeof child.pid === "number") {
          const pid = child.pid
          session.childPid = pid
          child.once("exit", () => {
            if (session.childPid === pid) session.childPid = undefined
          })
          const active = session.activeTurn
          if (active && !active.settled) {
            active.callbacks.emit({ type: "child_pid", pid }).catch(() => {})
          }
        }
        return child
      },
    }

    session.query = this.#queryFn({ prompt: channel, options: queryOptions })
    this.#sessions.set(key, session)
    return session
  }

  #startPump(session: WarmSession): void {
    void (async () => {
      try {
        for await (const raw of session.query) {
          const turn = session.activeTurn
          if (!isPlainRecord(raw) || typeof raw.type !== "string") {
            throw new Error("Claude Code sent a malformed message.")
          }
          const msg = raw as unknown as SDKMessage & Record<string, unknown>

          if (typeof msg.session_id === "string" && msg.session_id) {
            if (session.agentSessionId !== msg.session_id) {
              session.agentSessionId = msg.session_id
              if (turn && !turn.settled) {
                await turn.callbacks.emit({ type: "session_id", sessionId: msg.session_id })
              }
            }
          }

          if (msg.type === "system" && msg.subtype === "init") {
            const actualMode =
              typeof msg.permissionMode === "string" ? msg.permissionMode : undefined
            if (session.mode === "auto" && actualMode !== "auto") {
              const reason = `Auto mode is not available for this Claude account (received '${actualMode ?? "unknown"}').`
              this.#closeSession(session)
              if (turn) await this.#finishTurn(session, turn, { type: "failed", error: reason })
              return
            }
            continue
          }

          if (!turn || turn.settled) continue

          if (msg.type === "stream_event" && isPlainRecord(msg.event)) {
            const ev = msg.event
            if (ev.type === "message_start" && isPlainRecord(ev.message)) {
              if (typeof ev.message.id === "string") {
                turn.currentStreamMsgId = ev.message.id
              }
            }
            const msgId =
              (typeof msg.api_message_id === "string" && msg.api_message_id) ||
              turn.currentStreamMsgId
            if (ev.type === "content_block_delta" && isPlainRecord(ev.delta)) {
              if (ev.delta.type === "text_delta" && typeof ev.delta.text === "string") {
                const byteLen = Buffer.byteLength(ev.delta.text, "utf8")
                if (byteLen > this.#maxLineBytes) {
                  throw new Error("Agent output exceeded the maximum allowed size.")
                }
                if (ev.delta.text) {
                  turn.output += ev.delta.text
                  if (msgId) turn.streamedTextForMsg.add(msgId)
                  await turn.callbacks.emit({ type: "delta", text: ev.delta.text })
                }
              } else if (
                ev.delta.type === "thinking_delta" &&
                typeof ev.delta.thinking === "string"
              ) {
                turn.pendingThinking += ev.delta.thinking
              }
            } else if (ev.type === "content_block_stop") {
              if (turn.pendingThinking.trim()) {
                if (msgId) turn.emittedThinkingForMsg.add(msgId)
                const text = turn.pendingThinking.trim()
                turn.pendingThinking = ""
                await turn.callbacks.emit({ type: "reasoning", text })
              }
            } else if (ev.type === "message_stop") {
              turn.currentStreamMsgId = ""
            }
            // Ignore stream_event content_block_start for tool_use: its input is `{}` (Task 1 finding #1).
            continue
          }

          if (msg.type === "assistant" && isPlainRecord(msg.message)) {
            const message = msg.message
            const msgId = typeof message.id === "string" ? message.id : ""
            const content = Array.isArray(message.content) ? message.content : []
            const pendingCalls: Array<{
              toolCallId: string
              tool: string
              argumentsJson: string
              preview?: string
            }> = []
            for (const block of content) {
              if (!isPlainRecord(block)) continue
              if (
                block.type === "tool_use" &&
                typeof block.id === "string" &&
                typeof block.name === "string"
              ) {
                // AskUserQuestion is owned by canUseTool so it emits once as Hermes `clarify`.
                if (block.name === "AskUserQuestion") continue
                if (turn.emittedToolStarts.has(block.id)) continue
                turn.emittedToolStarts.add(block.id)
                const inputObj = isPlainRecord(block.input) ? block.input : {}
                if (block.name === "TodoWrite") {
                  const rawTodos = Array.isArray(inputObj.todos) ? inputObj.todos : []
                  const todos = rawTodos.flatMap((entry, idx) => {
                    if (!isPlainRecord(entry)) return []
                    const contentText =
                      typeof entry.content === "string" ? entry.content.trim() : ""
                    const status = typeof entry.status === "string" ? entry.status : ""
                    if (!contentText || !VALID_TODO_STATUSES.has(status)) return []
                    return [{ id: String(idx + 1), content: contentText, status }]
                  })
                  const revision = (this.#todoRevisionByKey.get(session.key) ?? 0) + 1
                  this.#todoRevisionByKey.set(session.key, revision)
                  turn.toolNames.set(block.id, "todo_list")
                  turn.todoPayloads.set(block.id, { revision, todos })
                  pendingCalls.push({
                    toolCallId: block.id,
                    tool: "todo_list",
                    argumentsJson: JSON.stringify({ todos }),
                    preview: `planning ${todos.length} task(s)`,
                  })
                  continue
                }
                if (block.name === "TaskCreate") {
                  const subject =
                    typeof inputObj.subject === "string" ? inputObj.subject.trim() : ""
                  const description =
                    typeof inputObj.description === "string" ? inputObj.description.trim() : ""
                  const title = subject || description
                  const tasks = [...(this.#tasksByKey.get(session.key) ?? [])]
                  if (title) {
                    const maxId = tasks.reduce((max, t) => {
                      const n = Number.parseInt(t.id, 10)
                      return Number.isFinite(n) ? Math.max(max, n) : max
                    }, 0)
                    tasks.push({ id: String(maxId + 1), content: title, status: "pending" })
                    this.#tasksByKey.set(session.key, tasks)
                  }
                  const revision = (this.#todoRevisionByKey.get(session.key) ?? 0) + 1
                  this.#todoRevisionByKey.set(session.key, revision)
                  turn.toolNames.set(block.id, "todo_list")
                  turn.todoPayloads.set(block.id, { revision, todos: tasks })
                  pendingCalls.push({
                    toolCallId: block.id,
                    tool: "todo_list",
                    argumentsJson: JSON.stringify({ todos: tasks }),
                    preview: `planning ${tasks.length} task(s)`,
                  })
                  continue
                }
                if (block.name === "TaskUpdate") {
                  const rawId = inputObj.taskId ?? inputObj.id
                  const targetId =
                    typeof rawId === "string" || typeof rawId === "number" ? String(rawId) : ""
                  const tasks = [...(this.#tasksByKey.get(session.key) ?? [])].map((t) => ({
                    ...t,
                  }))
                  const found = tasks.find((t) => t.id === targetId)
                  if (found) {
                    const rawStatus =
                      typeof inputObj.status === "string" ? inputObj.status.trim() : ""
                    if (rawStatus === "deleted") {
                      found.status = "cancelled"
                    } else if (VALID_TODO_STATUSES.has(rawStatus)) {
                      found.status = rawStatus
                    }
                    const nextTitle =
                      typeof inputObj.subject === "string" && inputObj.subject.trim()
                        ? inputObj.subject.trim()
                        : typeof inputObj.description === "string" && inputObj.description.trim()
                          ? inputObj.description.trim()
                          : ""
                    if (nextTitle) found.content = nextTitle
                    this.#tasksByKey.set(session.key, tasks)
                  }
                  const revision = (this.#todoRevisionByKey.get(session.key) ?? 0) + 1
                  this.#todoRevisionByKey.set(session.key, revision)
                  turn.toolNames.set(block.id, "todo_list")
                  turn.todoPayloads.set(block.id, { revision, todos: tasks })
                  pendingCalls.push({
                    toolCallId: block.id,
                    tool: "todo_list",
                    argumentsJson: JSON.stringify({ todos: tasks }),
                    preview: `planning ${tasks.length} task(s)`,
                  })
                  continue
                }
                turn.toolNames.set(block.id, block.name)
                pendingCalls.push({
                  toolCallId: block.id,
                  tool: block.name,
                  argumentsJson: JSON.stringify(inputObj),
                  preview: previewOfTool(block.name, inputObj),
                })
              } else if (block.type === "thinking" && typeof block.thinking === "string") {
                const text = block.thinking.trim()
                if (
                  text &&
                  !turn.emittedThinkingForMsg.has(msgId) &&
                  !turn.pendingThinking.trim()
                ) {
                  if (msgId) turn.emittedThinkingForMsg.add(msgId)
                  await turn.callbacks.emit({ type: "reasoning", text })
                }
              } else if (block.type === "text" && typeof block.text === "string") {
                if (Buffer.byteLength(block.text, "utf8") > this.#maxLineBytes) {
                  throw new Error("Agent output exceeded the maximum allowed size.")
                }
                if (block.text && !turn.streamedTextForMsg.has(msgId)) {
                  turn.output += block.text
                  await turn.callbacks.emit({ type: "delta", text: block.text })
                }
              }
            }
            if (pendingCalls.length === 1) {
              await turn.callbacks.emit({ type: "tool_started", ...pendingCalls[0] })
            } else if (pendingCalls.length > 1) {
              await turn.callbacks.emit({ type: "tool_batch_started", calls: pendingCalls })
            }
            continue
          }

          if (msg.type === "user" && isPlainRecord(msg.message)) {
            const content = Array.isArray(msg.message.content) ? msg.message.content : []
            for (const block of content) {
              if (!isPlainRecord(block) || block.type !== "tool_result") continue
              const toolCallId = typeof block.tool_use_id === "string" ? block.tool_use_id : ""
              if (!toolCallId) continue
              if (turn.clarifyToolIds.has(toolCallId) || turn.emittedToolEnds.has(toolCallId)) {
                continue
              }
              const tool = turn.toolNames.get(toolCallId) ?? "tool"
              const todoPayload = turn.todoPayloads.get(toolCallId)
              if (todoPayload && !block.is_error) {
                turn.emittedToolEnds.add(toolCallId)
                await turn.callbacks.emit({
                  type: "tool_completed",
                  toolCallId,
                  tool: "todo_list",
                  result: JSON.stringify(todoPayload),
                  error: false,
                  preview: `${todoPayload.todos.length} task(s)`,
                })
                continue
              }
              const result = toolResultText(block.content)
              if (Buffer.byteLength(result, "utf8") > this.#maxLineBytes) {
                throw new Error("Agent output exceeded the maximum allowed size.")
              }
              turn.emittedToolEnds.add(toolCallId)
              await turn.callbacks.emit({
                type: "tool_completed",
                toolCallId,
                tool,
                result,
                error: Boolean(block.is_error),
                preview: result ? result.slice(0, 120) : undefined,
              })
            }
            continue
          }

          if (msg.type === "result") {
            if (turn.pendingThinking.trim()) {
              const text = turn.pendingThinking.trim()
              turn.pendingThinking = ""
              await turn.callbacks.emit({ type: "reasoning", text })
            }
            const usage = addUsage(turn.accumulatedUsage, sumUsage(msg.usage))
            turn.accumulatedUsage = usage
            const sessionId = session.agentSessionId
            if (turn.stopping || turn.callbacks.isStopping()) {
              // Task 1 finding #4: suppress Claude's `[ede_diagnostic]` string on intentional interrupt.
              await this.#finishTurn(session, turn, {
                type: "cancelled",
                output: turn.output,
                usage,
                sessionId,
              })
              this.#closeSession(session)
              return
            }
            if (msg.is_error || msg.subtype !== "success") {
              const errors = Array.isArray(msg.errors)
                ? msg.errors.filter((e): e is string => typeof e === "string" && Boolean(e.trim()))
                : []
              const resultMsg =
                typeof msg.result === "string" && msg.result.trim() ? msg.result.trim() : ""
              const rawError =
                errors.join("; ") || resultMsg || String(msg.subtype || "Claude Code failed")
              await this.#finishTurn(session, turn, {
                type: "failed",
                error: classifyClaudeError(rawError),
                output: turn.output,
                usage,
                sessionId,
              })
              this.#closeSession(session)
              return
            }
            const queuedTurns =
              typeof msg.queued_turn_count === "number" && Number.isFinite(msg.queued_turn_count)
                ? msg.queued_turn_count
                : 0
            if (
              turn.output.length === turn.outputAtLastResult &&
              typeof msg.result === "string" &&
              msg.result
            ) {
              turn.output += msg.result
              await turn.callbacks.emit({ type: "delta", text: msg.result })
            }
            turn.outputAtLastResult = turn.output.length
            if (queuedTurns > 0) {
              continue
            }
            const finalOutput = turn.output || (typeof msg.result === "string" ? msg.result : "")
            await this.#finishTurn(session, turn, {
              type: "completed",
              output: finalOutput,
              usage,
              sessionId,
            })
            this.#scheduleIdle(session)
          }
        }
      } catch (err) {
        const turn = session.activeTurn
        this.#closeSession(session)
        if (turn && !turn.settled) {
          if (turn.stopping || turn.callbacks.isStopping()) {
            await this.#finishTurn(session, turn, {
              type: "cancelled",
              output: turn.output,
              sessionId: session.agentSessionId,
            })
          } else {
            await this.#finishTurn(session, turn, {
              type: "failed",
              error: classifyClaudeError(err),
              output: turn.output,
              sessionId: session.agentSessionId,
            })
          }
        }
      } finally {
        const turn = session.activeTurn
        this.#closeSession(session)
        if (turn && !turn.settled) {
          if (turn.stopping || turn.callbacks.isStopping()) {
            await this.#finishTurn(session, turn, {
              type: "cancelled",
              output: turn.output,
              sessionId: session.agentSessionId,
            })
          } else {
            await this.#finishTurn(session, turn, {
              type: "failed",
              error: "Claude Code ended unexpectedly.",
              output: turn.output,
              sessionId: session.agentSessionId,
            })
          }
        }
      }
    })()
  }

  startTurn(request: TurnRequest, callbacks: TurnCallbacks): AgentTurnHandle {
    const key = `${request.profile}\0${request.sessionId}`
    const mode = request.mode ?? this.#defaultMode
    const additionalDirsKey = (request.additionalDirectories ?? []).join("\0")
    let session = this.#sessions.get(key)
    let created = false

    if (
      !session ||
      session.closed ||
      session.cwd !== request.cwd ||
      session.additionalDirsKey !== additionalDirsKey ||
      session.instructions !== (request.instructions ?? "") ||
      session.mode !== mode ||
      session.model !== request.model
    ) {
      const prevSessionId = session?.agentSessionId
      if (session) this.#closeSession(session)
      try {
        session = this.#createSession(key, request, mode, request.resumeSessionId ?? prevSessionId)
      } catch (err) {
        const done = Promise.resolve()
          .then(() =>
            callbacks.emit({
              type: "failed",
              error: classifyClaudeError(err),
              sessionId: request.resumeSessionId ?? prevSessionId,
            }),
          )
          .catch(() => {})
        return { done, stop: async () => {} }
      }
      created = true
    } else {
      this.#clearIdle(session)
    }

    let resolveDone!: () => void
    const done = new Promise<void>((resolve) => {
      resolveDone = resolve
    })
    const turn: ActiveClaudeTurn = {
      callbacks,
      output: "",
      pendingThinking: "",
      emittedThinkingForMsg: new Set(),
      streamedTextForMsg: new Set(),
      currentStreamMsgId: "",
      emittedToolStarts: new Set(),
      emittedToolEnds: new Set(),
      clarifyToolIds: new Set(),
      toolNames: new Map(),
      todoPayloads: new Map(),
      outputAtLastResult: 0,
      stopping: false,
      settled: false,
      resolveDone,
      done,
    }
    session.activeTurn = turn
    if (typeof session.childPid === "number") {
      turn.callbacks.emit({ type: "child_pid", pid: session.childPid }).catch(() => {})
    }

    if (created) {
      this.#startPump(session)
    }
    session.channel.push(makeUserMessage(request.prompt, session.agentSessionId))

    const stop = async () => {
      if (turn.settled) return
      turn.stopping = true
      try {
        await Promise.race([
          session.query.interrupt(),
          new Promise((resolve) => setTimeout(resolve, INTERRUPT_WAIT_MS)),
        ])
      } catch {
        // Proceed to closing the session.
      }
      await Promise.race([
        turn.done,
        new Promise((resolve) => setTimeout(resolve, INTERRUPT_WAIT_MS)),
      ])
      this.#closeSession(session)
      if (!turn.settled) {
        await this.#finishTurn(session, turn, {
          type: "cancelled",
          output: turn.output,
          sessionId: session.agentSessionId,
        })
      }
    }

    const steer = async (text: string): Promise<boolean> => {
      if (turn.settled || turn.stopping || session.closed || turn.callbacks.isStopping()) {
        return false
      }
      session.channel.push(makeUserMessage(text, session.agentSessionId))
      return true
    }

    return { done, stop, steer }
  }

  async listModels(): Promise<AgentModelInfo[]> {
    if (this.#cachedModels && Date.now() - this.#cachedModels.at < MODELS_CACHE_MS) {
      return this.#cachedModels.models
    }
    const warm = [...this.#sessions.values()].find(
      (s) => !s.closed && typeof s.query.supportedModels === "function",
    )
    if (warm) {
      try {
        const listed = await warm.query.supportedModels()
        if (Array.isArray(listed) && listed.length > 0) {
          const models: AgentModelInfo[] = listed
            .filter((entry) => typeof entry?.value === "string" && entry.value.trim())
            .map((entry, idx) => ({
              id: entry.value,
              displayName:
                typeof entry.displayName === "string" && entry.displayName.trim()
                  ? entry.displayName.trim()
                  : entry.value,
              ...(typeof entry.resolvedModel === "string" && entry.resolvedModel
                ? { resolvedModel: entry.resolvedModel }
                : {}),
              ...(entry.value === "default" || idx === 0 ? { isDefault: true } : {}),
            }))
          if (models.length > 0) {
            this.#cachedModels = { at: Date.now(), models }
            return models
          }
        }
      } catch {
        // Fall back to static list if live query refuses.
      }
    }
    return FALLBACK_MODELS.map((m) => ({ ...m }))
  }

  async shutdown(): Promise<void> {
    const sessions = [...this.#sessions.values()]
    for (const session of sessions) {
      if (session.activeTurn) {
        session.activeTurn.stopping = true
      }
      this.#closeSession(session)
      if (session.activeTurn && !session.activeTurn.settled) {
        await this.#finishTurn(session, session.activeTurn, {
          type: "cancelled",
          output: session.activeTurn.output,
          sessionId: session.agentSessionId,
        })
      }
    }
  }
}
