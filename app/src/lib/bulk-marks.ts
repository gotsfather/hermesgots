/**
 * A selection's writes, in one place: Archive, Resolve and Delete over many rows at once.
 *
 * Each row goes through the write its own `…` already makes — a chat's, a code session's and a room's
 * are three different acts, and a batch must not invent a fourth. So an Archive is a chat's flag or a
 * session's stop-and-close-then-flag, row by row (ADR 0235), a Resolve is the row's own `resolvedAt`,
 * and a Delete asks a session's host to close its work, disbands a room through the bot that answers
 * for it, and takes the row off this device.
 *
 * **A batch is best-effort.** One row the host refuses does not stop the rest, and the count that
 * failed is told once at the end rather than one write at a time: a reader who asked for five has
 * asked for each of them, not for all or nothing.
 *
 * **A batch runs in the background** (`startBatch`). The selection is put away at the press and the
 * rows are written side by side behind it, so no host's answer holds the screen, a bar, or the rows
 * that do not wait on it.
 *
 * **A batch is finished on the host where the host can** (`POST batch`, feature `batch`). Each bot's
 * rows are handed over in one request, and the plugin writes Hermes's flag, starts a session's close
 * and disbands a room there, so a reader who closes the app the moment after the press still has
 * the whole pick done. Only a bot whose plugin predates the route is written row by row from here.
 */
import { deleteChat } from "@/components/chat/delete-chat"

import { stopMessage } from "./chat"
import { setArchived } from "./chat-marks"
import { chatOwner } from "./chat-owner"
import { hasServer, serverConfig } from "./connection"
import { db, deleteConversation, updateConversation, type Conversation, type Profile } from "./db"
import {
  hasPluginFeature,
  readHostBatch,
  startHostBatch,
  type HostBatch,
  type HostBatchRow,
} from "./hermes"
import { noteFailure, quietly } from "./report"
import { disbandRoomNow } from "./room-writes"
import type { BulkVerb } from "./selection"
import { tell } from "./tell"
import { randomId } from "./utils"
import { closeSessionWork } from "./workspace"

/** One row the batch could not write, with the reason it was refused. */
export interface BatchRefusal {
  id: string
  error: unknown
}

/**
 * The close a session's own Archive and Delete ask for on their way out: the host puts its work down
 * behind the row, and nothing here waits on it — `closeSession` in `routes/chat.tsx` is the same for
 * one row, and a batch must not stall where the row does not. The close reports its own refusal, so
 * there is nothing for the batch's count to add.
 */
function closeBehind(chat: Conversation, bot: Profile) {
  void closeSessionWork(chat, bot).catch(quietly("Closing a session"))
}

/**
 * Archives every row, one write each, as each row's own `…` archives it (ADR 0235). A code session's
 * Archive stops its run here and asks its host to close what it left, then takes the flag; a chat or a
 * room only takes the flag, and a pick of those never reads the bots at all.
 */
export async function archiveSelection(rows: readonly Conversation[]): Promise<BatchRefusal[]> {
  const bots = rows.some((chat) => chat.projectId)
    ? new Map((await db.profiles.toArray()).map((bot) => [bot.id, bot]))
    : null
  return await each(rows, async (chat) => {
    const bot = chat.projectId && bots ? chatOwner(chat, bots).bot : undefined
    if (bot) {
      stopMessage(chat.id)
      closeBehind(chat, bot)
    }
    await setArchived(chat.id, true)
  })
}

/** Resolves every code session: the same flip its own menu makes, on this device alone. */
export async function resolveSelection(rows: readonly Conversation[]): Promise<BatchRefusal[]> {
  const at = Date.now()
  return await each(rows, (chat) => updateConversation(chat.id, { resolvedAt: at }))
}

/**
 * Takes every row away, each by the act its own kind ends with (ADR 0116): a code session's work is
 * closed on its host before the row goes, a room is disbanded through the bot that answers for it —
 * the host's own record takes the row with it — and a plain chat's row is simply dropped, since
 * Hermes keeps its copy.
 */
export async function deleteSelection(rows: readonly Conversation[]): Promise<BatchRefusal[]> {
  const bots = new Map((await db.profiles.toArray()).map((bot) => [bot.id, bot]))
  return await each(rows, async (chat) => {
    if (chat.room) {
      const bot = chatOwner(chat, bots).bot
      if (!bot) throw new Error("No bot of this device answers for that room.")
      await disbandRoomNow(bot, chat.id, randomId())
      return
    }
    const bot = chatOwner(chat, bots).bot
    if (chat.projectId && bot) closeBehind(chat, bot)
    // A chat's own delete, shared with the row's `…` rather than written twice: a step added there is a
    // step the batch takes too, and it stops this device's turn as the session's own Delete does.
    await deleteChat(chat)
  })
}

/**
 * How many rows of a batch are written at once. Rows go side by side, so one host that is slow to
 * answer — or one that never does, until its timeout — holds up only the rows waiting on it, never the
 * whole pick; a small pool rather than every row at once, so a pick of fifty is not fifty asks landing
 * on one host in the same instant.
 */
export const BATCH_LANES = 4

/** One write per row, side by side, the refusals gathered rather than thrown: what a batch is and how it fails. */
async function each(
  rows: readonly Conversation[],
  write: (chat: Conversation) => Promise<unknown>,
): Promise<BatchRefusal[]> {
  const refused: BatchRefusal[] = []
  let next = 0
  const lane = async () => {
    while (next < rows.length) {
      const chat = rows[next++]
      try {
        await write(chat)
      } catch (error) {
        noteFailure("Writing a selection", error)
        refused.push({ id: chat.id, error })
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(BATCH_LANES, rows.length) }, lane))
  return refused
}

const WRITES: Record<BulkVerb, (rows: readonly Conversation[]) => Promise<BatchRefusal[]>> = {
  archive: archiveSelection,
  resolve: resolveSelection,
  delete: deleteSelection,
}

/** How often a batch the host took is read back while this app is open, and for how long at most. */
export const HOST_BATCH_POLL_MS = 1_000
export const HOST_BATCH_FOLLOW_MS = 2 * 60_000

/** The row as the host's batch names it. */
function hostRow(chat: Conversation): HostBatchRow {
  if (chat.room) return { id: chat.id, kind: "room" }
  if (chat.projectId && chat.hermesSessionId)
    return { id: chat.id, kind: "session", session: chat.hermesSessionId }
  return { id: chat.id, kind: "chat" }
}

/**
 * Reads a batch the host took back until it is done, while this app is open: what it refused is the
 * one sentence the batch owes. A read that fails, or a batch that outlives the follow, ends it here
 * — the host finishes it all the same, and its rows reach this device through the ordinary lists.
 */
async function followHostBatch(bot: Profile, taken: HostBatch): Promise<HostBatch | null> {
  const config = serverConfig(bot)
  const until = Date.now() + HOST_BATCH_FOLLOW_MS
  let batch = taken
  while (batch.state === "running" && Date.now() < until) {
    await new Promise((resolve) => setTimeout(resolve, HOST_BATCH_POLL_MS))
    try {
      batch = await readHostBatch(config, batch.id)
    } catch (error) {
      noteFailure("Reading a selection's batch", error)
      return null
    }
  }
  return batch.state === "done" ? batch : null
}

/**
 * One bot's rows handed to its host whole. This device writes what it can at once — an archive's
 * mark, a chat's or a session's delete — and the host writes everything that is its own. A room's delete is the one row this device waits for: it is
 * the host's disband, and a row taken away before the host said so would be a room still standing.
 *
 * Answers the rows refused, or `null` where the host never took the batch, so the caller writes
 * those rows the old way.
 */
async function handOver(
  verb: "archive" | "delete",
  bot: Profile,
  rows: readonly Conversation[],
): Promise<BatchRefusal[] | null> {
  // What is this device's own is written first, so the rows move under the reader's thumb whatever
  // the host takes: the writes are the rows' own, and writing one again on the way back is harmless.
  const here = await each(rows, async (chat) => {
    if (verb === "archive") {
      if (chat.room) return await setArchived(chat.id, true)
      if (chat.main) return
      if (chat.projectId) stopMessage(chat.id)
      return await updateConversation(chat.id, {
        archived: true,
        pinned: undefined,
        pinnedAt: undefined,
      })
    }
    if (!chat.room) return await deleteChat(chat)
  })
  // A room's archive is its own mark, carried by the chat merge: there is nothing of it to hand over.
  const sent = verb === "archive" ? rows.filter((chat) => !chat.room) : rows
  if (!sent.length) return here
  let taken: HostBatch
  try {
    taken = await startHostBatch(serverConfig(bot), randomId(), verb, sent.map(hostRow))
  } catch (error) {
    noteFailure("Handing a selection to its host", error)
    return null
  }
  const finished = await followHostBatch(bot, taken)
  if (!finished) return here
  const refused = new Set(finished.refused.map((row) => row.id))
  if (verb === "delete") {
    // The rooms the host disbanded leave this device as another device's delete does: without a
    // tombstone of this device's own, since the host's is already the record.
    for (const chat of rows)
      if (chat.room && !refused.has(chat.id))
        await deleteConversation(chat.id, { remote: true }).catch(quietly("Dropping a room"))
  } else {
    // An archive the host refused — Main, which is never put away — takes back the mark written here.
    for (const chat of rows)
      if (refused.has(chat.id))
        await updateConversation(chat.id, {
          archived: chat.archived,
          pinned: chat.pinned,
          pinnedAt: chat.pinnedAt,
        })
  }
  return [...here, ...finished.refused.map((row) => ({ id: row.id, error: new Error(row.error) }))]
}

/**
 * A batch's writes, each bot's rows side by side: handed to the host whole where its plugin takes a
 * batch, and written row by row from here where it does not — or where the host could not be reached
 * to take it, which is no worse than the rows' own `…`. A Resolve is this device's own mark, carried
 * by the chat merge, and asks no host at all.
 */
async function writeBatch(verb: BulkVerb, rows: readonly Conversation[]): Promise<BatchRefusal[]> {
  if (verb === "resolve") return await resolveSelection(rows)
  const bots = new Map((await db.profiles.toArray()).map((bot) => [bot.id, bot]))
  const groups = new Map<string, { bot?: Profile; rows: Conversation[] }>()
  for (const chat of rows) {
    const bot = chatOwner(chat, bots).bot
    const key = bot?.id ?? ""
    const group = groups.get(key) ?? { bot, rows: [] }
    group.rows.push(chat)
    groups.set(key, group)
  }
  const answers = await Promise.all(
    [...groups.values()].map(async ({ bot, rows: owned }) => {
      if (bot && hasServer(bot) && !bot.disabled) {
        const takes = await hasPluginFeature(serverConfig(bot), "batch").catch(() => false)
        if (takes) {
          const handed = await handOver(verb, bot, owned)
          if (handed) return handed
        }
      }
      return await WRITES[verb](owned)
    }),
  )
  return answers.flat()
}

/**
 * A batch, started and let go: the selection is put away at the press, and the writes run behind it.
 * Nothing on screen waits for a host — each row moves as its own write lands, the reader can keep
 * working or walk away, and the one sentence a batch owes, the count that was refused, is told when
 * the last row has answered. Where the host takes the batch it finishes it with this app closed. The
 * promise is the batch's own, for a caller that wants to know when it is over; it never rejects.
 */
export function startBatch(verb: BulkVerb, rows: readonly Conversation[]): Promise<BatchRefusal[]> {
  const batch = [...rows]
  return writeBatch(verb, batch)
    .catch((error: unknown): BatchRefusal[] => {
      // A batch that could not start — the device's bots unreadable — refuses every row it held.
      noteFailure("Writing a selection", error)
      return batch.map((chat) => ({ id: chat.id, error }))
    })
    .then((refused) => {
      // The batch's own sentence about its own count, and never a host's: nothing here is drawn from
      // a refusal's words, so there is no surface holding a control to keep it in (`test-error-toasts`).
      const refusedLine = refused.length ? refusalWords(refused.length, batch.length) : ""
      if (refusedLine) tell.error(refusedLine)
      return refused
    })
}

/** What a batch says when some of it was refused: a count that failed, over the whole pick. */
export function refusalWords(refused: number, total: number): string {
  return `Couldn't finish ${refused} of the ${total}.`
}
