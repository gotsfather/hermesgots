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
 */
import { deleteChat } from "@/components/chat/delete-chat"

import { stopMessage } from "./chat"
import { setArchived } from "./chat-marks"
import { chatOwner } from "./chat-owner"
import { db, updateConversation, type Conversation, type Profile } from "./db"
import { noteFailure, quietly } from "./report"
import { disbandRoomNow } from "./room-writes"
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

/** One write per row, the refusals gathered rather than thrown: what a batch is and how it fails. */
async function each(
  rows: readonly Conversation[],
  write: (chat: Conversation) => Promise<unknown>,
): Promise<BatchRefusal[]> {
  const refused: BatchRefusal[] = []
  for (const chat of rows) {
    try {
      await write(chat)
    } catch (error) {
      noteFailure("Writing a selection", error)
      refused.push({ id: chat.id, error })
    }
  }
  return refused
}

/** What a batch says when some of it was refused: a count that failed, over the whole pick. */
export function refusalWords(refused: number, total: number): string {
  return `Couldn't finish ${refused} of the ${total}.`
}
