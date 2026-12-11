/**
 * The **read status** of every item: the moment it was last read on any of the account's devices.
 * It is carried to the account as a sealed document, merged per item with the later moment winning,
 * so an item opened on one device is read on all of them.
 *
 * The device's **read marks** are not this store and are never carried (`read-marks.ts`, ADR 0056):
 * a mark says this device had the item rendered here, a status says it was read anywhere, and the
 * point a dot measures is the later of the two (`read-point.ts`). A pulled status is never adopted
 * into the marks, and the status is never written from the marks.
 *
 * The statuses are unpruned: every one is the account's, and a read of an item that is older than
 * everything else must still reach the document, or its marker never clears on the other devices.
 * The bound a device needs is its marks', which say only what this device had in front of it.
 */

import { useEffect } from "react"

import { serverConfig } from "@/lib/connection"
import { bumpClock, db } from "@/lib/db"
import { hasPluginFeature } from "@/lib/hermes"
import { quietly } from "@/lib/report"
import { markRead } from "@/lib/read-marks"
import { queueRead, type ReadKind } from "@/lib/read-sync"
import { createStore, deviceRecord } from "@/lib/store"

const KEY = "gots:read-state"
/** The bot each status belongs to, so a read can be sent to the host that holds the item. */
const HOSTS = "gots:read-hosts"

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
 * The statuses this device holds. Nothing seeds them: the marks a device made before the status
 * existed are its own rendering history, and writing them into the account is the one push this
 * design refuses — the marks still clear their rows through the read point.
 */
const status = createStore<Record<string, number>>(storedStatus())

const persist = (next: Record<string, number>) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // Storage full or blocked: the in-memory statuses still hold for this session's life.
  }
}

/**
 * The bot whose host holds each item, written beside the status it belongs to. A read is sent there
 * rather than to the account, so the bot is what routes it; an entry with no bot is one this device
 * cannot route — the item's row is gone — and it stays on the device, where it draws no dot anyway.
 */
const hosts = deviceRecord<Record<string, string>>(
  HOSTS,
  (stored) => {
    try {
      const parsed: unknown = JSON.parse(stored ?? "{}")
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {}
      const held: Record<string, string> = {}
      for (const [id, bot] of Object.entries(parsed)) {
        if (typeof bot === "string" && bot) held[id] = bot
      }
      return held
    } catch {
      return {}
    }
  },
  () => ({}),
)

/**
 * Stamps the settings row's read clock, which is what schedules the documents-only pass that carries
 * a status: a read asks for one without a chat list being merged for it. The stamp moves past the
 * clock it finds, so a read of an item whose activity is older than the last read still asks for one.
 *
 * Only a bot whose host takes no read (`read_sync`) stamps it: for those the account's document is
 * the only way a status travels, and it is the cost this change removes everywhere else.
 */
function stampReads(at: number) {
  void (async () => {
    try {
      await bumpClock("readsAt", at)
    } catch (error) {
      quietly("stamping a read")(error)
    }
  })()
}

/** The item a read is about: the bot whose host holds it, and what kind of thing it is. */
export interface ReadItem {
  profileId: string
  kind: ReadKind
}

/**
 * The item has been read here as of `at` — the newest activity the screen showed, on the host's
 * clock, never the reader's wall clock, so two devices' moments compare. This device's mark is
 * written (the reader had it rendered here) and the account's status moves forward (a status never
 * moves back), which is what clears the item's marker on every device.
 *
 * The status only moves when the moment is later than the one it holds, and only then is it sent:
 * a thread that re-mounts on the same moment has nothing new to carry.
 *
 * Where it goes depends on the host. One that advertises `read_sync` takes it into its own table,
 * which costs no Netlify call at all; one from before this change has nowhere to keep it, so the
 * account's `reads` document still carries it, exactly as it did.
 */
export function acknowledgeRead(itemId: string, at = Date.now(), item?: ReadItem) {
  markRead(itemId, at)
  if (item && hosts.get()[itemId] !== item.profileId)
    hosts.set({ ...hosts.get(), [itemId]: item.profileId })
  const current = status.get()
  if ((current[itemId] ?? 0) >= at) return
  const next = { ...current, [itemId]: at }
  status.set(next)
  persist(next)
  if (!item) return stampReads(at)
  void (async () => {
    const profile = await db.profiles.get(item.profileId)
    // A bot this device no longer holds has no host to send to, and its item is gone with it.
    if (!profile) return
    const config = serverConfig(profile)
    if (await hasPluginFeature(config, "read_sync")) queueRead(config, itemId, item.kind, at)
    else stampReads(at)
  })().catch(quietly("routing a read"))
}

/**
 * The read a chat screen reports for the thread it draws: written when the thread renders and again
 * as the activity moves, because the sidebar's bot row reads the read point of the bot's own threads
 * (ADR 0110, 0185). Every chat screen reports one, not only a coding session's.
 */
export function useAcknowledgeActivity(
  itemId: string | undefined,
  at: number | undefined,
  item?: ReadItem,
) {
  // The item is a bot and a kind, which the effect reads by value rather than by object identity:
  // a screen hands it a fresh literal on every render.
  const profileId = item?.profileId
  const kind = item?.kind
  useEffect(() => {
    if (itemId && at)
      acknowledgeRead(itemId, at, profileId && kind ? { profileId, kind } : undefined)
  }, [itemId, at, profileId, kind])
}

/**
 * Takes the statuses the account has and this device has not, as a sync pass's pull: the later
 * moment stands for each item, and nothing is written to the device's marks. A pulled status is
 * never adopted into them, since a mark claims the item was rendered here; the read point is the
 * later of the two facts, so the row clears from the status alone (`read-point.ts`).
 *
 * Nothing is written to the store when the account had no news, so a pull that lands nothing wakes
 * no screen; and a pull is never a local read, so it never asks for a pass of its own.
 */
export function adoptReadState(pulled: Readonly<Record<string, number | undefined>>) {
  const current = status.get()
  let next = current
  for (const [id, at] of Object.entries(pulled)) {
    if (!isMoment(at)) continue
    if ((current[id] ?? 0) >= at) continue
    if (next === current) next = { ...current }
    next[id] = at
  }
  if (next === current) return
  status.set(next)
  persist(next)
}

/**
 * A deleted item takes its status with it here — `deleteConversation` drops one with the row. The
 * account's copy is not removed: a read status has no tombstone, so a chat deleted here leaves an
 * entry with nothing to read it, and the next pull brings the entry back to a device that deleted it.
 * Both are harmless; an item that is gone draws no row for either to matter to.
 */
export function forgetReadState(itemId: string) {
  const current = status.get()
  const held = hosts.get()
  if (itemId in held) {
    const kept = { ...held }
    delete kept[itemId]
    hosts.set(kept)
  }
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

/**
 * The bot each status belongs to, as one snapshot. A pass reads it to know which statuses a host can
 * still take and which only the account's document can carry (`sync.ts`).
 */
export const readHostsSnapshot = (): Record<string, string> => hosts.get()

/**
 * Records which bot holds each item, for a status written before this device knew. It is what the
 * one hand-over pass fills in from the rows it can still read (`sync.ts`'s `moveReadsToHosts`), and
 * a status naming a bot it already names is left as it is.
 */
export function noteReadOwners(owners: Record<string, string>) {
  const current = hosts.get()
  let next = current
  for (const [id, bot] of Object.entries(owners)) {
    if (!bot || current[id] === bot) continue
    if (next === current) next = { ...current }
    next[id] = bot
  }
  if (next !== current) hosts.set(next)
}

/** Re-renders whatever draws a dot when a status moves. */
export const useReadState = status.use
