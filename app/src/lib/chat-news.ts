/**
 * The news a chat's unread dot stands for — and the one clock that dot reads.
 *
 * A chat's dot means *there is something to read or answer since you last looked*: the bot's words,
 * a question or approval it asks, or its run's end. So the record's clock (`updatedAt`, which every
 * dot and every sidebar badge compares against a read point) may move for those three, and for
 * nothing else. A run that is still working over tool calls has no words to read yet, which is why
 * the app no longer infers an end from a session leaving `runs/live`: a single answer that misses a
 * session imitates one, and an end that lands while the app is closed is never seen at all. The host
 * answers the ends it judged (`runs/live`'s `ended`, `plugin/alerts.py`), and this file turns each
 * one into its chat's clock exactly once, on the device.
 *
 * The clock is written straight to the row and never through `updateConversation`: that stamps
 * `changedAt`, which would push this record into the chat-list merge at a clock the device just
 * invented — and a merge is newer-wins, so a stale record would beat the host's newer one and carry
 * its loss to every device. This device's own mark is the only reader of the moved clock
 * (`waiting.ts`'s note carries the same reason).
 */
import type Dexie from "dexie"
import type { Table } from "dexie"

import { db, type Conversation } from "@/lib/db"
import type { LiveRuns } from "@/lib/hermes"
import { chatOnScreen } from "@/lib/live"
import { closedSession, newEnds, newWaits } from "@/lib/session-work"
import { createStore } from "@/lib/store"

const ENDS_KEY = "gots:run-ends"
/** The ends this device holds: the newest this many, the rest let go by `newEnds`. */
const KEEP_ENDS = 200

const isMoment = (at: unknown): at is number => typeof at === "number" && at > 0

const loadEnds = (): Record<string, number> => {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(ENDS_KEY) ?? "{}")
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) return {}
    const ends: Record<string, number> = {}
    for (const [session, at] of Object.entries(stored)) {
      if (isMoment(at)) ends[session] = at
    }
    return ends
  } catch {
    // Storage blocked (private mode): the ends still hold for this session's life.
    return {}
  }
}

const ends = createStore<Record<string, number>>(loadEnds())

const keepEnds = (next: Record<string, number>) => {
  ends.set(next)
  try {
    localStorage.setItem(ENDS_KEY, JSON.stringify(next))
  } catch {
    // Full or blocked: the in-memory ends still hold for this session's life.
  }
}

/**
 * The chats of these sessions, as the table this database holds them in: a device database that keeps
 * only a thread's own rows (`SESSION_STORES`) has none, and nothing of the chat's to move.
 */
async function chatsOf(database: Dexie, sessions: readonly string[]): Promise<Conversation[]> {
  let table: Table<Conversation, string>
  try {
    table = database.table<Conversation, string>("conversations")
  } catch {
    return []
  }
  const found = await Promise.all(
    [...new Set(sessions)].map((session) =>
      table.where("hermesSessionId").equals(session).toArray(),
    ),
  )
  return found.flat()
}

/**
 * These chats hold news as of `at`: their clocks move, unless a thread is on screen (the open screen
 * marks it read as the clock moves) or the chat is closed — a resolved or discarded session has
 * nothing more to say, and its row is not one a dot should lift. One transaction for the batch, so a
 * host's answer carrying a restart's worth of ends is one write rather than one each.
 */
async function moveClocks(database: Dexie, sessions: readonly string[], at: number) {
  const chats = (await chatsOf(database, sessions)).filter(
    (chat) => !closedSession(chat) && !chatOnScreen(chat.id) && chat.updatedAt < at,
  )
  if (!chats.length) return
  const table = database.table<Conversation, string>("conversations")
  await database.transaction("rw", table, async () => {
    for (const chat of chats) await table.update(chat.id, { updatedAt: at })
  })
}

/** One chat holds news as of `at`, for a writer that has the session and not a poll's answer. */
export function noteChatNews(session: string, at = Date.now(), database: Dexie = db) {
  return moveClocks(database, [session], at)
}

/**
 * What a new answer of `runs/live` makes news: the runs that ended since the last one this device
 * noted, and — where there is an answer before this one — the sessions that have just started
 * waiting on the reader. Both move the chat's clock, which is the whole of what a dot reads.
 *
 * The ends are noted even with no answer behind them, which is the app opened after a run it never
 * watched end: the host answers the moment, and that is what the reader came back for. The waits
 * are not, since an answer with nothing before it cannot tell a wait that just came from one the
 * device has carried since it was last open.
 */
export async function noteRunNews(
  before: LiveRuns | undefined,
  next: LiveRuns,
  database: Dexie = db,
): Promise<void> {
  const { news, kept } = newEnds(ends.get(), next.ended ?? {}, KEEP_ENDS)
  // Kept before the clocks move: a write that throws must not make the same end news twice.
  if (news.length) keepEnds(kept)
  const waits = before ? newWaits(before, next) : []
  if (news.length || waits.length) await moveClocks(database, [...news, ...waits], Date.now())
}

/**
 * The turn in this chat has said its first words: something to read, before the run is over. Called
 * once per turn by the thread's writer (`chat-next/store.ts`, `chat.ts`), so a chat working away on
 * tool calls alone stays quiet and one that says something is dotted there and then.
 */
export function noteSaid(session: string, at = Date.now(), database: Dexie = db): Promise<void> {
  return noteChatNews(session, at, database)
}
