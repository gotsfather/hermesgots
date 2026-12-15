/**
 * A thread's turns as the rows the redesign's chat draws: your message, the work it set off as one
 * line per stretch of calls, the bot's words, and a card for each helper it set to work. A turn's row
 * ids come from its place in the thread, so they hold from one read to the next.
 */
import type { ToolEvent, Unsent } from "../lib/db.ts"
import { thinkingLabel, type ReasoningRun } from "../lib/thinking.ts"
import { activityOf, kindOf, phrases, todoTarget, type Kind } from "../lib/tools.ts"
import { fileNameOf } from "../lib/media-kind.ts"
import { TODO_TOOLS } from "../lib/tool-preview.ts"
import { readEnvelope } from "../lib/json-envelope.ts"
import { oneLine } from "../lib/words.ts"

import { cardsByPart, type Card } from "./agents.ts"
import { drawsRequest, type Turn } from "./fold.ts"
import { toolOf } from "./messages.ts"

/** One step of a work line: plain words, and the call behind it for "Show the technical bits". */
export interface Step {
  t: string
  /** The call behind the step, shown under "Show the technical bits". */
  d?: string
}

export type ChatRow =
  | { k: "day"; id: string; t: string }
  /** Your message, and the names of the files it carried. */
  | { k: "me"; id: string; t: string; files?: string[] }
  /** A message that never reached the host, with its row so it can be sent again or removed. */
  | { k: "unsent"; id: string; t: string; row: Unsent }
  | { k: "bot"; id: string; t: string; caret?: boolean; stopped?: boolean }
  | { k: "work"; id: string; title: string; steps: Step[]; done: boolean; stopped?: boolean }
  | { k: "helper"; id: string; t: string; sub: string }
  /** The host gave up on the turn: its words, and the request to ask again. */
  | { k: "failed"; id: string; t: string; request: string }
  /** A message the plugin holds until the reply is over. */
  | { k: "queued"; id: string; t: string; pending?: boolean }
  /** What you answered a prompt with: "You allowed it once". */
  | { k: "answer"; id: string; t: string; deny?: boolean }

export interface RowsInput {
  turns: Turn[]
  /** The helper cards of each turn, as `cardsOf` matched them. */
  cards?: Card[][]
  /** Messages a send could not get to the host, drawn at the end. */
  unsent?: Unsent[]
  /** The last turn is still being written. */
  running?: boolean
  /** Turns you stopped, by their place in the thread. */
  stopped?: ReadonlySet<number>
  /** Where the first turn stands, so ids hold while older turns are read in above. */
  origin?: number
  /** Today, for the day lines. */
  now?: number
  /** What you answered the bot's prompts with, under the turn that asked. */
  answers?: AnswerMark[]
  /** Messages the plugin holds for after the reply, drawn at the very end. */
  queued?: { id: string; text: string; pending?: boolean }[]
  /**
   * The thinking this device watched, by the row that opened each turn (`ThreadState.thinking`, ADR
   * 0038): a transcript carries the thought but not how long it took.
   */
  thinking?: Record<string, ReasoningRun[]>
}

/**
 * A prompt's answer, tied to its turn by its place in the thread (`origin` plus its index), which
 * holds when the transcript replaces the live turn and as older turns are read in above.
 */
export interface AnswerMark {
  turn: number
  text: string
  deny?: boolean
  said?: string
}

const DAY = 86_400_000

/** "Today", "Yesterday", else the date. */
export function dayLabel(at: number, now: number): string {
  const day = (ms: number) => {
    const d = new Date(ms)
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  }
  const gap = Math.round((day(now) - day(at)) / DAY)
  if (gap <= 0) return "Today"
  if (gap === 1) return "Yesterday"
  return new Date(at).toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(new Date(at).getFullYear() === new Date(now).getFullYear() ? {} : { year: "numeric" }),
  })
}

/** The kinds of call that work on a file, which a step names by the file. */
const FILE_KINDS = new Set(["read", "created", "edited"])

/** What a call ran on, as a step names it: a file's name, a todo call's count, else nothing. */
function targetOf(tool: ToolEvent, kind: Kind) {
  if (TODO_TOOLS.has(tool.tool)) return todoTarget(tool)
  const label = (tool.label ?? "").trim()
  if (!label || label === tool.tool || readEnvelope(label)) return ""
  return FILE_KINDS.has(kind.id) ? fileNameOf(label) : ""
}

/** One call as a step: "Read backup.log", "Ran a command", with the call itself as the detail. */
export function stepOf(tool: ToolEvent): Step {
  const kind = kindOf(tool)
  const target = targetOf(tool, kind)
  const t = target
    ? `${tool.status === "running" ? kind.doing : kind.verb} ${target}`
    : (activityOf(tool) ?? tool.tool)
  const d = (tool.label ?? "").trim()
  return d && d !== tool.tool ? { t, d } : { t }
}

/** "Ran 2 commands, read a file": the stretch's calls, each kind once. */
export function titleOf(tools: ToolEvent[]): string {
  const said = phrases(tools)
  if (!said.length) return "Working"
  const line = said.join(", ").toLowerCase()
  return line.charAt(0).toUpperCase() + line.slice(1)
}

const HELPER_SUB: Record<Card["status"], string> = {
  starting: "Helper starting",
  running: "Helper at work",
  done: "Helper finished",
  stopped: "Helper stopped",
}

export function chatRows({
  turns,
  cards = [],
  unsent = [],
  running = false,
  stopped = new Set(),
  origin = 0,
  now = Date.now(),
  answers = [],
  queued = [],
  thinking,
}: RowsInput): ChatRow[] {
  const rows: ChatRow[] = []
  let lastDay: string | undefined
  const day = (at: number | undefined, id: string) => {
    if (at === undefined) return
    const t = dayLabel(at, now)
    if (t !== lastDay) rows.push({ k: "day", id: `${id}-day`, t })
    lastDay = t
  }
  turns.forEach((turn, at) => {
    const id = `t${origin + at}`
    const tail = at === turns.length - 1
    const live = tail && running && !turn.done
    // A turn you stopped: its last stretch of work and its words stopped there, also once the next
    // message has made it a finished turn.
    const halted = stopped.has(origin + at)
    const lastTools = turn.parts.findLastIndex((part) => part.kind === "tools")
    const lastText = turn.parts.findLastIndex((part) => part.kind === "text")
    day(turn.at, id)
    const files = turn.files?.filter((file) => !file.host).map((file) => file.name)
    if (drawsRequest(turn))
      rows.push({ k: "me", id: `${id}-me`, t: turn.user, ...(files?.length ? { files } : {}) })
    const own = cards[at] ?? []
    const turnCards = cardsByPart(turn, own)
    const turnAt = turn.at ?? 0
    const spanOf = spans(turn.row !== undefined ? thinking?.[turn.row] : undefined)
    let after: string | undefined
    let text = 0
    turn.parts.forEach((part, index) => {
      const key = `${id}-${index}`
      const last = index === turn.parts.length - 1
      if (part.kind === "text") {
        if (part.thought?.trim())
          rows.push({
            k: "work",
            id: `${key}-thought`,
            title: thinkingLabel({
              thinking: false,
              spanMs: part.thoughtSpanMs ?? spanOf(part.thought, after),
            }),
            steps: thoughtSteps(part.thought),
            done: true,
          })
        text += part.text.length
        if (part.text.trim())
          rows.push({
            k: "bot",
            id: key,
            t: part.text,
            ...(live && last ? { caret: true } : {}),
            ...(halted && index === lastText ? { stopped: true } : {}),
          })
      } else if (part.kind === "tools") {
        const tools = part.calls.map((call) => toolOf(call, text, turnAt, { running: live, tail }))
        // Thinking before a call is a work line of its own, "Thought for 4s", as it is before words.
        part.calls.forEach((call, i) => {
          if (call.thought?.trim())
            rows.push({
              k: "work",
              id: `${key}-thought${i}`,
              title: thinkingLabel({
                thinking: false,
                spanMs: call.thoughtSpanMs ?? spanOf(call.thought, after),
              }),
              steps: thoughtSteps(call.thought),
              done: true,
            })
          after = call.id
        })
        const steps: Step[] = tools.map(stepOf)
        const busy = tools.some((tool) => tool.status === "running")
        const cut = halted && index === lastTools
        rows.push({
          k: "work",
          id: key,
          title: cut ? "Stopped" : titleOf(tools),
          steps,
          done: !busy || cut,
          ...(cut ? { stopped: true } : {}),
        })
        for (const [i, card] of (turnCards[index] ?? []).entries())
          rows.push(helperRow(`${key}-h${i}`, card))
      } else if (part.kind === "steer" && part.text.trim()) {
        rows.push({ k: "me", id: key, t: part.text })
      }
    })
    // Helpers no call in the turn claims (a compaction carried the turn, or the call that set them to
    // work was refused) still get their cards, after the turn's own rows.
    const claimed = turnCards.reduce((n, list) => n + list.length, 0)
    for (const [i, card] of own.slice(claimed).entries()) rows.push(helperRow(`${id}-o${i}`, card))
    answers
      .filter((mark) => mark.turn === origin + at)
      .forEach((mark, n) => {
        if (mark.said) rows.push({ k: "me", id: `${id}-a${n}-said`, t: mark.said })
        rows.push({
          k: "answer",
          id: `${id}-a${n}`,
          t: mark.text,
          ...(mark.deny ? { deny: true } : {}),
        })
      })
    if (turn.failed)
      rows.push({ k: "failed", id: `${id}-failed`, t: turn.failed.text, request: turn.user })
  })
  for (const row of unsent) {
    day(row.at, row.id)
    rows.push({ k: "unsent", id: row.id, t: row.text, row })
  }
  for (const item of queued)
    rows.push({
      k: "queued",
      id: `q-${item.id}`,
      t: item.text,
      ...(item.pending ? { pending: true } : {}),
    })
  return rows
}

/**
 * The span this device watched for a stretch of thinking, from the runs it kept for the turn: the run
 * after the same call that holds its words, else (a stream names calls by ids of its own) the first
 * untaken run that holds them. A run is used once, so two stretches never claim the same span.
 */
function spans(kept: ReasoningRun[] | undefined) {
  const taken = new Set<ReasoningRun>()
  return (thought: string, after: string | undefined): number | undefined => {
    if (!kept?.length) return undefined
    const words = thought.trim()
    const holds = (run: ReasoningRun) => !taken.has(run) && run.text.includes(words)
    const run =
      kept.find((one) => one.afterToolId === after && holds(one)) ?? kept.find((one) => holds(one))
    if (!run) return undefined
    taken.add(run)
    return run.spanMs
  }
}

function helperRow(id: string, card: Card): ChatRow {
  return { k: "helper", id, t: oneLine(card.goal, 80) ?? card.goal, sub: HELPER_SUB[card.status] }
}

/** A stretch of thinking as steps: its first line to read, and the whole of it behind the toggle. */
function thoughtSteps(thought: string): Step[] {
  const first = oneLine(thought, 90) ?? "Thought it through"
  return [{ t: first, d: thought.trim() }]
}
