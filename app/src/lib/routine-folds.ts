/**
 * This device's fold for each bot's section on the Routines screen: the bots whose heading is kept
 * closed, and nothing else. It is the device's own record — the account's appearance record is never
 * read for it and never written by it — one `deviceRecord` (`store.ts`): read once, written whole,
 * and subscribe-able so a mounted screen re-draws when a heading folds.
 *
 * A record this build cannot read leaves every heading open: an unreadable value is not evidence that
 * the reader put a bot's routines away, and opening a section is the safer of the two mistakes.
 */

import { deviceRecord } from "./store.ts"

export const KEY = "gots:routine-folds"

/** The bots this device keeps closed: an entry is a folded section, and no entry is open. */
export type Folds = Record<string, true>

/** The record as it is stored, or as it was handed over: readable entries kept, everything else open. */
export function parseFolds(stored: string | null): Folds {
  try {
    const value: unknown = JSON.parse(stored ?? "{}")
    if (!value || typeof value !== "object" || Array.isArray(value)) return {}
    const folds: Folds = {}
    for (const [botId, closed] of Object.entries(value)) if (closed === true) folds[botId] = true
    return folds
  } catch {
    return {}
  }
}

const folds = deviceRecord(
  KEY,
  parseFolds,
  () => ({}),
  /**
   * A write folds in what storage holds before writing this window's record, so a second window's
   * closed bot survives this one's older snapshot. The closed ids are a union; a bot this write is
   * opening is dropped from both, since a fold the reader just opened is this write's answer.
   */
  (stored, next) => {
    const merged: Folds = { ...stored, ...next }
    if (opening) delete merged[opening]
    return merged
  },
)

/** The bot this write opens, so the merge above cannot keep it closed from another window's record. */
let opening: string | undefined

/** Whether one bot's section is folded, as the record says: no entry is open. */
export const folded = (record: Folds, botId: string) => record[botId] === true

/**
 * The record one bot's fold leaves: the bot added where it is closed, dropped where it is open, and
 * the same record handed back where nothing moved. No other bot is touched.
 */
export function withFold(record: Folds, botId: string, closed: boolean): Folds {
  if (folded(record, botId) === closed) return record
  if (closed) return { ...record, [botId]: true }
  const next = { ...record }
  delete next[botId]
  return next
}

/** This device's fold for one bot. A screen that draws it should subscribe through `useRoutineFolds`. */
export const isFolded = (botId: string): boolean => folded(folds.get(), botId)

/** Folds (`closed` true) or opens one bot's section, writing the record on this device alone. */
export function setFold(botId: string, closed: boolean) {
  const next = withFold(folds.get(), botId, closed)
  opening = closed ? undefined : botId
  try {
    folds.set(next)
  } finally {
    opening = undefined
  }
}

/** Every fold this device holds, as one snapshot; a write to any bot gives a new one. */
export const foldsSnapshot = (): Folds => folds.get()

/** Re-draws whatever reads a fold when one moves. */
export const useRoutineFolds = folds.use
