/**
 * One account of a bot's host, held for the session and keyed by the connection that reaches it
 * (ADR 0254): how many reads in a row got no answer, and when this device last got one.
 *
 * Whoever hears from the host writes here — an open chat's timer, a screen's own read, the chat-list
 * pass — and every screen that draws the host reads it, so a bot says one thing on its row, in its
 * door and in its chat's bar rather than each counting its own misses. The words themselves are
 * `away.ts`'s and `presence.ts`'s; this holds only what the last read saw.
 *
 * A launch starts with nothing: a bot's last sighting across a reload is the profile's own `seenAt`,
 * written by the chat-list pass, which a screen passes in where it has the row.
 */

import { useSyncExternalStore } from "react"

import { chatAway } from "./away.ts"
import { connectionKey } from "./connection.ts"
import type { HermesConfig } from "./hermes.ts"
import { useOnline } from "./online.ts"

/** What the last reads of one host saw. */
export interface HostState {
  /** Reads in a row that got no answer at all. */
  misses: number
  /** When this device last got an answer from it, ms since epoch. */
  seenAt?: number
}

const EMPTY: HostState = { misses: 0, seenAt: undefined }

const states = new Map<string, HostState>()
const listeners = new Set<() => void>()

const emit = () => {
  for (const listener of listeners) listener()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/**
 * One record per host, written in place rather than replaced: a screen reads this through
 * `useSyncExternalStore`, which compares what it was handed with what the store now answers, and a
 * fresh object per answer would make every landed read a re-render of every screen drawing the host.
 */
function recordOf(key: string): HostState {
  const held = states.get(key)
  if (held) return held
  const made: HostState = { misses: 0, seenAt: undefined }
  states.set(key, made)
  return made
}

/** The connection a bot's server and key make: the key one bot's state is held under. */
export const hostKeyOf = (server: HermesConfig): string => connectionKey(server)

/** The key for a server and key a client is about to call, as an open chat holds them. */
export const hostKeyFor = (
  server: string | null | undefined,
  key: string | null | undefined,
): string => {
  const apiKey = key ?? ""
  return connectionKey({ baseUrl: server ?? "", apiKey })
}

/** The key for a bot a screen holds as its profile rather than as a server to call. */
export function hostKeyForBot(bot?: { baseUrl?: string } | null): string {
  return connectionKey((bot ?? { baseUrl: "" }) as HermesConfig)
}

/** What the last reads saw of `key`, and nothing at all where nothing has been read. */
export function hostStateOf(key: string): HostState {
  return states.get(key) ?? EMPTY
}

/** Whether the host is named away, by the one rule (`away.ts`'s `chatAway`). */
export function hostAway(key: string, online: boolean): boolean {
  return chatAway(hostStateOf(key).misses, online)
}

/**
 * The host answered: the misses are cleared, and this is when it was last heard.
 *
 * Announced only when a miss left the count. A page reads on every poll, and telling every screen
 * that draws the host for each answer would redraw them for nothing — the words only change when the
 * state does, and a screen that draws `seenAt` is drawing it because a miss put it there.
 */
export function hostHeard(key: string, at = Date.now()): void {
  const held = recordOf(key)
  // Nothing missed: the record is written where it stands, so a screen is not handed a new answer
  // for every poll. It is read again when the state moves, which is the only time it is drawn.
  if (!held.misses) {
    held.seenAt = at
    return
  }
  states.set(key, { misses: 0, seenAt: at })
  emit()
}

/** A read of the host got no answer at all: one more miss, and the last sighting stands. */
export function hostMissed(key: string): void {
  const held = recordOf(key)
  states.set(key, { misses: held.misses + 1, seenAt: held.seenAt })
  emit()
}

/** Everything heard and missed, forgotten: a device that has read nothing says nothing. */
export function forgetHostState(): void {
  if (!states.size) return
  states.clear()
  emit()
}

/** Whether a bot's host is away as a screen draws it, by the one rule and the device's network. */
export function useHostAway(bot?: { baseUrl?: string } | null): boolean {
  const state = useHostState(hostKeyForBot(bot))
  return chatAway(state.misses, useOnline())
}

/** The same answer as a hook, re-read whenever any host's state moves. */
export function useHostState(key: string): HostState {
  return useSyncExternalStore(
    subscribe,
    () => hostStateOf(key),
    () => EMPTY,
  )
}
