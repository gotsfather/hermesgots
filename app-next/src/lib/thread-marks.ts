/**
 * The reader's marks on a bot's threads: pin, mute, rename, archive, resolve and delete, as today's
 * app makes them. Each is written here first, so the list answers at once, and goes on to the host:
 * through the chat list's sync, and through the plugin's own route where Hermes keeps the flag too
 * (a pin or an archive on its session, a room's name and its end, a selection's batch).
 */
import { dropChats, markChat, syncChats, writeMarks } from "@/lib/chat-sync"
import { db, type Conversation, type Profile } from "@/lib/db"
import { recordRead } from "@/lib/read-sync"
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
    // A pin is this store's own field, so the next merge carries the reader's mark on.
  }
}

/** Sends one write to the host; false when it refused or didn't answer. */
async function tried(task: () => Promise<unknown>) {
  try {
    await task()
    return true
  } catch {
    return false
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
    if (!(await hasFeature(hostOf(bot), "rooms_write"))) return "This room’s host can’t rename it."
    const renamed = await tried(() =>
      pluginCall(hostOf(bot), `/rooms/${encodeURIComponent(roomId(chat))}`, {
        body: { event_id: randomId(), name: title },
        signal: writeSignal(),
      }),
    )
    if (!renamed) return `Couldn’t rename “${chat.title}”. Try again.`
    await db.conversations.update(id, { title })
    void syncChats([bot.id])
    return undefined
  }
  await markChat(id, { title, titleEdited: true })
  return undefined
}

/**
 * Archives or brings back threads; archiving clears a pin, as today. Hermes keeps a chat's archive on
 * its session, and the list's merge lays that flag back over the record, so the route has to land:
 * the list goes to the host first, so a chat made a moment ago is there to be archived, and a
 * refusal is said rather than undone quietly by the next merge.
 */
export async function archiveThreads(bot: Profile, ids: string[], archived: boolean) {
  const at = Date.now()
  const chats = (await db.conversations.bulkGet(ids)).filter((c): c is Conversation => Boolean(c))
  const bots = await writeMarks(
    chats.map((chat) => chat.id),
    () =>
      archived
        ? { archived, archivedAt: at, pinned: false, pinnedAt: undefined }
        : { archived, archivedAt: undefined },
  )
  await syncChats(bots)
  const host = hostOf(bot)
  const own = chats.filter((chat) => !chat.room)
  let landed = true
  if (own.length && archived && (await hasFeature(host, "batch")))
    landed = await tried(() => startBatch(host, "archive", own))
  else if (own.length && (await hasFeature(host, "session_archive")))
    for (const chat of own)
      landed =
        (await tried(() =>
          pluginCall(host, `/chats/${encodeURIComponent(chat.id)}/archived`, {
            body: { archived },
            signal: writeSignal(),
          }),
        )) && landed
  if (!landed)
    return archived
      ? "Couldn’t archive it on the host. Try again."
      : "Couldn’t bring it back on the host. Try again."
  if (archived) return ids.length === 1 ? "Archived" : `Archived ${ids.length}`
  return undefined
}

/** Resolves coding sessions: a mark of the reader's, as today; Reopen clears it. */
export async function resolveThreads(ids: string[]) {
  const at = Date.now()
  const bots = await writeMarks(ids, () => ({ resolvedAt: at }))
  if (bots.length) void syncChats(bots)
  return ids.length === 1 ? "Resolved" : `Resolved ${ids.length}`
}

export async function reopenThread(id: string) {
  await markChat(id, { resolvedAt: undefined })
}

/** Deletes threads; a room is disbanded on its Host instead, where its Host allows it. */
export async function removeThreads(bot: Profile, ids: string[]) {
  const chats = (await db.conversations.bulkGet(ids)).filter((c): c is Conversation => Boolean(c))
  const host = hostOf(bot)
  const rooms = chats.filter((chat) => chat.room)
  const own = chats.filter((chat) => !chat.room)
  if (rooms.length && !(await hasFeature(host, "rooms_write")))
    return "This room’s host can’t disband it."
  const gone: string[] = []
  for (const room of rooms) {
    const disbanded = await tried(() =>
      pluginCall(host, `/rooms/${encodeURIComponent(roomId(room))}/disband`, {
        body: { cancel_id: randomId() },
        signal: writeSignal(),
      }),
    )
    if (!disbanded) {
      await dropChats(gone)
      return `Couldn’t disband “${room.title}”. Try again.`
    }
    gone.push(room.id)
  }
  if (own.length && (await hasFeature(host, "batch")))
    await quietly(() => startBatch(host, "delete", own))
  const bots = await dropChats([...gone, ...own.map((chat) => chat.id)])
  if (bots.length) void syncChats(bots)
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

/** Marks a thread read up to now here and on the chat's host, so its dot goes on every device. */
export async function markRead(id: string) {
  await recordRead(id, Date.now())
}
