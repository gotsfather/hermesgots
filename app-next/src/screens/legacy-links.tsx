/**
 * Today's app's addresses, as pushes, the service worker, a tray's tap and shared links still carry
 * them (`lib/legacy-paths.ts`): each lands on the matching screen of a bot's hub. A chat or a session
 * opens its own bot's thread, or its Chat where it is the bot's Main; a session this device doesn't
 * hold yet is asked of the hosts once. A place or a Workshop screen opens on the bot this device was
 * in last, since the link names none.
 */
import { useEffect, useState } from "react"
import { Navigate, useLocation } from "react-router"

import { Mark } from "@/components/mark"
import { syncChats } from "@/lib/chat-sync"
import { db, type Conversation } from "@/lib/db"
import { openingBot, useHubBots, useRecentBots } from "@/lib/hub-bots"

/** The hub's page each of today's screens is, where the link names no chat. */
const PAGES: Record<string, string> = {
  routines: "routines",
  projects: "projects",
  meetings: "meetings",
  research: "research",
  code: "code",
  rooms: "rooms",
  canvas: "canvas",
}

/** Where a chat opens: its bot's Chat where it is the Main, else the thread itself. */
function chatPath(chat: { id: string; profileId: string; main?: unknown }) {
  const bot = `/bot/${encodeURIComponent(chat.profileId)}`
  return chat.main ? `${bot}/chat` : `${bot}/threads/${encodeURIComponent(chat.id)}`
}

function decoded(segment: string | undefined) {
  if (!segment) return undefined
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

async function findChat(kind: "c" | "s", id: string) {
  return kind === "c"
    ? db.conversations.get(id)
    : db.conversations.where("hermesSessionId").equals(id).first()
}

/** Reads the chat a link names, asking the hosts once for a session this device hasn't merged yet. */
function useLinkedChat(kind: "c" | "s" | undefined, id: string | undefined) {
  const [found, setFound] = useState<{ key: string; chat: Conversation | null }>()
  const key = `${kind}:${id}`
  useEffect(() => {
    if (!kind || !id) return
    let cancelled = false
    void (async () => {
      let chat = await findChat(kind, id)
      if (!chat) {
        await syncChats().catch(() => undefined)
        chat = await findChat(kind, id)
      }
      if (!cancelled) setFound({ key, chat: chat ?? null })
    })()
    return () => {
      cancelled = true
    }
  }, [kind, id, key])
  return found?.key === key ? found.chat : undefined
}

export function LegacyLink() {
  const { pathname } = useLocation()
  const [, head, id] = pathname.split("/")
  const kind = head === "c" || head === "s" ? head : undefined
  const chat = useLinkedChat(kind, decoded(id))
  const { bots, loaded } = useHubBots()
  const recent = useRecentBots()
  if (kind) {
    if (chat === undefined) return <Mark />
    if (chat) return <Navigate to={chatPath(chat)} replace />
  }
  if (!loaded) return <Mark />
  const bot = openingBot(bots, recent)
  if (!bot) return <Navigate to="/" replace />
  const page = PAGES[head] ?? "chat"
  return <Navigate to={`/bot/${encodeURIComponent(bot.id)}/${page}`} replace />
}
