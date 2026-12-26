import type { ApprovalChoice, Usage } from "../model/runs.ts"

export type PermissionMode = "default" | "plan" | "accept_edits" | "auto"

export type AgentEvent =
  | { type: "session_id"; sessionId: string }
  | { type: "delta"; text: string }
  | { type: "reasoning"; text: string }
  | {
      type: "tool_started"
      toolCallId: string
      tool: string
      argumentsJson: string
      preview?: string
    }
  | {
      type: "tool_batch_started"
      calls: Array<{
        toolCallId: string
        tool: string
        argumentsJson: string
        preview?: string
      }>
    }
  | {
      type: "tool_completed"
      toolCallId: string
      tool: string
      result: string
      error?: boolean
      preview?: string
    }
  | { type: "child_pid"; pid: number }
  | { type: "completed"; output: string; usage?: Usage; sessionId?: string }
  | { type: "failed"; error: string; output?: string; usage?: Usage; sessionId?: string }
  | { type: "cancelled"; output?: string; usage?: Usage; sessionId?: string }

export interface ApprovalPrompt {
  command: string
  description?: string
  choices: ApprovalChoice[]
}

export interface ClarifyQuestionPrompt {
  question: string
  choices: string[]
  multiSelect: boolean
  questionCount?: number
}

export interface TurnRequest {
  profile: string
  sessionId: string
  runId: string
  cwd: string
  additionalDirectories?: string[]
  prompt: string
  resumeSessionId?: string
  mode?: PermissionMode
  model?: string
  /** Appended to the agent's system prompt, such as a workspace's branch and repositories. */
  instructions?: string
}

export interface TurnCallbacks {
  emit(event: AgentEvent): Promise<void>
  requestApproval(prompt: ApprovalPrompt): Promise<ApprovalChoice>
  requestClarify(prompt: ClarifyQuestionPrompt): Promise<string | null>
  isStopping(): boolean
  /** Keeps a plan written in plan mode for the user; returns where it was filed, if anywhere. */
  savePlan?(plan: string): Promise<string | null>
}

export interface AgentModelInfo {
  id: string
  displayName: string
  resolvedModel?: string
  isDefault?: boolean
}

export interface AgentTurnHandle {
  done: Promise<void>
  stop(): Promise<void>
  steer?(text: string): Promise<boolean>
}

export interface Agent {
  readonly kind: "claude" | "codex" | "fake"
  startTurn(request: TurnRequest, callbacks: TurnCallbacks): AgentTurnHandle
  listModels?(): Promise<AgentModelInfo[]>
  shutdown(): Promise<void>
}
