/**
 * The moments this device last rendered each item — a chat's or a session's thread, a mission, a
 * meeting: its **read mark** (GLOSSARY) — held
 * here on this device, and carried to the account so a read on one device clears the dot on the
 * others. Until the account answers (signed out, no key, no sync) they live in this device's storage
 * alone, which is exactly what a mark was before. What a mark means to a row's dot is `isUnread`
 * (session-work.ts, ADR 0056). One subscribe-able snapshot, so a list holding rows re-draws the
 * moment a mark moves.
 */

import { createSignal, createStore } from "@/lib/store"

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
/** A mark this device wrote, as against one it took from the account: only the first is news a pass carries. */
const localWrites = createSignal()

const persist = (next: Record<string, number>) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // Storage full or blocked: the in-memory marks still hold for this session's life.
  }
}

/**
 * The item has been rendered on this device as of `at`: what its row's dot measures against, and
 * what has to exist before that dot can show at all. Monotonic — a mark never moves back — and the
 * oldest marks drop once the store is full, so a device that reads everything cannot grow it
 * without bound. An evicted mark reads as never opened: its row loses its dot until the item is
 * opened once more.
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
  localWrites.notify()
}

/** A deleted session takes its mark: `deleteConversation` drops it with the row. */
export function forgetRead(itemId: string) {
  const current = marks.get()
  if (!(itemId in current)) return
  const next = { ...current }
  delete next[itemId]
  marks.set(next)
  persist(next)
  localWrites.notify()
}

/** This device's mark for one item, for a caller that wants the moment itself. */
export const readMark = (itemId: string): number | undefined => marks.get()[itemId]

/** Every mark this device holds, as one snapshot: what a sync pass carries to the account. */
export const readMarksSnapshot = (): Record<string, number> => marks.get()

/**
 * Takes the marks the account has and this device has not, as a sync pass's pull: a mark only ever
 * moves forward, so the later of the two is kept for each id — one device reading a chat can never
 * unread it on another. Nothing is written when the account had no news, so a pass that pulled
 * nothing wakes no list. The store keeps its bound here too, since a pull is the other way marks
 * arrive; a mark the bound drops is one this device reads as never opened, exactly as `markRead`'s
 * eviction leaves it.
 */
export function adoptReadMarks(pulled: Readonly<Record<string, number | undefined>>) {
  const current = marks.get()
  let next = current
  for (const [id, at] of Object.entries(pulled)) {
    if (!isMark(at) || (current[id] ?? 0) >= at) continue
    if (next === current) next = { ...current }
    next[id] = at
  }
  if (next === current) return
  const entries = Object.entries(next)
  if (entries.length > KEEP) {
    entries.sort((a, b) => b[1] - a[1])
    next = Object.fromEntries(entries.slice(0, KEEP))
  }
  marks.set(next)
  persist(next)
}

/** Re-renders whatever draws the dots when a mark moves. */
export const useReadMarks = marks.use

/**
 * Calls back when this device writes a mark — never when the account's own answer arrives — so the
 * sync pass can carry a read to the other devices. In `sync.ts` and not here, because a mark is a
 * store and the pass is its consumer: this module takes no part in reaching Netlify.
 */
export const onLocalReadMarks = localWrites.subscribe
