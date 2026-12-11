/**
 * The read a device owes a host: one batch per host, sent a couple of seconds after the last read in
 * it, so opening something costs one call to the host that holds it and none to Netlify
 * (`plugin/reads.py`, `read-state.ts`).
 *
 * The batch is sent with `keepalive`, because a reader who opens a chat and leaves the app at once
 * still owes the read: a plain request is cancelled with the page, and the status the device kept
 * would then be the only copy until the next read of that item.
 */
import { connectionKey } from "@/lib/connection"
import { ask } from "@/lib/net-watch"
import { pluginRoot } from "@/lib/host-url"
import { quietly } from "@/lib/report"
import type { HermesConfig } from "@/lib/hermes"

/** How long a read waits for company. A thread reports each arrival in front of the reader, so the
 * wait is what turns a scroll through ten chats into one request per host. */
export const FLUSH_MS = 2_000

/** What an item with a read status is. The host keeps the word as given rather than a list of ours,
 * so an app ahead of a plugin can still record one (`gots.reads` answers it back). */
export type ReadKind = "chat" | "session" | "mission" | "meeting" | "canvas"

interface Batch {
  config: HermesConfig
  reads: Map<string, { kind: ReadKind | ""; at: number }>
  timer?: ReturnType<typeof setTimeout>
}

/** What each host is owed, by connection: two bots on one server share its store and its batch. */
const batches = new Map<string, Batch>()

function headers(config: HermesConfig) {
  const found: Record<string, string> = { "Content-Type": "application/json" }
  if (config.apiKey) found.Authorization = `Bearer ${config.apiKey}`
  return found
}

/**
 * Queues one read for the host that holds the item. A moment no later than one already waiting for
 * the same item is dropped: the batch carries the forward-most status, and the two would only
 * overwrite each other on the host.
 */
export function queueRead(config: HermesConfig, id: string, kind: ReadKind | "", at: number) {
  if (!config.baseUrl || !id || !(at > 0)) return
  const key = connectionKey(config)
  let batch = batches.get(key)
  if (!batch) {
    batch = { config, reads: new Map() }
    batches.set(key, batch)
  }
  const waiting = batch.reads.get(id)
  if (waiting && waiting.at >= at) return
  batch.reads.set(id, { kind, at })
  if (batch.timer) clearTimeout(batch.timer)
  batch.timer = setTimeout(() => void send(key), FLUSH_MS)
}

/** Sends everything waiting, now: a sync pass on that host, a return to the app, the page closing.
 * Answers whether every host took what it was sent, so a caller that promised to hand something over
 * only records it once it landed. */
export async function flushReads(): Promise<boolean> {
  const answers = await Promise.all([...batches.keys()].map((key) => send(key)))
  return answers.every(Boolean)
}

async function send(key: string): Promise<boolean> {
  const batch = batches.get(key)
  if (!batch) return true
  if (batch.timer) clearTimeout(batch.timer)
  const reads = [...batch.reads].map(([id, read]) => ({ id, kind: read.kind, at: read.at }))
  batch.reads.clear()
  batch.timer = undefined
  if (!reads.length) return true
  try {
    const response = await ask(`${pluginRoot(batch.config.baseUrl)}/reads`, {
      method: "POST",
      headers: headers(batch.config),
      body: JSON.stringify({ reads }),
      keepalive: true,
    })
    if (!response.ok) throw new Error(`The host answered ${response.status}`)
    return true
  } catch (error) {
    // A host that is away can't take it, and the item isn't reachable then either: the status stands
    // on this device, and the batch waits for the next read of that host or the next pass to try
    // again rather than retrying on a timer of its own.
    quietly("Sending a read")(error)
    for (const read of reads) {
      const held = batch.reads.get(read.id)
      if (!held || held.at < read.at) batch.reads.set(read.id, { kind: read.kind, at: read.at })
    }
    return false
  }
}

/** A host's answer to `GET reads`, as far as this module's caller needs it: the rows it took. */
export interface ReadRow {
  id: string
  kind: string
  at: number
}

/**
 * Reads what a host holds, or what it wrote after `since`. Answers the rows and the cursor to keep,
 * so the next read of that host asks only for what moved.
 */
export async function pullReads(
  config: HermesConfig,
  since?: number,
): Promise<{ reads: ReadRow[]; next: number } | undefined> {
  try {
    const query = since === undefined ? "" : `?since=${since}`
    const response = await ask(`${pluginRoot(config.baseUrl)}/reads${query}`, {
      headers: headers(config),
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) return undefined
    const body = (await response.json()) as { reads?: unknown; next?: unknown }
    const reads = Array.isArray(body?.reads)
      ? body.reads.flatMap((row) => {
          const one = row as Partial<ReadRow> | null
          if (!one || typeof one.id !== "string" || typeof one.at !== "number") return []
          return [{ id: one.id, kind: typeof one.kind === "string" ? one.kind : "", at: one.at }]
        })
      : []
    return { reads, next: typeof body?.next === "number" ? body.next : (since ?? 0) }
  } catch (error) {
    quietly("Reading read statuses")(error)
    return undefined
  }
}
