/**
 * The agent's to-do list for a chat, which the Gots plugin reads from the transcript
 * (`GET sessions/{id}/todos`). Parsed as today's app parses it.
 */
import { MAX_TODO_DEPTH, type Todo, type TodoProgress } from "../lib/chat-records.ts"
import { READ_TIMEOUT_MS } from "../lib/freshness.ts"
import { pluginRoot } from "../lib/host-url.ts"
import { ask } from "../lib/net-watch.ts"

import type { Connection } from "./api"

export interface SessionTodos {
  revision: number
  items: Todo[]
  /** The list's progress, as the plugin worked it out; unset from a plugin older than 0.48. */
  progress?: TodoProgress
}

const TODO_STATUSES = new Set<string>(["pending", "in_progress", "completed", "cancelled"])

/** Reads a `todo_list` result (`{ todos, revision, progress }`), or null when it isn't one. */
export function parseTodos(value: unknown): SessionTodos | null {
  const body = value as { todos?: unknown; revision?: unknown; progress?: unknown } | null
  if (!body || !Array.isArray(body.todos)) return null
  const items: Todo[] = []
  for (const raw of body.todos) {
    const id = raw?.id
    if ((typeof id !== "string" && typeof id !== "number") || typeof raw?.content !== "string")
      continue
    if (!TODO_STATUSES.has(raw.status)) continue
    const parent = raw.parent
    const depth =
      typeof raw.depth === "number" && raw.depth > 0 ? Math.min(raw.depth, MAX_TODO_DEPTH) : 0
    items.push({
      id: String(id),
      content: raw.content,
      status: raw.status,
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

/** The chat's list; null where the agent wrote none, undefined where the plugin didn't answer. */
export async function readTodos(
  connection: Connection,
  session: string,
  signal?: AbortSignal,
): Promise<SessionTodos | null | undefined> {
  try {
    const response = await ask(
      `${pluginRoot(connection.server)}/sessions/${encodeURIComponent(session)}/todos`,
      {
        headers: { Authorization: `Bearer ${connection.key}` },
        signal: AbortSignal.any([
          ...(signal ? [signal] : []),
          AbortSignal.timeout(READ_TIMEOUT_MS),
        ]),
      },
    )
    if (!response.ok) return undefined
    return parseTodos(await response.json())
  } catch {
    return undefined
  }
}
