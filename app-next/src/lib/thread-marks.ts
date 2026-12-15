/**
 * The reader's marks on a bot's threads: pin, mute, rename, archive, resolve and delete, as today's
 * app makes them. Each is written here first, so the list answers at once, and goes on to the host:
 * through the chat list's sync, and through the plugin's own route where Hermes keeps the flag too
 * (a pin or an archive on its session, a room's name and its end, a selection's batch).
 */
import { markChat, removeChat, syncChats } from "@/lib/chat-sync"
import { db, type Conversation, type Profile } from "@/lib/db"
import { WRITE_TIMEOUT_MS } from "@/lib/freshness"
import { hasFeature, pluginCall, type HostConnection } from "@/lib/plugin-info"
import { kindOf, PIN_FULL, PIN_LIMIT } from "@/lib/threads"
import { randomId } from "@/lib/utils"

const hostOf = (bot: Profile): HostConnection => ({ baseUrl: bot.baseUrl, apiKey: bot.apiKey })

function writeSignal() {
  return AbortSignal.timeout(WRITE_TIMEOUT_MS)
}

/** Sends one write to the host, quietly: the mark already stands here, and sync carries it on. */
async function quietly(task: () => Promise<unknown>) {
  try {
    await task()
  } catch {
    // The host's flag catches up on the next merge; the reader's mark is already kept.
  }
}

function roomId(chat: Conversation) {
  return (chat.room as { id?: string } | undefined)?.id ?? chat.id
}

/** Pins or unpins one thread. Answers the app's sentence when a sixth pin is refused. */
export async function togglePin(bot: Profile, id: string): Promise<string | undefined> {
  const chat = await db.conversations.get(id)
  if (!chat) return undefined
  const pinned = !chat.pinned
  if (pinned) {
    // Across the whole app, as today: every bot's pins count, archived ones never stand pinned.
    const count = await db.conversations.filter((c) => Boolean(c.pinned) && !c.archived).count()
    if (count >= PIN_LIMIT) return PIN_FULL
  }
  await markChat(id, { pinned, pinnedAt: pinned ? Date.now() : undefined })
  if (!chat.room && (await hasFeature(hostOf(bot), "session_pin")))
    await quietly(() =>
      pluginCall(hostOf(bot), `/chats/${encodeURIComponent(id)}/pinned`, {
        body: { pinned },
        signal: writeSignal(),
      }),
    )
  return undefined
}

export async function toggleMute(id: string) {
  const chat = await db.conversations.get(id)
  if (chat) await markChat(id, { muted: !chat.muted })
}

export async function renameThread(bot: Profile, id: string, title: string) {
  const chat = await db.conversations.get(id)
  if (!chat) return
  if (chat.room) {
    // A room's name is its Host's: the Host renames it, and the next merge carries the name here.
    await db.conversations.update(id, { title })
    await quietly(() =>
      pluginCall(hostOf(bot), `/rooms/${encodeURIComponent(roomId(chat))}`, {
        body: { event_id: randomId(), name: title },
        signal: writeSignal(),
      }),
    )
    void syncChats([bot.id])
    return
  }
  await markChat(id, { title, titleEdited: true })
}

/** Archives or brings back threads; archiving clears a pin, as today. */
export async function archiveThreads(bot: Profile, ids: string[], archived: boolean) {
  const chats = (await db.conversations.bulkGet(ids)).filter((c): c is Conversation => Boolean(c))
  for (const chat of chats)
    await markChat(
      chat.id,
      archived ? { archived, pinned: false, pinnedAt: undefined } : { archived },
    )
  const host = hostOf(bot)
  const own = chats.filter((chat) => !chat.room)
  if (archived && own.length > 1 && (await hasFeature(host, "batch")))
    await quietly(() => startBatch(host, "archive", own))
  else if (await hasFeature(host, "session_archive"))
    for (const chat of own)
      await quietly(() =>
        pluginCall(host, `/chats/${encodeURIComponent(chat.id)}/archived`, {
          body: { archived },
          signal: writeSignal(),
        }),
      )
  if (archived) return ids.length === 1 ? "Archived" : `Archived ${ids.length}`
  return undefined
}

/** Resolves coding sessions: a mark of the reader's, as today; Reopen clears it. */
export async function resolveThreads(ids: string[]) {
  for (const id of ids) await markChat(id, { resolvedAt: Date.now() })
  return ids.length === 1 ? "Resolved" : `Resolved ${ids.length}`
}

export async function reopenThread(id: string) {
  await markChat(id, { resolvedAt: undefined })
}

/** Deletes threads; a room is disbanded on its Host instead. */
export async function removeThreads(bot: Profile, ids: string[]) {
  const chats = (await db.conversations.bulkGet(ids)).filter((c): c is Conversation => Boolean(c))
  const host = hostOf(bot)
  const rooms = chats.filter((chat) => chat.room)
  const own = chats.filter((chat) => !chat.room)
  for (const room of rooms) {
    try {
      await pluginCall(host, `/rooms/${encodeURIComponent(roomId(room))}/disband`, {
        body: { cancel_id: randomId() },
        signal: writeSignal(),
      })
      await removeChat(room.id)
    } catch {
      return `Couldn’t disband “${room.title}”. Try again.`
    }
  }
  if (own.length && (await hasFeature(host, "batch")))
    await quietly(() => startBatch(host, "delete", own))
  for (const chat of own) await removeChat(chat.id)
  return undefined
}

function startBatch(host: HostConnection, verb: "archive" | "delete", chats: Conversation[]) {
  return pluginCall(host, "/batch", {
    body: {
      id: randomId(),
      verb,
      rows: chats.map((chat) => ({
        id: chat.id,
        kind: kindOf(chat) === "session" ? "session" : "chat",
        session: chat.hermesSessionId,
      })),
    },
    signal: writeSignal(),
  })
}

/** Marks a thread read up to now, so its dot goes until its run ends again. */
export async function markRead(id: string) {
  await db.conversations.update(id, { readAt: Date.now() })
}
