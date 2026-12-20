/**
 * Threads with a real bot: its side chats, rooms and coding sessions from this device's copy of its
 * chat list, their waits and runs from its host, and the routines it still runs today. The hub draws
 * the list in its middle and the box or the selection bar in its dock, so this hands back each part.
 */
import { useLiveQuery } from "dexie-react-hooks"
import { useEffect, useEffectEvent, useMemo, useState } from "react"

import type { Bot } from "@/components/bots"
import type { Thread } from "@/components/threads-data"
import { useThreadsList, type ThreadsSend } from "@/components/threads-screen"
import { db, type Profile } from "@/lib/db"
import { NO_RUNS, useLiveRuns } from "@/lib/live-runs"
import { endedWith, useNoticeNews } from "@/lib/notice-news"
import { usePluginInfo, type HostConnection } from "@/lib/plugin-info"
import { startable } from "@/lib/project-board"
import { PROJECT_FEATURES } from "@/lib/projects-host"
import { laterToday, useHostJobs } from "@/lib/routines-today"
import { useProjectList } from "@/screens/host-reads"
import { tell } from "@/lib/tell"
import { fillLines, legacyTitle, lineClock } from "@/lib/thread-lines"
import {
  archiveThreads,
  removeThreads,
  renameThread,
  resolveThreads,
  toggleMute,
  togglePin,
} from "@/lib/thread-marks"
import { seatingBots } from "@/lib/rooms"
import { isArchived, isThread, threadsOf } from "@/lib/threads"
import { useMinute } from "@/lib/use-minute"

const NO_PROFILES: Profile[] = []

export function useThreadsPlace(
  bot: Bot,
  bots: Bot[],
  {
    onScreen,
    shown,
    onOpen,
    onNew,
    onStartWith,
    onStartCode,
    onProjects,
    onRemoved,
    onBack,
    backTo,
    startCode,
  }: {
    /** Whether the list shows anywhere: off screen, its routines and lines aren't read. */
    onScreen: boolean
    /** Whether the All threads page is the page open now: opening it again starts on Thread. */
    shown?: boolean
    onOpen: (t: Thread) => void
    /** Back out of the page, to the page it was opened over. */
    onBack?: () => void
    backTo?: string
    onNew: (text: string, extra?: ThreadsSend) => void
    onStartWith?: (how: "talk", text: string) => void
    /** Starts a new thread as a code session in the project. */
    onStartCode?: (text: string, projectId: string, extra?: ThreadsSend) => void
    /** Opens Projects where there is none ready. */
    onProjects?: () => void
    /** Threads just deleted, so the one open can be left. */
    onRemoved?: (ids: string[]) => void
    /** Opens the box on the Code session step: the sidebar's + New code session lands here. */
    startCode?: boolean
  },
) {
  const profile = useLiveQuery(() => db.profiles.get(bot.id), [bot.id])
  // The bot's own chats, and every room its roster seats it in, whichever bot carried the record here,
  // with the bots each room seats for its faces.
  const read = useLiveQuery(async () => {
    const own = await db.conversations.where("profileId").equals(bot.id).toArray()
    const rooms = await db.conversations.where("_isRoom").equals(1).toArray()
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
  const server = profile?.baseUrl
  const key = profile?.apiKey
  const host = useMemo<HostConnection | undefined>(
    () => (server !== undefined && key !== undefined ? { baseUrl: server, apiKey: key } : undefined),
    [server, key],
  )
  const info = usePluginInfo(onScreen ? host : undefined)
  const canCode = Boolean(
    onScreen && profile && info?.features.includes("sessions") && info.features.includes(PROJECT_FEATURES.list),
  )
  const projectList = useProjectList(host, canCode, `threads-start:${bot.id}`)
  const projects =
    projectList.projects && startable(projectList.projects).map((p) => ({ id: p.id, name: p.name }))
  const [projectId, setProjectId] = useState("")
  const project = projects?.find((p) => p.id === projectId) ?? projects?.[0]
  const watched = useMemo(() => (profile ? [profile] : NO_PROFILES), [profile])
  const live = useLiveRuns(watched).get(bot.id) ?? NO_RUNS
  // A notice that landed with the app closed is an end too, though the host may answer none for it.
  const news = useNoticeNews()
  const runs = useMemo(() => ({ ...live, ended: endedWith(live.ended, news) }), [live, news])
  const jobs = useHostJobs(onScreen ? profile : undefined)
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

  // The lines the shown rows lack, a few sessions at a time: only the rows a list shows, keyed by
  // what makes one due, so a write elsewhere in the table doesn't start another pass. A title an
  // older build kept local is landed wherever its record is, even outside the list's rows.
  const due = (chats ?? []).filter((chat) => {
    if (chat.room) return false
    if (legacyTitle(chat) !== undefined) return true
    if (!isThread(chat) || isArchived(chat) || chat.resolvedAt) return false
    return ((chat.lineAt as number | undefined) ?? 0) < lineClock(chat, runs)
  })
  const dueKey = due.map((chat) => `${chat.id}:${lineClock(chat, runs)}`).join(",")
  const fill = useEffectEvent(() => {
    if (profile && due.length) void fillLines(profile, due, runs)
  })
  useEffect(() => {
    if (onScreen && dueKey) fill()
  }, [onScreen, dueKey])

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
    botId: bot.id,
    connection: host && { server: host.baseUrl, key: host.apiKey },
    rows,
    shown,
    onBack,
    backTo,
    initialChoice: startCode ? "code" : undefined,
    marks,
    onOpen,
    onNew,
    onStartWith,
    code: canCode
      ? {
          projects,
          failed: projectList.failed,
          project,
          onProject: (picked) => setProjectId(picked.id),
          onProjects,
          onStart: (text, extra) => {
            if (!project) {
              tell("Choose a project first")
              return
            }
            onStartCode?.(text, project.id, extra)
          },
        }
      : undefined,
    say: (text) => tell(text),
    onRemoved,
  })
  return { ...list, rows, later, jobs }
}
