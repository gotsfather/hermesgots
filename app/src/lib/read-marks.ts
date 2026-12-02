/**
 * The moments this device last rendered each item — a chat's or a session's thread, a mission, a
 * meeting: its **read mark** (GLOSSARY) — held here on this device and never synced. A mark is the
 * device's own record of what it had in front of it; the account's **read status** is what travels
 * (`read-state.ts`, ADR 0185), and a status that lands from another device is written here as a mark
 * — so a mark is derived from the read status and never the other way round.
 *
 * Until an item is read anywhere, this device holds no mark for it, and a screen reads that as
 * nothing rather than as unread (ADR 0056). One subscribe-able snapshot, so a screen holding rows
 * re-draws the moment a mark moves.
 */

import { createStore } from "@/lib/store"

const KEY = "gots:read-marks"
/** The store only ever grows: the oldest marks drop past this many. */
const KEEP = 500

const isMark = (at: unknown): at is number => typeof at === "number" && at > 0

const load = (): Record<string, number> => {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}")
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) return {}
    const marks: Record<string, number> = {}
    for (const [id, at] of Object.entries(stored)) {
      if (isMark(at)) marks[id] = at
    }
    return marks
  } catch {
    // Storage blocked (private mode): the marks still work for this session's life.
    return {}
  }
}

const marks = createStore<Record<string, number>>(load())

const persist = (next: Record<string, number>) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // Storage full or blocked: the in-memory marks still hold for this session's life.
  }
}

/**
 * This device's mark for one item, as of the moment it was read here — or read anywhere, carried
 * back by the account's read status. Monotonic — a mark never moves back — and the oldest marks drop
 * once the store is full, so a device that reads everything cannot grow it without bound. An evicted
 * mark reads as never opened (ADR 0056).
 *
 * The one reporter of a read is `read-state.ts`'s `acknowledgeRead`, which writes this mark as it
 * writes the account's status. Writing here directly keeps the moment on this device alone.
 */
export function markRead(itemId: string, at = Date.now()) {
  const current = marks.get()
  if ((current[itemId] ?? 0) >= at) return
  let next = { ...current, [itemId]: at }
  const entries = Object.entries(next)
  if (entries.length > KEEP) {
    entries.sort((a, b) => b[1] - a[1])
    next = Object.fromEntries(entries.slice(0, KEEP))
  }
  marks.set(next)
  persist(next)
}

/** A deleted session takes its mark: `deleteConversation` drops it with the row. */
export function forgetRead(itemId: string) {
  const current = marks.get()
  if (!(itemId in current)) return
  const next = { ...current }
  delete next[itemId]
  marks.set(next)
  persist(next)
}

/** This device's mark for one item, for a caller that wants the moment itself. */
export const readMark = (itemId: string): number | undefined => marks.get()[itemId]

/**
 * Every mark this device holds, as one snapshot — read once by `read-state.ts` to seed a device's
 * status from the marks it made before the status existed. It is a read of this device's store and
 * never a carry of it: no mark leaves the device.
 */
export const readMarksSnapshot = (): Record<string, number> => marks.get()

/** Re-renders whatever draws a mark when one moves. */
export const useReadMarks = marks.use
