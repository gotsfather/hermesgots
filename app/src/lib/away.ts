/**
 * A host this device could not reach: the words every screen says of it (ADR 0071, ADR 0254), and
 * what a page reads at while it is away (ADR 0082).
 *
 * The app cannot tell a dead host from a dead device: both arrive as a fetch that failed or timed
 * out. `navigator.onLine` is the only fact that separates them, so the sentence is chosen here from
 * the device's own answer and when the host was last heard — never from the failure itself.
 */

import { formatRelative } from "./relative.ts"

export const AWAY_SEND_MS = 4_000

/** What the line says of a host this device has never heard from. */
export const HOST_OFFLINE = "Offline"

/** What the line says while this device has no network, whatever state its hosts are in. */
export const DEVICE_OFFLINE = "You're offline"

/**
 * What a screen says of a host it cannot reach: the device's own state where it has none, when the
 * host was last heard where it has been heard, and `Offline` where it never has been. There is no
 * fourth sentence — a host that was never seen is not unreachable, it is simply offline.
 */
export function awayWords(seenAt: number | undefined, online: boolean, now = Date.now()): string {
  if (!online) return DEVICE_OFFLINE
  if (seenAt === undefined) return HOST_OFFLINE
  return `Last seen ${formatRelative(seenAt, Math.max(now, seenAt))}`
}

/**
 * Whether misses in a row make a canvas's host away. A canvas's open fires a burst of reads at one
 * host — its record, its document, a sweep, a drain — and over plain HTTP the browser queues all but
 * six of them, so one can run out its time behind the others while the host answers. An open stream
 * is the host answering, so one miss beside it is a slow read; two say the host isn't answering
 * whatever the stream says, and with no stream to go by the first miss already does. The canvas's
 * rule, not the screens': a chat names its host by `chatAway` below.
 */
export function missesAway(misses: number, streamOpen: boolean): boolean {
  if (misses <= 0) return false
  return misses >= 2 || !streamOpen
}

/**
 * Whether a chat's header names its host away: two reads in a row that got no answer at all, or one
 * where this device has no network (ADR 0254). One miss is not proof — a host busy enough to lose a
 * read to its own queue loses one without being gone, and the fetch a phone's radio handover fails
 * fails in milliseconds — and a page that named the host on it also cut every send made then to a
 * breath's wait. The device's own network is the exception: nothing can be read while it is off, so
 * waiting for a second miss would only keep the header silent where "You're offline" is the answer.
 */
export function chatAway(misses: number, online: boolean): boolean {
  if (misses <= 0) return false
  return !online || misses >= 2
}

export function sendTimeoutMs(away: boolean, readMs: number): number {
  return away ? Math.min(AWAY_SEND_MS, readMs) : readMs
}

/** What the page is doing, as far as how often it reads depends on it. */
export interface PaceState {
  /** Something is under way, so the page reads at the fast pace. */
  busy: boolean
  /** Reads in a row that got no answer: none while the host answers, and the header's words since. */
  misses: number
  /** The bot's server is streaming this page's changes, so the timer is the net under the stream. */
  streamOpen: boolean
}

/** The paces the page keeps: the fast one, its idle one, and the net an open stream leaves it. */
export interface Paces {
  pollMs: number
  idleMs: number
  safetyMs: number
}

/**
 * How long the page may go before reading again. A read that lands is the only thing that takes the
 * away words back, so a host that has just missed a read is read as fast as a busy page is — behind
 * an open stream the net can be five minutes away, and the words would outlive the host that
 * answered them. It slows to `idleMs` as the host keeps not answering, so a host that is really
 * gone is read at the pace the page keeps anyway.
 */
export function readPace({ busy, misses, streamOpen }: PaceState, paces: Paces): number {
  const { pollMs, idleMs, safetyMs } = paces
  if (misses > 0) return Math.min(pollMs * 2 ** (misses - 1), idleMs)
  if (busy) return pollMs
  return streamOpen ? Math.max(idleMs, safetyMs) : idleMs
}
