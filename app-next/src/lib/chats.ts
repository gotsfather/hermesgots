/**
 * A bot's chats on this device. Chat opens the bot's newest one, and the first message in a new
 * bot makes it: the record keeps today's shape, and its session id is the one Hermes keys the
 * transcript by.
 */
import Dexie from "dexie"

import { db, type Conversation, type ModelChoice } from "@/lib/db"
import { randomId } from "@/lib/utils"

/** What a chat is called until it has a title of its own: today's app's words. */
export const NEW_CHAT_TITLE = "New chat"

/** The chat a bot opens on: the one used last, or none yet. */
export async function newestChat(profileId: string): Promise<Conversation | undefined> {
  return db.conversations
    .where("[profileId+updatedAt]")
    .between([profileId, Dexie.minKey], [profileId, Dexie.maxKey])
    .last()
}

/**
 * The chat a bot's Chat opens: its Main, the one record the plugin flags `main`. Before any list has
 * come from the host there is none, so the bot's newest plain chat stands in, never a thread.
 */
export async function mainChat(profileId: string): Promise<Conversation | undefined> {
  const chats = await db.conversations.where("profileId").equals(profileId).toArray()
  const main = chats.find((chat) => chat.main)
  if (main) return main
  return chats
    .filter(
      (chat) => !chat.room && !chat.projectId && !chat.canvasId && !chat.routine && !chat.hidden,
    )
    .sort((a, b) => a.updatedAt - b.updatedAt)
    .at(-1)
}

/** Makes a chat for a bot's first message. */
export async function createChat(
  profileId: string,
  modelChoice?: ModelChoice,
  /** What else the chat starts with, such as the project a coding session works in. */
  extra?: Partial<Conversation>,
): Promise<Conversation> {
  const now = Date.now()
  const chat: Conversation = {
    id: randomId(),
    profileId,
    title: NEW_CHAT_TITLE,
    hermesSessionId: `gots-${randomId()}`,
    createdAt: now,
    updatedAt: now,
    changedAt: now,
    ...(modelChoice ? { modelChoice } : {}),
    ...extra,
  }
  await db.conversations.add(chat)
  return chat
}

/**
 * Moves a chat to the top of its bot's list. Both clocks move together, as today's
 * `updateConversation` does: `updatedAt` orders the list, `changedAt` is what sync merges on.
 */
export async function touchChat(id: string) {
  const now = Date.now()
  await db.conversations.update(id, { updatedAt: now, changedAt: now })
}
