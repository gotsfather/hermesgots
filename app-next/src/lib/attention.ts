/**
 * What a bot's threads, code sessions and live runs say the reader has not seen: unread runs that
 * ended (the dot's rule), waits on the reader, and the attention count the chrome shows. Also the
 * presence a bot's own runs give it, for the face and Roster. Pure and import-free but for types and
 * `thread-facts.ts`, so `scripts/test-attention.mjs` runs it as a unit rule.
 */
import type { Conversation } from "./db.ts"
import type { LiveRuns } from "./live-runs.ts"
import { isArchived, isThread, kindOf } from "./thread-facts.ts"

export type Presence = "idle" | "busy" | "waiting" | "stuck" | "offline"

export interface Activity {
  /** Non-archived side chats and rooms whose last run ended unread. */
  threads: number
  /** Non-archived coding sessions whose last run ended unread. */
  code: number
  /** Non-archived threads waiting on the reader (a question, approval, plan, stall or held run). */
  waits: number
  /** Every unread row: side chats, rooms and coding sessions. */
  unread: number
  /** Rows with anything new: waiting or unread, each row counted once. */
  attention: number
  threadIds: string[]
  codeIds: string[]
  unreadIds: string[]
  waitingIds: string[]
}

/** Whether a chat's last run ended past its read point, as a thread row's dot reads it. */
export function unreadOf(chat: Conversation, runs: Pick<LiveRuns, "ended">): boolean {
  const ended = runs.ended[chat.hermesSessionId] ?? 0
  const readAt = typeof chat.readAt === "number" ? chat.readAt : 0
  return ended > readAt && ended > chat.createdAt
}

/** Whether a thread row is waiting on the reader: a reported wait, or a run held on an approval. */
function waitingOf(chat: Conversation, runs: LiveRuns): boolean {
  const session = chat.hermesSessionId
  return runs.waiting[session] !== undefined || runs.approval.has(session)
}

/**
 * The attention one bot's chats and live runs hold. Archived chats, the bot's own Main and the
 * records the app keeps for itself are left out, as the sidebar leaves them out; a waiting row and
 * an unread end on the same row are one claim on the reader.
 */
export function activityOf(chats: Conversation[], runs: LiveRuns): Activity {
  const threadIds: string[] = []
  const codeIds: string[] = []
  const unreadIds: string[] = []
  const waitingIds: string[] = []
  for (const chat of chats) {
    if (!isThread(chat) || isArchived(chat)) continue
    if (waitingOf(chat, runs)) waitingIds.push(chat.id)
    if (!unreadOf(chat, runs)) continue
    unreadIds.push(chat.id)
    if (kindOf(chat) === "session") codeIds.push(chat.id)
    else threadIds.push(chat.id)
  }
  const attention = new Set([...unreadIds, ...waitingIds]).size
  return {
    threads: threadIds.length,
    code: codeIds.length,
    waits: waitingIds.length,
    unread: unreadIds.length,
    attention,
    threadIds,
    codeIds,
    unreadIds,
    waitingIds,
  }
}

/**
 * A bot's presence from its live runs: an offline host stays offline, a wait outranks work in
 * flight, and a bot whose host answers no run is ready (or keeps the stuck state its host gave it).
 */
export function livePresence(base: Presence, runs: LiveRuns | undefined): Presence {
  if (base === "offline" || !runs) return base
  if (Object.keys(runs.waiting).length > 0 || runs.approval.size > 0) return "waiting"
  const busy =
    runs.running.size > 0 ||
    Object.values(runs.subagents).some((n) => n > 0) ||
    Object.values(runs.waking).some((n) => n > 0)
  if (busy) return "busy"
  return base === "stuck" ? "stuck" : "idle"
}
