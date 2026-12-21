/**
 * Every bot's activity for the hub chrome: each bot's live presence from its runs and how many runs
 * ended unread in its threads, code sessions and rooms. The hub watches every enabled bot's runs so
 * the face's count and Roster can tell the reader another bot has news without leaving the one they
 * are with; the current bot's own rows stay the threads list's, which reads the same rule.
 */
import { useLiveQuery } from "dexie-react-hooks"
import { useMemo, useRef } from "react"

import type { Bot } from "@/components/bots"
import { activityOf, livePresence } from "@/lib/attention"
import { db, type Conversation, type Profile } from "@/lib/db"
import { NO_RUNS, useLiveRuns } from "@/lib/live-runs"
import { endedWith, useNoticeNews } from "@/lib/notice-news"

const NO_CHATS: Conversation[] = []

export function useBotsActivity(bots: Bot[], profiles: Profile[]): Bot[] {
  const live = useLiveRuns(profiles)
  const chats = useLiveQuery(() => db.conversations.toArray(), [])
  const news = useNoticeNews()
  // A write to any conversation re-runs the query; a bot whose own fields did not move keeps its
  // object and the list keeps its identity, so opening a thread does not hand the hub a new bot.
  const seen = useRef(new Map<string, Bot>())
  const previous = useRef<Bot[] | undefined>(undefined)
  return useMemo(() => {
    const allChats = chats ?? NO_CHATS
    const next = bots.map((bot) => {
      const runs = live.get(bot.id) ?? NO_RUNS
      const read = Object.keys(news).length
        ? { ...runs, ended: endedWith(runs.ended, news) }
        : runs
      const activity = activityOf(
        allChats.filter((chat) => chat.profileId === bot.id),
        read,
      )
      const presence = livePresence(bot.presence, runs)
      const unread = activity.unread
      const status =
        unread > 0 && presence !== "offline" && !bot.status ? `${unread} unread` : bot.status
      const held = seen.current.get(bot.id)
      if (
        held &&
        held.name === bot.name &&
        held.host === bot.host &&
        held.face === bot.face &&
        held.presence === presence &&
        (held.news ?? 0) === unread &&
        held.status === status
      )
        return held
      const made: Bot = {
        ...bot,
        presence,
        ...(unread > 0 ? { news: unread } : {}),
        ...(status !== undefined ? { status } : {}),
      }
      seen.current.set(bot.id, made)
      return made
    })
    const was = previous.current
    if (was && was.length === next.length && was.every((one, at) => one === next[at])) return was
    previous.current = next
    return next
  }, [bots, live, chats, news])
}
