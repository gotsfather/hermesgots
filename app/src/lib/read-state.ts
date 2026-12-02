/**
 * The **read status** of every item: the moment it was last read on any of the account's devices.
 * This is the one fact every dot and the Unread pill measure, and the only one that travels — it is
 * carried to the account as a sealed document, merged per item with the later moment winning, so an
 * item opened on one device is read on all of them.
 *
 * The device's **read marks** are not this store and are never carried (`read-marks.ts`, ADR 0056):
 * a mark is derived from the status as it stands here — written when the reader reads an item, and
 * written again when the account's status lands — so the two cannot disagree while the marks stay
 * where the reading happened.
 */

import { markRead, readMarksSnapshot } from "@/lib/read-marks"
import { createSignal, createStore } from "@/lib/store"

const KEY = "gots:read-state"
/** The store only ever grows: the oldest statuses drop past this many. */
const KEEP = 500

const isMoment = (at: unknown): at is number => typeof at === "number" && at > 0

const storedStatus = (): Record<string, number> => {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}")
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) return {}
    const status: Record<string, number> = {}
    for (const [id, at] of Object.entries(stored)) {
      if (isMoment(at)) status[id] = at
    }
    return status
  } catch {
    // Storage blocked (private mode): the statuses still hold for this session's life.
    return {}
  }
}

/**
 * This device's statuses, or — on a device from before the status existed — the marks it already
 * holds, taken once as the reads it has made. That is a read of the mark store, not a carrying of
 * it: a mark never leaves the device; and once a status is written here the marks follow it.
 */
const load = (): Record<string, number> => {
  const saved = storedStatus()
  return Object.keys(saved).length ? saved : readMarksSnapshot()
}

const status = createStore<Record<string, number>>(load())
/** A status this device wrote, as against one it took from the account: only the first is news a pass carries. */
const localWrites = createSignal()

const persist = (next: Record<string, number>) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // Storage full or blocked: the in-memory statuses still hold for this session's life.
  }
}

/** The store with its bound kept: the oldest statuses drop, as the marks' own bound drops them. */
function bounded(next: Record<string, number>) {
  const entries = Object.entries(next)
  if (entries.length <= KEEP) return next
  entries.sort((a, b) => b[1] - a[1])
  return Object.fromEntries(entries.slice(0, KEEP))
}

/**
 * The item has been read, here or — through a sync's pull — on another device, as of `at`. Its
 * status moves forward (a status never moves back) and this device's mark is derived from it, so
 * the row stops drawing a dot on every device. A write here is what a sync pass carries to the
 * account.
 *
 * The mark is derived either way: a device that has not rendered the item before takes the moment
 * too, which is the whole point of a shared status.
 */
export function acknowledgeRead(itemId: string, at = Date.now()) {
  markRead(itemId, at)
  const current = status.get()
  if ((current[itemId] ?? 0) >= at) return
  const next = bounded({ ...current, [itemId]: at })
  status.set(next)
  persist(next)
  localWrites.notify()
}

/**
 * Takes the statuses the account has and this device has not, as a sync pass's pull: the later
 * moment stands for each item, and each status writes the mark it implies — a mark derived from the
 * account's answer, never one pushed to it. Nothing is written to the store when the account had no
 * news, so a pull that lands nothing wakes no screen; and a pull is never reported as a local write,
 * so two devices reading each other's statuses settle rather than loop.
 */
export function adoptReadState(pulled: Readonly<Record<string, number | undefined>>) {
  const current = status.get()
  let next = current
  for (const [id, at] of Object.entries(pulled)) {
    if (!isMoment(at)) continue
    markRead(id, at)
    if ((current[id] ?? 0) >= at) continue
    if (next === current) next = { ...current }
    next[id] = at
  }
  if (next === current) return
  const kept = bounded(next)
  status.set(kept)
  persist(kept)
}

/**
 * A deleted item takes its status with it here — `deleteConversation` drops one with the row. The
 * account's copy is not removed: a read status has no tombstone, so a chat deleted here leaves an
 * entry with nothing to read it, and the next pull brings the entry back to a device that deleted it.
 * Both are harmless; an item that is gone draws no row for either to matter to.
 */
export function forgetReadState(itemId: string) {
  const current = status.get()
  if (!(itemId in current)) return
  const next = { ...current }
  delete next[itemId]
  status.set(next)
  persist(next)
}

/** The status this device holds for one item, for a caller that wants the moment itself. */
export const readAt = (itemId: string): number | undefined => status.get()[itemId]

/** Every status this device holds, as one snapshot: what a sync pass carries to the account. */
export const readStateSnapshot = (): Record<string, number> => status.get()

/** Re-renders whatever draws a dot when a status moves. */
export const useReadState = status.use

/**
 * Calls back when this device reports a read — never when the account's own answer arrives — so the
 * sync pass can carry the status to the other devices. In `sync.ts` and not here, because the status
 * is a store and the pass is its consumer: this module takes no part in reaching Netlify.
 */
export const onLocalReadState = localWrites.subscribe
