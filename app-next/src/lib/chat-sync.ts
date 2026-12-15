/**
 * Each bot's chat list, merged with its plugin's (`GET/POST /chats`): today's app's records, so both
 * apps share the pins, archives, mutes, titles and rooms a reader makes on either. Last write wins,
 * record by record (`lib/merge.ts`); a chat removed here leaves a `chat:` tombstone until the merged
 * list carries the removal.
 *
 * Unlike the bots document this needs no sync key: the list lives on the bot's own host.
 */
import { useSyncExternalStore } from "react"

import { db, type Conversation, type Profile } from "@/lib/db"
import { equal } from "@/lib/equal"
import { CHATS_MERGE_WAIT_MS, LIST_MS, READ_TIMEOUT_MS } from "@/lib/freshness"
import { mergeDocs, type Doc, type Entry } from "@/lib/merge"
import { hasFeature, pluginCall } from "@/lib/plugin-info"

/** The fields a chat's record carries: today's app's list, so neither app drops the other's. */
export const CHAT_FIELDS = [
  "title",
  "titleEdited",
  "hermesSessionId",
  "createdAt",
  "updatedAt",
  "projectId",
  "afk",
  "routine",
  "line",
  "hidden",
  "resolvedAt",
  "discardedAt",
  "draftAt",
  "draftText",
  "opener",
  "openerAt",
  "mode",
  "modelChoice",
  "muted",
  "pinned",
  "pinnedAt",
  "archived",
  "main",
  "room",
  "canvasId",
] as const

/** The fields a room's record may say; the rest of a room's row is this device's. */
const ROOM_FIELDS = ["title", "createdAt", "updatedAt", "room"] as const

type Value = Record<string, unknown>

// A plugin older than `draft_text` refuses a record over its 16 KB cap, failing the whole merge.
const DRAFT_RECORD_CAP = 64 * 1024
const encoder = new TextEncoder()

function carriesDraft(value: Value) {
  return value.draftAt !== undefined && Boolean(value.draftText)
}

async function localChats(
  profileId: string,
  { drafts, marks }: { drafts: boolean; marks: boolean },
) {
  const doc: Doc<Value> = {}
  // A room's marks travel as a record of their own, only to a plugin that lays them back over the room.
  if (marks)
    for (const room of await db.conversations.filter((chat) => Boolean(chat.room)).toArray()) {
      const marksAt = room.roomMarksAt as number | undefined
      if (!marksAt || !seats(room, profileId)) continue
      doc[room.id] = {
        at: marksAt,
        value: {
          roomMarks: {
            pinned: Boolean(room.pinned),
            pinnedAt: (room.pinnedAt as number | undefined) ?? 0,
            archived: Boolean(room.archived),
            marksAt,
          },
        },
      }
    }
  for (const chat of await db.conversations.where("profileId").equals(profileId).toArray()) {
    // A room is projected into every read of the list, never stored as a chat, so never sent as one.
    if (chat.room) continue
    const value = Object.fromEntries(CHAT_FIELDS.map((field) => [field, chat[field]])) as Value
    if (
      !carriesDraft(value) ||
      !drafts ||
      encoder.encode(JSON.stringify(value)).length > DRAFT_RECORD_CAP
    )
      delete value.draftText
    doc[chat.id] = { at: chat.changedAt, value }
  }
  for (const tombstone of await db.tombstones.where("id").startsWith("chat:").toArray())
    if (tombstone.profileId === profileId)
      doc[tombstone.id.slice("chat:".length)] = { at: tombstone.deletedAt, deleted: true }
  return doc
}

/** Whether a room's roster seats this bot, by its Hermes profile name or as the row's own bot. */
function seats(room: Conversation, profileId: string) {
  return room.profileId === profileId
}

async function applyChats(profileId: string, pull: [string, Entry<Value>][]) {
  for (const [id, entry] of pull) {
    const existing = await db.conversations.get(id)
    // Bots on one server share its list; each chat stays with the bot that has it. A room is its
    // Host's, so any of its bots may carry the record.
    if (existing && !existing.room && existing.profileId !== profileId) continue
    if (existing?.room ?? entry.value?.room) {
      await writeRoom(id, entry, existing, profileId)
      continue
    }
    if (entry.deleted) {
      if (existing) await db.conversations.delete(id)
      continue
    }
    const value = entry.value
    if (!value) continue
    // Field by field, so a record that dropped one (a reopened session) clears it here too.
    const synced: Value = Object.fromEntries(CHAT_FIELDS.map((field) => [field, value[field]]))
    // A record naming no model has nothing to say about the chat's pick.
    if (value.modelChoice === undefined) delete synced.modelChoice
    if (!carriesDraft(value)) delete synced.draftText
    if (existing && existing.changedAt === entry.at && sameFields(existing, synced)) continue
    await db.transaction("rw", db.conversations, db.tombstones, async () => {
      await db.conversations.put({
        ...(await db.conversations.get(id)),
        ...synced,
        id,
        profileId,
        changedAt: entry.at,
      } as Conversation)
      await db.tombstones.delete(`chat:${id}`)
    })
  }
}

function sameFields(existing: Conversation, synced: Value) {
  return Object.keys(synced).every((field) => equal(existing[field], synced[field]))
}

async function writeRoom(
  id: string,
  entry: Entry<Value>,
  existing: Conversation | undefined,
  profileId: string,
) {
  if (entry.deleted) {
    // The Host's disband: the row goes, and no tombstone, since a room was never stored as a chat.
    if (existing) await db.conversations.delete(id)
    return
  }
  const value = entry.value
  if (!value) return
  const patch: Value = {}
  for (const field of ROOM_FIELDS) {
    if (value[field] === undefined) continue
    // A Host that answers no members has said nothing about them.
    const members = (value.room as { members?: unknown[] } | undefined)?.members
    if (field === "room" && existing?.room && !members?.length) continue
    patch[field] = value[field]
  }
  const marksAt = value.marksAt as number | undefined
  if (marksAt !== undefined && marksAt > ((existing?.roomMarksAt as number | undefined) ?? 0))
    Object.assign(patch, {
      pinned: value.pinned,
      pinnedAt: value.pinnedAt,
      archived: value.archived,
      roomMarksAt: marksAt,
    })
  if (existing && existing.changedAt === entry.at && sameFields(existing, patch)) return
  await db.conversations.put({
    ...(await db.conversations.get(id)),
    ...patch,
    id,
    // A room keeps the bot that first merged it, so it doesn't hop between bots on every pass.
    profileId: existing?.profileId ?? profileId,
    hermesSessionId: (existing?.hermesSessionId as string | undefined) ?? id,
    changedAt: entry.at,
  } as Conversation)
}

/** Merges one bot's list with its plugin's; false when its host didn't answer. */
async function mergeBot(profile: Profile): Promise<boolean> {
  const host = { baseUrl: profile.baseUrl, apiKey: profile.apiKey }
  const [drafts, marks] = await Promise.all([
    hasFeature(host, "draft_text"),
    hasFeature(host, "room_marks"),
  ])
  const local = await localChats(profile.id, { drafts, marks })
  let merged: Doc<Value>
  try {
    const answer = await pluginCall<{ chats?: Doc<Value> }>(host, "/chats", {
      body: { chats: local },
      signal: AbortSignal.timeout(READ_TIMEOUT_MS),
    })
    merged = answer.chats ?? {}
  } catch {
    return false
  }
  // A room the Host retired is gone whatever clock this device marked it at.
  if (marks)
    for (const id of Object.keys(merged))
      if (merged[id].deleted && local[id]?.value?.roomMarks) delete local[id]
  await applyChats(profile.id, mergeDocs(merged, local).pull)
  for (const tombstone of await db.tombstones.where("id").startsWith("chat:").toArray()) {
    const id = tombstone.id.slice("chat:".length)
    if (tombstone.profileId === profile.id && merged[id]?.at === tombstone.deletedAt)
      await db.tombstones.delete(tombstone.id)
  }
  return true
}

/** Which bots' hosts answered the last pass, for a screen that says a list may be old. */
let heard: Record<string, boolean> = {}
const listeners = new Set<() => void>()

export function useChatListsHeard() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => heard,
  )
}

const running = new Map<string, Promise<boolean>>()

/** Merges these bots' lists now (every bot's when none is named); waits at most a few seconds. */
export async function syncChats(ids?: string[]) {
  const bots = (await db.profiles.toArray()).filter(
    (bot) => !bot.disabled && bot.apiKey && (!ids || ids.includes(bot.id)),
  )
  const passes = bots.map((bot) => {
    const known = running.get(bot.id)
    if (known) return known
    const pass = mergeBot(bot)
      .catch(() => false)
      .then((answered) => {
        heard = { ...heard, [bot.id]: answered }
        for (const listener of listeners) listener()
        return answered
      })
      .finally(() => running.delete(bot.id))
    running.set(bot.id, pass)
    return pass
  })
  await Promise.race([
    Promise.allSettled(passes),
    new Promise((resolve) => setTimeout(resolve, CHATS_MERGE_WAIT_MS)),
  ])
}

let started = false

/** Keeps every bot's list merged: now, each minute while the app shows, and when it comes back. */
export function startChatSync() {
  if (started) return
  started = true
  void syncChats()
  setInterval(() => {
    if (document.visibilityState === "visible") void syncChats()
  }, LIST_MS)
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void syncChats()
  })
}

/** Writes a chat's own fields, moving the clock sync merges on, and sends it on. */
export async function markChat(id: string, changes: Value) {
  const chat = await db.conversations.get(id)
  if (!chat) return
  if (chat.room) {
    // A room's marks have a clock of their own; every other field of a room is the Host's.
    await db.conversations.update(id, { ...changes, roomMarksAt: Date.now() })
  } else await db.conversations.update(id, { ...changes, changedAt: Date.now() })
  void syncChats([chat.profileId])
}

/** Removes a chat here and leaves the tombstone that carries the removal to the plugin. */
export async function removeChat(id: string) {
  const chat = await db.conversations.get(id)
  if (!chat) return
  await db.transaction("rw", db.conversations, db.tombstones, async () => {
    await db.conversations.delete(id)
    if (!chat.room)
      await db.tombstones.put({
        id: `chat:${id}`,
        profileId: chat.profileId,
        deletedAt: Date.now(),
      })
  })
  if (!chat.room) void syncChats([chat.profileId])
}
