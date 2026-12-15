/**
 * The agent's to-do list for a chat, which the Gots plugin reads from the transcript
 * (`GET sessions/{id}/todos`, read by `api.ts`). Parsed as today's app parses it.
 */
import {
  MAX_TODO_DEPTH,
  type Todo,
  type TodoProgress,
  type TodoStatus,
} from "../lib/chat-records.ts"

export interface SessionTodos {
  revision: number
  items: Todo[]
  /** The list's progress, as the plugin worked it out; unset from a plugin older than 0.48. */
  progress?: TodoProgress
}

const TODO_STATUSES: ReadonlySet<TodoStatus> = new Set<TodoStatus>([
  "pending",
  "in_progress",
  "completed",
  "cancelled",
])

const isTodoStatus = (value: unknown): value is TodoStatus => TODO_STATUSES.has(value as TodoStatus)

/** Reads a `todo_list` result (`{ todos, revision, progress }`), or null when it isn't one. */
export function parseTodos(value: unknown): SessionTodos | null {
  const body = value as { todos?: unknown; revision?: unknown; progress?: unknown } | null
  if (!body || !Array.isArray(body.todos)) return null
  const items: Todo[] = []
  for (const raw of body.todos) {
    const id = raw?.id
    if ((typeof id !== "string" && typeof id !== "number") || typeof raw?.content !== "string")
      continue
    const status: unknown = raw.status
    if (!isTodoStatus(status)) continue
    const parent = raw.parent
    const depth =
      typeof raw.depth === "number" && raw.depth > 0 ? Math.min(raw.depth, MAX_TODO_DEPTH) : 0
    items.push({
      id: String(id),
      content: raw.content,
      status,
      ...(typeof parent === "string" || typeof parent === "number"
        ? { parent: String(parent) }
        : {}),
      depth,
    })
  }
  const revision = typeof body.revision === "number" && body.revision >= 0 ? body.revision : 0
  return { revision, items, ...(readProgress(body.progress) ?? {}) }
}

/** The progress the plugin sent, or undefined when it didn't: never worked out here. */
function readProgress(value: unknown): { progress: TodoProgress } | undefined {
  const body = value as { done?: unknown; total?: unknown } | null
  if (!body || typeof body?.done !== "number" || typeof body?.total !== "number") return undefined
  if (body.done < 0 || body.total < 0 || body.done > body.total) return undefined
  return { progress: { done: body.done, total: body.total } }
}

/** A list's progress: the plugin's where it sent one, else counted the way it counts. */
export function progressOf(todos: Pick<SessionTodos, "items" | "progress">): TodoProgress {
  if (todos.progress) return todos.progress
  const counted = todos.items.filter((item) => item.status !== "cancelled")
  return {
    done: counted.filter((item) => item.status === "completed").length,
    total: counted.length,
  }
}
