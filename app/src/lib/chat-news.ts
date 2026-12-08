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
 * its loss to every device. This device's own mark is the only reader of the moved clock, and the
 * same reason the poll's note and the phone's own notices write it the same way.
 */
import type Dexie from "dexie"
import type { Table } from "dexie"

import { connectionKey } from "@/lib/connection"
import { db, type Conversation, type Profile } from "@/lib/db"
import type { LiveRuns } from "@/lib/hermes"
import { chatOnScreen } from "@/lib/live"
import { closedSession, newEnds, newWaits } from "@/lib/session-work"
import type { Arrival } from "@/lib/tray-reads"
import { createStore } from "@/lib/store"

const ENDS_KEY = "gots:run-ends"

/** The kinds that say a run is over: an end a notice reports is the end `runs/live` reports too. */
const END_KINDS = new Set(["run_done", "run_failed"])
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

/** One chat's session, and the moment its news is dated by. */
interface Move {
  session: string
  at: number
}

/** The bots one server answers for, by the key their connection folds to: `undefined` for none. */
async function botsOn(database: Dexie, key: string): Promise<Set<string> | undefined> {
  try {
    const profiles = await database.table<Profile, string>("profiles").toArray()
    return new Set(profiles.filter((one) => connectionKey(one) === key).map((one) => one.id))
  } catch {
    return undefined
  }
}

/**
 * These chats hold news as of their moments: their clocks move, unless a thread is on screen (the
 * open screen marks it read as the clock moves) or the chat is closed — a resolved or discarded
 * session has nothing more to say, and its row is not one a dot should lift. One transaction for the
 * batch, so an answer carrying a restart's worth of ends is one write rather than one each.
 *
 * Where `key` names a server, only that server's bots move: a session id is one host's, and a second
 * host holding the same id is another bot's row — a poll of one must not lift the other's.
 *
 * Answers the sessions whose clock moved, and the ones a chat here holds under another server, so a
 * caller keeping a record of what it has noted knows which of its news this device could take.
 */
async function moveClocks(
  database: Dexie,
  moves: readonly Move[],
  key?: string,
): Promise<{ moved: Set<string>; known: Set<string> }> {
  const answer = { moved: new Set<string>(), known: new Set<string>() }
  let table: Table<Conversation, string>
  try {
    // A device database that keeps only a thread's own rows (`SESSION_STORES`) has no chats in it.
    table = database.table<Conversation, string>("conversations")
  } catch {
    return answer
  }
  const when = new Map<string, number>()
  for (const move of moves) when.set(move.session, Math.max(move.at, when.get(move.session) ?? 0))
  const found = await Promise.all(
    [...when.keys()].map((session) =>
      table.where("hermesSessionId").equals(session).toArray(),
    ),
  )
  const bots = key ? await botsOn(database, key) : undefined
  for (const chat of found.flat()) answer.known.add(chat.hermesSessionId ?? "")
  const chats = found
    .flat()
    .filter(
      (chat) =>
        (!bots || bots.has(chat.profileId)) &&
        !closedSession(chat) &&
        !chatOnScreen(chat.id) &&
        chat.updatedAt < (when.get(chat.hermesSessionId ?? "") ?? 0),
    )
  if (!chats.length) return answer
  await database.transaction("rw", table, async () => {
    for (const chat of chats) {
      answer.moved.add(chat.hermesSessionId ?? "")
      await table.update(chat.id, { updatedAt: when.get(chat.hermesSessionId ?? "") ?? 0 })
    }
  })
  return answer
}

/** One chat holds news as of `at`, for a writer that has the session and not a poll's answer. */
export async function noteChatNews(
  session: string,
  at = Date.now(),
  database: Dexie = db,
): Promise<void> {
  await moveClocks(database, [{ session, at }])
}

/**
 * The notices a phone received while the app was closed are news as well, as of the moment they
 * landed (`tray-reads.ts`'s `newsArrivals`). This is the one source nothing can take away: the phone
 * wrote it when the run ended, so a host that has restarted since — and answers no end for it — still
 * leaves the dot standing.
 */
export async function noteArrivals(
  arrivals: readonly Arrival[],
  database: Dexie = db,
): Promise<void> {
  // An end seen as a notice is an end this device has had: noting it here is what stops the host's
  // own report of the same end — still in `runs/live`, answered on the next poll — from making it
  // news a second time, and dotting a chat the reader has just read.
  const ends = arrivals.filter((one) => END_KINDS.has(one.kind))
  if (ends.length) keepEnds(keepEndsMerge(ends))
  await moveClocks(database, arrivals)
}

/** The ends this device keeps, with these arrivals' among them — the same bound as the poll's. */
function keepEndsMerge(ends: readonly Arrival[]): Record<string, number> {
  const kept: Record<string, number> = { ...loadEnds() }
  for (const one of ends) kept[one.session] = Math.max(one.at, kept[one.session] ?? 0)
  return kept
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
  key?: string,
  database: Dexie = db,
): Promise<void> {
  const seen = ends.get()
  const { news } = newEnds(seen, next.ended ?? {}, KEEP_ENDS)
  const waits = before ? newWaits(before, next) : []
  const now = Date.now()
  const moves = [...news, ...waits].map((session) => ({ session, at: now }))
  const answer = moves.length
    ? await moveClocks(database, moves, key)
    : { moved: new Set<string>(), known: new Set<string>() }
  // Kept once the clocks have moved, and only for the ends this device could take: an end whose chat
  // is another server's is that server's to note, and one no chat here holds yet is kept so the chat
  // that arrives later is not news for a run it missed. A write that throws must not make the same
  // end news twice, which is why the record is written after the move and not before it.
  if (news.length) {
    const held: Record<string, number> = { ...seen }
    for (const session of news) {
      if (answer.known.has(session) && !answer.moved.has(session)) continue
      held[session] = Math.max(next.ended?.[session] ?? 0, held[session] ?? 0)
    }
    keepEnds(newEnds(held, {}, KEEP_ENDS).kept)
  }
}

/**
 * The turn in this chat has said its first words: something to read, before the run is over. Called
 * once per turn by the thread's writer (`chat-next/store.ts`, `chat.ts`), so a chat working away on
 * tool calls alone stays quiet and one that says something is dotted there and then.
 */
export function noteSaid(session: string, at = Date.now(), database: Dexie = db): Promise<void> {
  return noteChatNews(session, at, database)
}
