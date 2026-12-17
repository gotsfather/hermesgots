/**
 * A bot's threads, read from its chats on this device and what its host says of their runs: its side
 * chats, the rooms it sits in and its coding sessions. Main is the bot's Chat, and the chats the app
 * keeps for itself (a canvas's, a routine's, the plugin's hidden ones) are no thread.
 */
import type { Thread } from "@/components/threads-data"
import type { Conversation } from "@/lib/db"
import { NEW_CHAT_TITLE } from "@/lib/chats"
import { daysBefore } from "@/lib/days"
import { reasonText, type LiveRuns } from "@/lib/live-runs"

/** The most threads the app pins, across every bot, as today's app has it. */
export const PIN_LIMIT = 5
export const PIN_FULL = "Five pins is the most the app holds. Unpin one to make room."

/** Whether a chat is put away: archived here, or discarded by an older device, as today's app reads it. */
export function isArchived(chat: Conversation) {
  return Boolean(chat.archived || chat.discardedAt)
}

/**
 * Whether a chat is a thread row, as today's app lists it: not the bot's Chat or one the app keeps for
 * itself, and something has been said or drafted in it. The empty record a New chat press mints is no
 * row until it is used; a room and an archived chat always are.
 */
export function isThread(chat: Conversation) {
  if (chat.main || chat.hidden || chat.canvasId || chat.routine) return false
  if (chat.room || isArchived(chat)) return true
  return chat.updatedAt > chat.createdAt || chat.draftAt !== undefined
}

export function kindOf(chat: Conversation): Thread["kind"] {
  return chat.room ? "room" : chat.projectId ? "session" : "chat"
}

/**
 * The title a row shows: the reader's, else Hermes's, else today's app's placeholder. Hermes's title
 * is written onto the synced `title`; `hermesTitle` is the local field an older build kept, read
 * here so a row already drawn with it keeps its name until the next pass lands it.
 */
export function titleOf(chat: Conversation) {
  if (chat.titleEdited || chat.title !== NEW_CHAT_TITLE) return chat.title || NEW_CHAT_TITLE
  return (chat.hermesTitle as string | undefined) || NEW_CHAT_TITLE
}

/** When, as a row prints it: the time today, Yesterday, the weekday this week, else the date. */
export function whenOf(at: number, now: number) {
  const day = daysBefore(at, now)
  const date = new Date(at)
  if (day === 0) return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
  if (day === 1) return "Yesterday"
  if (day < 7) return date.toLocaleDateString(undefined, { weekday: "short" })
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short" })
}

/** The date group a row sits in: Today, Yesterday, This week, This month, then the month's name. */
export function groupOf(at: number, now: number) {
  const day = daysBefore(at, now)
  if (day === 0) return "Today"
  if (day === 1) return "Yesterday"
  if (day < 7) return "This week"
  const date = new Date(at)
  const today = new Date(now)
  if (date.getMonth() === today.getMonth() && date.getFullYear() === today.getFullYear())
    return "This month"
  return date.toLocaleDateString(undefined, {
    month: "long",
    ...(date.getFullYear() === today.getFullYear() ? {} : { year: "numeric" }),
  })
}

/** Who sits in a room, by the names its roster gives them. */
function membersOf(chat: Conversation) {
  const room = chat.room as { members?: { displayName?: string; handle?: string }[] } | undefined
  return (room?.members ?? [])
    .map((member) => member.displayName || member.handle)
    .filter((name): name is string => Boolean(name))
}

/** One chat as its row draws it. */
export function threadOf(chat: Conversation, runs: LiveRuns, now: number): Thread {
  const session = chat.hermesSessionId
  const kind = kindOf(chat)
  const held = runs.approval.has(session)
  const wait = runs.waiting[session] ?? (held ? { kind: "approval" as const } : undefined)
  const helpers = runs.subagents[session] ?? 0
  const waking = runs.waking[session] ?? 0
  const resolved = kind === "session" && Boolean(chat.resolvedAt)
  const archived = isArchived(chat)
  const closedAt = resolved
    ? (chat.resolvedAt as number)
    : archived
      ? ((chat.archivedAt as number | undefined) ?? (chat.discardedAt as number | undefined))
      : undefined
  const state: Thread["state"] = resolved
    ? "resolved"
    : wait
      ? "waiting"
      : runs.running.has(session) || helpers > 0 || waking > 0
        ? "working"
        : undefined
  const ended = runs.ended[session] ?? 0
  const readAt = (chat.readAt as number | undefined) ?? 0
  const line =
    state === "working"
      ? helpers > 0
        ? `${helpers} ${helpers === 1 ? "sub-agent" : "sub-agents"} at work`
        : "Working"
      : (chat.lastLine as string | undefined) || ""
  return {
    id: chat.id,
    kind,
    title: titleOf(chat),
    line,
    when: whenOf(chat.updatedAt, now),
    day: daysBefore(chat.updatedAt, now),
    closedDay: closedAt === undefined ? undefined : daysBefore(closedAt, now),
    closedAt,
    group: groupOf(chat.updatedAt, now),
    state,
    reason: wait ? reasonText(wait) : undefined,
    project: wait?.project,
    members: kind === "room" ? membersOf(chat) : undefined,
    unread: ended > readAt && ended > chat.createdAt,
    pinned: Boolean(chat.pinned),
    muted: Boolean(chat.muted),
    archived,
  }
}

/** A bot's threads, newest first, as rows. */
export function threadsOf(chats: Conversation[], runs: LiveRuns, now = Date.now()): Thread[] {
  return chats
    .filter(isThread)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((chat) => threadOf(chat, runs, now))
}
