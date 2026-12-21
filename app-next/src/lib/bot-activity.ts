/**
 * Every bot's activity for the hub chrome: each bot's live presence from its runs and how many runs
 * ended unread in its threads, code sessions and rooms. The hub watches every enabled bot's runs so
 * the face's count and Roster can tell the reader another bot has news without leaving the one they
 * are with; the current bot's own rows stay the threads list's, which reads the same rule.
 */
import { useLiveQuery } from "dexie-react-hooks"
import { useMemo } from "react"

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
  return useMemo(() => {
    const allChats = chats ?? NO_CHATS
    return bots.map((bot) => {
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
      return {
        ...bot,
        presence,
        ...(unread > 0
          ? {
              news: unread,
              ...(presence !== "offline" && !bot.status ? { status: `${unread} unread` } : {}),
            }
          : {}),
      }
    })
  }, [bots, live, chats, news])
}
