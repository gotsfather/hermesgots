/**
 * Threads with a real bot: its side chats, rooms and coding sessions from this device's copy of its
 * chat list, their waits and runs from its host, and the routines it still runs today. The hub draws
 * the list in its middle and the box or the selection bar in its dock, so this hands back each part.
 */
import { useLiveQuery } from "dexie-react-hooks"
import { useEffect, useMemo, useState } from "react"

import type { Bot } from "@/components/bots"
import type { LaterRow, Thread } from "@/components/threads-data"
import { useThreadsList } from "@/components/threads-screen"
import { db, type Profile } from "@/lib/db"
import { NO_RUNS, useLiveRuns } from "@/lib/live-runs"
import { endedWith, useNoticeNews } from "@/lib/notice-news"
import { laterToday, useHostJobs } from "@/lib/routines-today"
import { tell } from "@/lib/tell"
import { fillLines } from "@/lib/thread-lines"
import {
  archiveThreads,
  removeThreads,
  renameThread,
  resolveThreads,
  toggleMute,
  togglePin,
} from "@/lib/thread-marks"
import { seatingBots } from "@/lib/rooms"
import { isThread, threadsOf } from "@/lib/threads"

const NO_PROFILES: Profile[] = []

/** The clock a list reads its dates by, moved each minute so Today rolls over at midnight. */
function useMinute() {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

export function useThreadsPlace(
  bot: Bot,
  bots: Bot[],
  {
    onOpen,
    onNew,
    onLater,
  }: {
    onOpen: (t: Thread) => void
    onNew: (text: string) => void
    onLater: (r: LaterRow) => void
  },
) {
  const profile = useLiveQuery(() => db.profiles.get(bot.id), [bot.id])
  // The bot's own chats, and every room its roster seats it in, whichever bot carried the record here,
  // with the bots each room seats for its faces.
  const read = useLiveQuery(async () => {
    const own = await db.conversations.where("profileId").equals(bot.id).toArray()
    const rooms = await db.conversations.filter((chat) => Boolean(chat.room)).toArray()
    const profiles = rooms.length ? await db.profiles.toArray() : []
    const seating = new Map<string, string[]>()
    for (const room of rooms) {
      const seated = seatingBots(room, profiles).map((seat) => seat.id)
      if (seated.includes(bot.id)) seating.set(room.id, seated)
    }
    const chats = [
      ...own.filter((chat) => !chat.room),
      ...rooms.filter((room) => seating.has(room.id)),
    ]
    return { chats, seating }
  }, [bot.id])
  const chats = read?.chats
  const seating = read?.seating
  const watched = useMemo(() => (profile ? [profile] : NO_PROFILES), [profile])
  const live = useLiveRuns(watched).get(bot.id) ?? NO_RUNS
  // A notice that landed with the app closed is an end too, though the host may answer none for it.
  const news = useNoticeNews()
  const runs = useMemo(() => ({ ...live, ended: endedWith(live.ended, news) }), [live, news])
  const jobs = useHostJobs(profile)
  const later = useMemo(() => laterToday(jobs ?? []), [jobs])
  const now = useMinute()
  const rows = useMemo(() => {
    const threads = threadsOf(chats ?? [], runs, now)
    // A room's members as the faces of the bots its roster seats on this device, in roster order.
    return threads.map((t) =>
      t.kind === "room"
        ? {
            ...t,
            faces: (seating?.get(t.id) ?? []).flatMap((id) => {
              const face = bots.find((b) => b.id === id)
              return face ? [face] : []
            }),
          }
        : t,
    )
  }, [chats, runs, now, bots, seating])

  // The lines the shown rows lack, a few sessions at a time.
  useEffect(() => {
    if (profile && chats) void fillLines(profile, chats.filter(isThread))
  }, [profile, chats])

  const today = new Date(now).toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
  })
  const marks = {
    pin: (t: Thread) => (profile ? togglePin(profile, t.id) : undefined),
    mute: (t: Thread) => toggleMute(t.id),
    rename: (t: Thread, title: string) =>
      profile ? renameThread(profile, t.id, title) : undefined,
    archive: (ids: string[], archived: boolean) =>
      profile ? archiveThreads(profile, ids, archived) : undefined,
    resolve: (ids: string[]) => resolveThreads(ids),
    remove: (ids: string[]) => (profile ? removeThreads(profile, ids) : undefined),
  }
  const list = useThreadsList({
    botName: bot.name,
    rows,
    later,
    today,
    marks,
    onOpen,
    onLater,
    onNew,
    say: (text) => tell(text),
  })
  return { ...list, rows, later, jobs }
}
