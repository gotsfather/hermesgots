/**
 * What a bot's host answered, kept on this device (ADR 0292): one shared layer every host read goes
 * through, so a visited screen opens with the host away and a read that cannot land leaves the copy
 * standing rather than replacing it with an error.
 *
 * Two rules hold it together. A read is the host's answer when one comes, and the copy already held
 * when none does — never an error where a copy exists. And what is held is bounded both ways, oldest
 * read first, with the running count kept as rows land (`media-cache.ts` is the same shape for a
 * different table).
 */
import { db, type HostAnswer } from "@/lib/db"
import { awayHolds, awaySince, deviceHasNoNetwork } from "@/lib/reach"

/** How much of what hosts answered this device keeps. Answers are text: a budget in megabytes. */
const KEPT_BYTES = 6 * 1024 * 1024
/** And how many answers, for the short ones a byte cap alone would keep thousands of. */
const KEPT_ROWS = 300
/** One answer past this is used and not kept: a whole transcript in one row is no cache. */
const KEPT_ANSWER_BYTES = 512 * 1024

/** A read that has nothing to show: this device holds no copy and its host did not answer. */
export class Uncached extends Error {
  constructor() {
    super("This isn’t on your device yet.")
    this.name = "Uncached"
  }
}

/** What a row is named by: the bot's address, the kind of read, and the item's own id. */
export const answerKey = (host: string, kind: string, item: string) => `${host}\n${kind}\n${item}`

/** What an answer costs the budget: the bytes it takes to hold, which is what the browser counts. */
export function answerBytes(body: unknown) {
  try {
    const json = JSON.stringify(body)
    return json ? new Blob([json]).size : 0
  } catch {
    // A body the browser cannot flatten is not one worth keeping either.
    return Number.MAX_SAFE_INTEGER
  }
}

/** What this device holds, counted as rows land: `undefined` until it has been measured. */
let held: { bytes: number; rows: number } | undefined
/** The trim under way, so a burst of reads costs one pass rather than one each. */
let trimming: Promise<void> | undefined

/** The answer this device holds, and when the host gave it, or nothing. Reading it moves it to the
 *  newest end of the budget, at most once a minute: a write per read would put every row back. */
export async function keptAnswer<T>(
  host: string,
  kind: string,
  item: string,
): Promise<{ value: T; at: number } | undefined> {
  const row = await db.hostAnswers.get(answerKey(host, kind, item))
  if (!row) return undefined
  if (Date.now() - row.usedAt > 60_000) void db.hostAnswers.update(row.key, { usedAt: Date.now() })
  return { value: row.body as T, at: row.at }
}

/** Keeps what a host answered, then trims if the budget is passed. An answer that is nothing is not
 *  kept: a copy that reads back as `undefined` would say the host had answered when it had said
 *  nothing, and a screen drawing it would show a state that was never the host's. */
export async function keepAnswer(host: string, kind: string, item: string, body: unknown) {
  if (body === undefined || body === null) return
  const size = answerBytes(body)
  if (size > KEPT_ANSWER_BYTES) return
  const key = answerKey(host, kind, item)
  const previous = await db.hostAnswers.get(key)
  const at = Date.now()
  await db.hostAnswers.put({ key, host, kind, item, body, size, at, usedAt: at })
  if (held)
    held = {
      bytes: held.bytes - (previous?.size ?? 0) + size,
      rows: held.rows - (previous ? 1 : 0) + 1,
    }
  // The trim is not the reader's to wait on: it settles behind what they asked for.
  void trimIfOver()
}

/**
 * One host read, made cache-aware: this device's copy stands in when the device has no network or
 * the host is away, and the host's own answer replaces it when one comes. `kept` says which of the
 * two the reader is looking at.
 */
export async function readAnswer<T>(
  host: string,
  kind: string,
  item: string,
  read: () => Promise<T>,
): Promise<{ value: T; at: number; kept: boolean }> {
  // A read that cannot be sent is not waited on, and a host that stopped answering is not asked
  // again by every screen that opens on it — but only for a moment, so one that came back is.
  if (deviceHasNoNetwork() || awayHolds(awaySince({ baseUrl: host }), Date.now()))
    return await heldOrThrow(host, kind, item)
  try {
    const value = await read()
    await keepAnswer(host, kind, item, value)
    return { value, at: Date.now(), kept: false }
  } catch (error) {
    const copy = await keptAnswer<T>(host, kind, item)
    // A host that refused in its own words said something about the item, not about itself, so the
    // refusal stands: only a read that never landed is answered from the copy.
    if (copy && !(error instanceof Error && "status" in error)) {
      return { value: copy.value, at: copy.at, kept: true }
    }
    throw error
  }
}

async function heldOrThrow<T>(host: string, kind: string, item: string) {
  const copy = await keptAnswer<T>(host, kind, item)
  if (!copy) throw new Uncached()
  return { value: copy.value, at: copy.at, kept: true }
}

/** Lets go of one answer — a copy that would not read is not worth reading from again. */
export async function forgetAnswer(host: string, kind: string, item: string) {
  await db.hostAnswers.delete(answerKey(host, kind, item))
}

/** What the table holds, measured the first time this module is asked. */
async function heldNow() {
  if (held) return held
  const rows = await db.hostAnswers.toArray()
  held = { bytes: rows.reduce((sum, row) => sum + row.size, 0), rows: rows.length }
  return held
}

/** Trims when the running count says a bound is passed, and answers the pass it joined or began. */
function trimIfOver() {
  if (trimming) return trimming
  trimming = (async () => {
    const size = await heldNow()
    if (size.bytes <= KEPT_BYTES && size.rows <= KEPT_ROWS) return
    // What was read longest ago goes first, which is what `usedAt` is for.
    const rows = await db.hostAnswers.orderBy("usedAt").toArray()
    let bytes = rows.reduce((sum, row) => sum + row.size, 0)
    let count = rows.length
    const dropped: string[] = []
    for (const row of rows) {
      if (bytes <= KEPT_BYTES && count <= KEPT_ROWS) break
      dropped.push(row.key)
      bytes -= row.size
      count -= 1
    }
    if (dropped.length) await db.hostAnswers.bulkDelete(dropped)
    held = { bytes, rows: count }
  })().finally(() => {
    trimming = undefined
  })
  return trimming
}

/** What one host's answers are as a whole, for a test that would otherwise count the table. */
export const answersOf = (host: string): Promise<HostAnswer[]> =>
  db.hostAnswers.where("host").equals(host).toArray()

/** Everything this layer holds in memory, for a test that would otherwise run beside the last one. */
export function forgetHeld() {
  held = undefined
  trimming = undefined
}
