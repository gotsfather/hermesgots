/**
 * A bot's hub, with real bots: the header's face, Roster on a hold, the sidebar, rail or drawer, and
 * the bot's chat in the middle. The app opens on the bot this device was in last. Switching bots
 * replaces the address rather than adding to history (ADR 0144); a page opened from Chat is pushed
 * over it, so back returns to Chat and back again leaves the app.
 *
 * Built so far are Chat, which talks to the bot (`chat-place.tsx`), Threads, Settings, the bot's
 * profile (`profile-place.tsx`), where a tap on the face goes while a hold opens Roster, and
 * Projects (`projects-place.tsx`). The whole shell is
 * there: the row of places, the sidebar's places, search and Workshop's tiles all open their page,
 * and a page not built yet says so (`unbuilt-page.tsx`). Manage stays out until its milestone.
 */
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { createPortal } from "react-dom"
import { CheckCheckIcon, ChevronRightIcon } from "lucide-react"
import { Navigate, useLocation, useNavigate, useNavigationType, useParams } from "react-router"

import { needYou, type Bot } from "@/components/bots"
import type { ProfileTab } from "@/components/profile-parts"
import { Hub } from "@/components/hub"
import { FaceButton } from "@/components/face-button"
import { FaceBar, ThreadBar } from "@/components/thread-bar"
import { Mark } from "@/components/mark"
import { NO_LINES, WORKSHOP, type PlaceLine } from "@/components/menu-data"
import { PLACES, type Place } from "@/components/places"
import { Presence } from "@/components/presence"
import { PhoneMenuDrawer } from "@/components/phone-drawer"
import { Responsive, useDevice, type Device } from "@/components/responsive"
import { Roster, RosterHint } from "@/components/roster"
import { BotCard, SidebarFoot, SidebarThreads } from "@/components/sidebar"
import { ALL_THREADS } from "@/components/places"
import { todayCounts, type LaterRow, type Thread } from "@/components/threads-data"
import { ResolvedCard } from "@/components/threads-screen"
import type { Mention } from "@/lib/mention-marker"
import type { SessionMode } from "@/lib/session-work"
import { quoteText } from "@/lib/words"
import {
  QUIET_WORKSHOP,
  type WorkshopId,
  type WorkshopLine,
  type WorkshopProps,
} from "@/components/workshop"
import { isFailing, isPaused, routinesOf } from "@/lib/routine-plan"
import { useBubbleMirror, useBubbleTakeaways } from "@/lib/bubble"
import { openingBot, useHubBots, useRecentBots, visitBot } from "@/lib/hub-bots"
import { readLocal, writeLocal } from "@/lib/local"
import { morphFace, changePage, swapBot, type PagePattern } from "@/lib/motion"
import { tell } from "@/lib/tell"
import { isSettingsSection, type SettingsSectionId } from "@/lib/settings-sections"
import { useShelfUnread } from "@/lib/shelf-unread"
import { markRead, reopenThread } from "@/lib/thread-marks"
import { subpageAt, subpageBack, subpageSegment } from "@/lib/profile-subpages"
import { Spinner } from "@/components/ui/spinner"
import { useChatPlace, type ChatPlace } from "./chat-place"
import type { CodeSessionOptions, CodeSessionPlace } from "./code-session"
import type { PlaceMeta, PlaceSlots } from "./place-slots"
import { useThreadsPlace } from "./threads-place"
import { UnbuiltPage } from "./unbuilt-page"

const NewBotSheet = lazy(() => import("./new-bot-sheet").then((m) => ({ default: m.NewBotSheet })))
const SettingsPage = lazy(() =>
  import("./settings-place").then((m) => ({ default: m.SettingsPage })),
)
const ProfilePlace = lazy(() =>
  import("./profile-place").then(({ useProfilePlace }) => ({
    default: function ProfilePlace({
      bot,
      bots,
      options,
      render,
    }: {
      bot: Bot
      bots: Bot[]
      options: Parameters<typeof useProfilePlace>[2]
      render: (slots: PlaceSlots) => ReactNode
    }) {
      return render(useProfilePlace(bot, bots, options))
    },
  })),
)
const ProjectsPlace = lazy(() =>
  import("./projects-place").then(({ useProjectsPlace }) => ({
    default: function ProjectsPlace({
      bot,
      bots,
      options,
      render,
    }: {
      bot: Bot
      bots: Bot[]
      options: Parameters<typeof useProjectsPlace>[2]
      render: (slots: PlaceSlots) => ReactNode
    }) {
      return render(useProjectsPlace(bot, bots, options))
    },
  })),
)
const CodePlace = lazy(() =>
  import("./code-place").then(({ useCodePlace }) => ({
    default: function CodePlace({
      bot,
      options,
      render,
    }: {
      bot: Bot
      options: Parameters<typeof useCodePlace>[1]
      render: (slots: PlaceSlots) => ReactNode
    }) {
      return render(useCodePlace(bot, options))
    },
  })),
)
const RoutinesPlace = lazy(() =>
  import("./routines-place").then(({ useRoutinesPlace }) => ({
    default: function RoutinesPlace({
      bot,
      options,
      render,
    }: {
      bot: Bot
      options: Parameters<typeof useRoutinesPlace>[1]
      render: (slots: PlaceSlots) => ReactNode
    }) {
      return render(useRoutinesPlace(bot, options))
    },
  })),
)
const MeetingsPlace = lazy(() =>
  import("./meetings-place").then(({ useMeetingsPlace }) => ({
    default: function MeetingsPlace({
      bot,
      options,
      render,
    }: {
      bot: Bot
      options: Parameters<typeof useMeetingsPlace>[1]
      render: (slots: PlaceSlots) => ReactNode
    }) {
      return render(useMeetingsPlace(bot, options))
    },
  })),
)
const CanvasPlace = lazy(() =>
  import("./canvas-place").then(({ useCanvasPlace }) => ({
    default: function CanvasPlace({
      bot,
      options,
      render,
    }: {
      bot: Bot
      options: Parameters<typeof useCanvasPlace>[1]
      render: (slots: PlaceSlots) => ReactNode
    }) {
      return render(useCanvasPlace(bot, options))
    },
  })),
)
const ResearchPlace = lazy(() =>
  import("./research-place").then(({ useResearchPlace }) => ({
    default: function ResearchPlace({
      bot,
      options,
      render,
    }: {
      bot: Bot
      options: Parameters<typeof useResearchPlace>[1]
      render: (slots: PlaceSlots) => ReactNode
    }) {
      return render(useResearchPlace(bot, options))
    },
  })),
)
const ShelfPlace = lazy(() =>
  import("./shelf-place").then(({ useShelfPlace }) => ({
    default: function ShelfPlace({
      bot,
      options,
      render,
    }: {
      bot: Bot
      options: Parameters<typeof useShelfPlace>[1]
      render: (slots: PlaceSlots) => ReactNode
    }) {
      return render(useShelfPlace(bot, options))
    },
  })),
)
const CodeSessionBridge = lazy(() =>
  import("./code-session").then(({ useCodeSession }) => ({
    default: function CodeSessionBridge({
      bot,
      chat,
      options,
      render,
    }: {
      bot: Bot
      chat: ChatPlace
      options: CodeSessionOptions
      render: (session: CodeSessionPlace) => ReactNode
    }) {
      return render(useCodeSession(bot, chat, options))
    },
  })),
)

/**
 * Every page of a bot's hub, in the order a slide between them reads: places, All threads, Workshop,
 * search, Settings and the bot's profile.
 */
type Page = Place | typeof ALL_THREADS | WorkshopId | "search" | "settings" | "profile"
const PAGES: Page[] = [
  ...PLACES.map((p) => p.id),
  ALL_THREADS,
  ...WORKSHOP.map((w) => w.id),
  "search",
  "settings",
  "profile",
]
/** The profile's tabs past its first, each at an address of its own (`profile/upcoming`). */
const PROFILE_TABS: ProfileTab[] = ["upcoming", "browser"]
const isProfileTab = (sub: string | undefined): sub is ProfileTab =>
  PROFILE_TABS.some((t) => t === sub)
const isPlace = (page: Page): page is Place => PLACES.some((p) => p.id === page)
const isWorkshop = (page: Page): page is WorkshopId => WORKSHOP.some((w) => w.id === page)

const botPath = (id: string, page: Page = "chat") => `/bot/${encodeURIComponent(id)}/${page}`
const threadPath = (id: string, thread: string) =>
  `${botPath(id, "threads")}/${encodeURIComponent(thread)}`

/** What a new thread opens with, carried in the address's state: a quote, or a message to send. */
interface NewThread {
  quote?: string
  send?: string
  /** The project a coding session started from Code works in. */
  projectId?: string
  /** The coding session's mode picked in the + menu. */
  mode?: SessionMode
  /** The project's name for the new thread's header. */
  projectName?: string
  /** Files the first message carries, staged from the Threads box. */
  files?: File[]
  /** The threads and bots its words name with @. */
  mentions?: Mention[]
  /** The Threads box's mic: the new thread opens with the mic on. */
  with?: "talk"
}

/** `/`, and any address that isn't a bot's: the bot this device was in last. */
export function OpenLastBot() {
  const { bots, loaded } = useHubBots()
  const recent = useRecentBots()
  const bot = loaded ? openingBot(bots, recent) : undefined
  return bot ? <Navigate to={botPath(bot.id)} replace /> : <Mark />
}

export function BotHubScreen() {
  return (
    <Responsive className="h-dvh">
      <BotHub />
    </Responsive>
  )
}

function BotHub() {
  const { botId, "*": rest } = useParams()
  const { bots, loaded } = useHubBots()
  const recent = useRecentBots()
  const bot = bots.find((b) => b.id === botId)
  const found = Boolean(bot)

  // The header's face already shows a switch, so a switch says nothing. Only a move nobody asked
  // for, off a bot removed on another device, gets a note.
  const shownId = useRef<string>(undefined)
  const onShown = useEffectEvent((id: string) => {
    const was = shownId.current
    const name = bots.find((b) => b.id === id)?.name
    if (was && was !== id && name && !bots.some((b) => b.id === was)) {
      tell(`That bot was removed. You're with ${name}.`)
    }
    shownId.current = id
    visitBot(id)
  })
  // Ids, not the live-query bot: a host's answer rebuilds the object without changing the bot.
  useEffect(() => {
    if (botId && found) onShown(botId)
  }, [botId, found])

  if (!loaded) return <Mark />
  if (!bot) {
    // A bot that's gone, or an old link: the one opened before it.
    const next = openingBot(
      bots,
      recent.filter((id) => id !== botId),
    )
    return next ? <Navigate to={botPath(next.id)} replace /> : <Mark />
  }
  const route = rest ?? ""
  const [head, sub, more, extra] = route.split("/")
  const page = PAGES.find((p) => p === head)
  const runId = page === "routines" && sub === "run" && more && !extra ? more : undefined
  // The router hands this splat back already decoded, so a host's own URL arrives with its slashes
  // restored: everything past `settings/hosts/` is the key, not a segment to split on.
  const hostKey =
    page === "settings" && sub === "hosts" && more
      ? route.slice("settings/hosts/".length)
      : undefined
  // An address with no page, or one this build doesn't have: the bot's chat. Only Threads opens a
  // thread under it (`threads/<chat>`, or `threads/new` for one not started), Projects a project's
  // board (`projects/<id>`), Routines a routine's page (`routines/<id>`) or a run's screen
  // (`routines/run/<run>`), Meetings a meeting's page (`meetings/<id>`), Research a mission's (`research/<id>`), Canvas a canvas's (`canvas/<id>`), Shelf an item's (`shelf/<id>`), Settings a page of its own (`settings/notifications`, `settings/hosts/<host>`) and the profile
  // one of its tabs (`profile/upcoming`).
  const under =
    sub === undefined ||
    (page === "threads" ||
    ((page === "projects" ||
      page === "routines" ||
      page === "meetings" ||
      page === "research" ||
      page === "canvas" ||
      page === "shelf") &&
      Boolean(sub))
      ? true
      : (page === "settings" && isSettingsSection(sub)) ||
        (page === "profile" && (isProfileTab(sub) || subpageAt(sub) !== undefined)))
  if (
    !page ||
    (!runId && !hostKey && more !== undefined) ||
    (extra !== undefined && !hostKey) ||
    !under
  )
    return <Navigate to={botPath(bot.id)} replace />
  return (
    <BotHubFor
      bot={bot}
      bots={bots}
      recent={recent}
      page={page}
      thread={runId ? undefined : sub || undefined}
      runId={runId}
      hostKey={hostKey}
    />
  )
}

function BotHubFor({
  bot,
  bots,
  recent,
  page,
  thread,
  runId,
  hostKey,
}: {
  bot: Bot
  bots: Bot[]
  recent: string[]
  page: Page
  /** The thread open on Threads: a chat's id, or `new`; on Projects, the project open. */
  thread?: string
  /** The run open on Routines: its run id, from `/bot/:bot/routines/run/:run`. */
  runId?: string
  /** The host open on Settings › Hosts, from `/bot/:bot/settings/hosts/:host`. */
  hostKey?: string
}) {
  const navigate = useNavigate()
  const location = useLocation()
  // The Bubble's bot stays mirrored to the phone wherever the hub goes, and kept takes drain home.
  useBubbleMirror()
  useBubbleTakeaways()
  const device = useDevice()
  const [rosterOpen, setRosterOpen] = useState(false)
  /** Bumped to unmount Roster without its exit motion when a switch takes over from it. */
  const [rosterEpoch, setRosterEpoch] = useState(0)
  /** Where Roster opens: under the face that opened it, or beside the sidebar that did. */
  const [rosterAnchor, setRosterAnchor] = useState<"face" | "side">("face")
  const [query, setQuery] = useState("")
  const [held, setHeld] = useState(false)
  const [sliding, setSliding] = useState<string>()
  const slidBot = sliding ? bots.find((b) => b.id === sliding) : undefined
  const [drawer, setDrawer] = useState(false)
  /**
   * Changes the page with its M3 pattern unless the phone's menu covers the move. A transitioning
   * page is drawn over everything while it moves, so a menu sliding in or out at the same time
   * showed the page through it: with the menu over it, the page just changes underneath.
   */
  const turnPage = (
    change: () => void | Promise<void>,
    pattern: PagePattern,
    dir: 1 | -1 = 1,
    still = drawer,
  ) => (still ? change() : changePage(change, pattern, dir))
  /** New bot's sheet, with the name a search that found nothing offered. */
  const [newBot, setNewBot] = useState<{ name?: string }>()
  const [folded, setFolded] = useState(readFolded)
  const pointerDown = useRef(false)
  /** The history keys of the entries pushed above the Chat entry, oldest first. */
  const overChat = useRef<string[]>([])
  const navType = useNavigationType()
  /** Told once a step back has drawn the page under it. */
  const landed = useRef<() => void>(undefined)
  const goBack = useCallback(
    (steps = 1) =>
      new Promise<void>((resolve) => {
        landed.current = resolve
        void navigate(-steps)
        // A step back with nowhere to go never lands: the slide gives up waiting in a moment.
        setTimeout(resolve, 600)
      }),
    [navigate],
  )
  const opens = page === "threads" && thread ? (thread === "new" ? null : thread) : undefined
  /**
   * The board a thread was opened from, Projects, Code, Routines or Meetings, so its Back steps back there and names it.
   * Good only while the step that left the board is the last one taken: any page but a thread clears it.
   */
  const [fromBoard, setFromBoard] = useState<
    "Projects" | "Code" | "Routines" | "Meetings" | "Shelf" | null
  >(null)
  /** Shelf's "Research more": the question, put in Research's box for you to start. */
  const [researchFill, setResearchFill] = useState<{ words: string; at: number }>()
  const [boardSeenOn, setBoardSeenOn] = useState(page)
  if (boardSeenOn !== page) {
    setBoardSeenOn(page)
    if (page !== "threads" && fromBoard) setFromBoard(null)
  }
  const starting = (opens === null ? location.state : undefined) as NewThread | undefined
  const chat = useChatPlace(bot, {
    opens,
    onScreen: page === "chat" || (page === "threads" && Boolean(thread)),
    start: starting?.quote,
    startFiles: starting?.files,
    sendNow: starting?.send,
    sendMentions: starting?.mentions,
    sessionName: starting?.projectName,
    opensWith: starting?.with,
    starts: starting?.projectId
      ? {
          projectId: starting.projectId,
          ...(starting.mode ? { mode: starting.mode } : {}),
        }
      : undefined,
    onThread: (quote) => openThread("new", { quote: quoteText(quote) }),
    // A side thread Main started: a page over it, whose Back returns to Main rather than the list.
    onOpenThread: (id) => openSideThread(id),
    // The new thread has its chat now: the address names it, so back and a reload find it.
    onStarted: (id) => void navigate(threadPath(bot.id, id), { replace: true }),
  })
  const openThread = (id: string, state?: NewThread) => {
    setDrawer(false)
    if (id !== "new") void markRead(id)
    const to = threadPath(bot.id, id)
    // From Chat a thread is pushed over it, as any page is; from the list, it is a step in.
    turnPage(
      () => void navigate(to, { state, replace: page === "threads" && Boolean(thread) }),
      "forward",
      1,
    )
  }
  // A room opens in Rooms; anything else in place. Every list of threads opens a row this way.
  const openRow = (t: Thread) => (t.kind === "room" ? go("rooms") : openThread(t.id))
  /** A side thread's card in Main: pushed over it, and its Back comes back here. */
  const openSideThread = (id: string) => {
    setDrawer(false)
    void markRead(id)
    turnPage(
      () => void navigate(threadPath(bot.id, id), { state: { fromMain: true } }),
      "forward",
      1,
    )
  }
  // A routine still to run opens its own page, as its row in the sidebar says it will.
  const openLater = (r: LaterRow) => void navigate(`${botPath(bot.id, "routines")}/${encodeURIComponent(r.id)}`)
  const threads = useThreadsPlace(bot, bots, {
    // The list and its lines are read only where they show: the All threads page, the profile, Chat
    // (whose menu button wears the wait count), the desktop's sidebar, or the phone's open drawer.
    // The profile counts today's threads and lists the host's jobs, so it reads them too.
    onScreen:
      page === ALL_THREADS || page === "profile" || page === "chat" || device !== "phone" || drawer,
    shown: page === ALL_THREADS && opens === undefined,
    onBack: () => go("chat"),
    startCode: Boolean((location.state as { newCode?: boolean } | null)?.newCode),
    onOpen: openRow,
    onNew: (text, extra) =>
      openThread("new", { send: text, files: extra?.files, mentions: extra?.mentions }),
    onStartWith: (how, text) => openThread("new", { with: how, quote: text || undefined }),
    onStartCode: (text, projectId, extra) =>
      openThread("new", {
        send: text,
        projectId,
        projectName: extra?.projectName,
        mode: extra?.mode,
        files: extra?.files,
        mentions: extra?.mentions,
      }),
    onProjects: () => go("projects"),
    // A thread deleted from its own menu leaves its screen for the list.
    onRemoved: (ids) => {
      if (opens && ids.includes(opens)) leaveThread()
    },
  })
  const openChat = opens ? threadsRow(threads.rows, opens) : undefined
  /** Back from a thread: to the board or Code it was opened from, else to Threads. */
  const leaveThread = () => {
    if (!fromBoard) return go("threads")
    setFromBoard(null)
    changePage(goBack, "back", -1)
  }
  /** Whether the board open now was opened from the gallery, so going back is a step back. */
  const boardPushed = useRef(false)
  const boardOpener = (path: string) => (id?: string) => {
    if (id) {
      boardPushed.current = true
      changePage(() => void navigate(`${path}/${encodeURIComponent(id)}`), "forward", 1)
    } else if (boardPushed.current) {
      boardPushed.current = false
      changePage(goBack, "back", -1)
    } else changePage(() => void navigate(path, { replace: true }), "back", -1)
  }
  const projectsPath = botPath(bot.id, "projects")
  const routinesPath = botPath(bot.id, "routines")
  const meetingsPath = botPath(bot.id, "meetings")
  const researchPath = botPath(bot.id, "research")
  const canvasPath = botPath(bot.id, "canvas")
  const shelfPath = botPath(bot.id, "shelf")
  const profileTab: ProfileTab = page === "profile" && isProfileTab(thread) ? thread : "profile"
  const shelfUnread = useShelfUnread(bot.id)

  const closeRoster = () => {
    setRosterOpen(false)
    setQuery("")
  }

  const open = useCallback(
    (next: Bot) => {
      setRosterOpen(false)
      setQuery("")
      setDrawer(false)
      if (next.id === bot.id) return
      setRosterEpoch((n) => n + 1)
      // A switch lands on the new bot's chat in place of this bot's, so back still leaves the app.
      const to = botPath(next.id)
      if (overChat.current.length) {
        const steps = overChat.current.length
        overChat.current = []
        void goBack(steps).then(() => swapBot(() => void navigate(to, { replace: true })))
      } else swapBot(() => void navigate(to, { replace: true }))
    },
    [bot.id, goBack, navigate],
  )

  /** Goes to a top-level page, fading it through unless the phone's menu covers the move. */
  const go = (next: Page, tab?: ProfileTab, still = drawer) => {
    setDrawer(false)
    closeRoster()
    if (rosterOpen) setRosterEpoch((n) => n + 1)
    const to = tab && tab !== "profile" ? `${botPath(bot.id, next)}/${tab}` : botPath(bot.id, next)
    if (next === page) {
      // Another tab of the page on screen is a place on the same page, as its own tabs are.
      if (tab && tab !== thread && next === "profile") void navigate(to, { replace: true })
      // Threads again from an open thread: back to the list. A thread pushed over Chat gives its
      // place to the list, which then sits over Chat as any page does, so Chat is still a step back.
      if (next === "threads" && thread)
        turnPage(
          () => void navigate(botPath(bot.id, next), { replace: overChat.current.length > 0 }),
          "back",
          -1,
          still,
        )
      return
    }
    if (next === "chat" && overChat.current.length) {
      const steps = overChat.current.length
      overChat.current = []
      if (page === "profile" && !still) morphFace(() => goBack(steps))
      else turnPage(() => goBack(steps), "top", 1, still)
      return
    }
    const push = page === "chat"
    const change = () => void navigate(to, { replace: !push })
    // The bot's face grows into its profile and back: Material's container transform.
    if (!still && (next === "profile" || (page === "profile" && next === "chat"))) morphFace(change)
    else turnPage(change, "top", 1, still)
  }

  const openById = useEffectEvent((id: string) => {
    const next = bots.find((b) => b.id === id)
    if (next) open(next)
  })
  const openNewBot = (name?: string) => {
    closeRoster()
    setDrawer(false)
    setNewBot({ name })
  }
  const onNewFromSlide = useEffectEvent(() => openNewBot())

  // Whether a finger or button is down, so a hold can go on into a slide.
  useEffect(() => {
    const on = () => (pointerDown.current = true)
    const off = () => (pointerDown.current = false)
    window.addEventListener("pointerdown", on, true)
    window.addEventListener("pointerup", off, true)
    window.addEventListener("pointercancel", off, true)
    return () => {
      window.removeEventListener("pointerdown", on, true)
      window.removeEventListener("pointerup", off, true)
      window.removeEventListener("pointercancel", off, true)
    }
  }, [])

  // Held open: the bot under the finger lights, and letting go on it opens it. Let go elsewhere
  // and Roster stays open to look at.
  useEffect(() => {
    if (!held) return
    const under = (e: PointerEvent) => document.elementFromPoint(e.clientX, e.clientY)
    const botUnder = (e: PointerEvent) =>
      under(e)?.closest<HTMLElement>("[data-bot-id]")?.dataset.botId
    const move = (e: PointerEvent) => setSliding(botUnder(e))
    const end = () => {
      setHeld(false)
      setSliding(undefined)
    }
    const up = (e: PointerEvent) => {
      end()
      const id = botUnder(e)
      if (id) openById(id)
      else if (under(e)?.closest("[data-new-bot]")) onNewFromSlide()
    }
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
    window.addEventListener("pointercancel", end)
    return () => {
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
      window.removeEventListener("pointercancel", end)
    }
  }, [held])

  // Alt+1 to Alt+9 open the bots in their order, on a screen with a keyboard to hand.
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (device === "phone" || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1]
    const next = n ? bots[Number(n) - 1] : undefined
    if (!next) return
    e.preventDefault()
    open(next)
  })
  useEffect(() => {
    const key = (e: KeyboardEvent) => onKey(e)
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  }, [])

  const fold = (rail: boolean) => {
    if (device === "phone") return
    const next = { ...folded, [device]: rail }
    setFolded(next)
    writeLocal("rail", JSON.stringify(next))
  }

  // The entries above Chat, by the router's key for each: a push adds one, a replace renames the
  // top, a pop to an earlier one drops those after it, and Chat itself empties them.
  useEffect(() => {
    const above = overChat.current
    if (page === "chat") {
      above.length = 0
      return
    }
    if (navType === "PUSH") above.push(location.key)
    else if (navType === "REPLACE") {
      if (above.length) above[above.length - 1] = location.key
    } else {
      const at = above.lastIndexOf(location.key)
      above.length = at >= 0 ? at + 1 : 0
    }
  }, [location.key, navType, page])
  // Back, or the phone's back gesture, onto Chat: the page under it was Chat all along.
  useEffect(() => {
    if (
      page !== "threads" &&
      page !== "projects" &&
      page !== "routines" &&
      page !== "meetings" &&
      page !== "research" &&
      page !== "canvas" &&
      page !== "shelf"
    )
      boardPushed.current = false
  }, [page])
  // A step back has drawn the page under it once the address moved, whether or not the page did:
  // from a board's item back to its board the page stays, and a slide waiting on the page alone held
  // the screen until the browser gave up on it, seconds later.
  useEffect(() => {
    landed.current?.()
    landed.current = undefined
  }, [location.key])

  const others = needYou(bots, bot.id).length
  const place = isPlace(page) ? page : null
  const workshop: WorkshopProps = {
    current: isWorkshop(page) ? page : undefined,
    lines: { ...QUIET_WORKSHOP, routines: routinesLine(threads.jobs) },
    onOpen: go,
  }
  const section = page === "settings" && isSettingsSection(thread) ? thread : undefined
  /** One of Settings' own pages, pushed over the page it was opened from. */
  const openSettings = (id: SettingsSectionId) => {
    turnPage(
      () =>
        void navigate(`${botPath(bot.id, "settings")}/${id}`, { state: { settingsStep: true } }),
      "settings",
      1,
    )
  }
  /** One linked host's page, pushed under Settings › Hosts so header Back and system back agree. */
  const openHost = (url: string) => {
    turnPage(
      () =>
        void navigate(`${botPath(bot.id, "settings")}/hosts/${encodeURIComponent(url)}`, {
          state: { settingsStep: true },
        }),
      "settings",
      1,
    )
  }
  /** Back from a settings page: from a host to Hosts, from a section to the list, or to the hub. */
  const leaveSettings = () => {
    const stepped = Boolean((location.state as { settingsStep?: boolean } | null)?.settingsStep)
    if (hostKey) {
      if (stepped) changePage(() => void navigate(-1), "settings", -1)
      else
        changePage(
          () => void navigate(`${botPath(bot.id, "settings")}/hosts`, { replace: true }),
          "settings",
          -1,
        )
      return
    }
    if (section) {
      if (stepped) changePage(() => void navigate(-1), "settings", -1)
      else
        changePage(
          () => void navigate(botPath(bot.id, "settings"), { replace: true }),
          "settings",
          -1,
        )
      return
    }
    changePage(() => go("chat", undefined, true), "top", -1)
  }
  const placeLines: Record<Place, PlaceLine> = {
    ...NO_LINES,
    // Known once Shelf has been open: it reads the host only while it shows.
    ...(shelfUnread > 0 && { shelf: { line: `${shelfUnread} unread` } }),
  }

  /** The foot's New code session: All threads, with its box already on the Code session step. */
  const startCode = () => {
    setDrawer(false)
    closeRoster()
    turnPage(
      () => void navigate(botPath(bot.id, ALL_THREADS), { state: { newCode: true } }),
      "top",
      1,
    )
  }

  const faceTap = () => (rosterOpen ? closeRoster() : go("profile"))
  const openRosterAt = (anchor: "face" | "side") => {
    setRosterAnchor(anchor)
    setRosterOpen(true)
    if (pointerDown.current) setHeld(true)
  }
  const faceHold = () => openRosterAt("face")
  const cardHold = () => openRosterAt("side")

  /** A thread opened from one of Main's cards: Back returns to Main, not to the list. */
  const fromMain = Boolean((location.state as { fromMain?: boolean } | null)?.fromMain)

  const threadHead = (codeSession?: CodeSessionPlace) => {
    const session = codeSession?.on ? codeSession.header : null
    const finish = session?.finish
    return (
      <ThreadBar
        bot={bot}
        phone={device === "phone"}
        title={
          session?.title ??
          openChat?.title ??
          (opens === null ? (chat.session ? "New session" : "New thread") : "")
        }
        line={
          session
            ? session.line
            : [
                openChat?.project ?? chat.session?.name,
                openChat?.state === "waiting" ? openChat.reason : null,
              ]
                .filter(Boolean)
                .join(" · ")
        }
        lineTone={session ? "mono" : "info"}
        backTo={fromMain ? "Main chat" : (fromBoard ?? "All threads")}
        onBack={fromMain ? () => go("chat") : leaveThread}
        progress={codeSession?.on ? codeSession.progress : null}
        onMenu={
          openChat &&
          ((button) =>
            threads.openMenu(
              openChat.id,
              finish && [{ icon: CheckCheckIcon, title: "Finish session", onClick: finish }],
              button,
            ))
        }
      />
    )
  }

  const threadDock = (codeSession?: CodeSessionPlace) =>
    openChat?.state === "resolved" ? (
      <ResolvedCard onReopen={() => void reopenThread(openChat.id)} />
    ) : codeSession?.on ? (
      chat.dockWith({
        mode: codeSession.mode,
        slot: codeSession.slot,
        steps: false,
      })
    ) : codeSession?.aside ? (
      // The thread's steps sit in the work beside it, so the box drops its to-do pill.
      chat.dockWith({ steps: false })
    ) : (
      chat.dock
    )

  /** What the bot is doing now: the compact pill tucked under its coin, on both widths. */
  const livePill = chat.workingLine ? (
    <button
      type="button"
      onClick={chat.openActivity}
      aria-label={`Current action: ${chat.workingLine}. Open activity`}
      className="-mt-2.5 inline-flex h-7 max-w-[220px] items-center gap-1.5 rounded-full bg-popover/95 px-2.5 text-[11px] font-semibold whitespace-nowrap text-foreground shadow-sm ring-1 ring-border backdrop-blur-md hover:bg-accent"
    >
      <Spinner className="size-3 shrink-0 text-(--hub-fg)" aria-hidden />
      <span className="truncate">{chat.workingLine}</span>
      <ChevronRightIcon className="size-3 shrink-0 text-muted-foreground" aria-hidden />
    </button>
  ) : undefined

  const defaultHead =
    page === "chat" && device !== "phone" ? (
      <FaceBar>
        <div className="flex flex-col items-center">
          <FaceButton
            bot={chat.bot}
            others={others}
            open={rosterOpen}
            onTap={faceTap}
            onHold={faceHold}
          />
          {livePill}
        </div>
      </FaceBar>
    ) : undefined

  const slotKey = opens !== undefined ? `thread:${opens ?? "new"}` : page
  const [placeMeta, setPlaceMeta] = useState<PlaceMeta>()
  const activeMeta = placeMeta?.forKey === slotKey ? placeMeta : undefined
  const onMeta = useCallback((next: PlaceMeta) => {
    setPlaceMeta((was) =>
      was &&
      was.forKey === next.forKey &&
      was.wide === next.wide &&
      was.hasDock === next.hasDock &&
      was.hasAside === next.hasAside
        ? was
        : next,
    )
  }, [])
  const [dockHost, setDockHost] = useState<HTMLDivElement | null>(null)
  const [overHost, setOverHost] = useState<HTMLDivElement | null>(null)
  const [headHost, setHeadHost] = useState<HTMLDivElement | null>(null)
  const [asideHost, setAsideHost] = useState<HTMLDivElement | null>(null)
  const [sheetHost, setSheetHost] = useState<HTMLDivElement | null>(null)

  const renderPlace = (slots: PlaceSlots) => (
    <PlaceSlotsPortal
      forKey={slotKey}
      slots={slots}
      dockHost={dockHost}
      overHost={overHost}
      onMeta={onMeta}
    />
  )

  const dock =
    page === "chat" ? (
      chat.dock
    ) : opens !== undefined ? (
      <div ref={setDockHost} className="contents" />
    ) : page === "threads" ? (
      threads.dock
    ) : activeMeta?.hasDock ? (
      <div ref={setDockHost} className="contents" />
    ) : undefined

  const head = opens !== undefined ? <div ref={setHeadHost} className="contents" /> : defaultHead

  const aside =
    opens !== undefined && activeMeta?.hasAside ? (
      <div ref={setAsideHost} className="contents" />
    ) : undefined

  return (
    <Hub
      bot={chat.bot}
      head={head}
      others={others}
      place={place}
      lines={placeLines}
      onGo={go}
      onSearch={() => go("search")}
      waiting={threads.waiting}
      activity={page === "chat" ? livePill : undefined}
      threads={{
        rows: threads.rows,
        later: threads.later,
        current: opens ?? undefined,
        onOpen: openRow,
        onLater: openLater,
        onAll: () => go(ALL_THREADS),
        allCurrent: page === ALL_THREADS && opens === undefined,
      }}
      // A meeting's page has its own Back header and is a step off the hub, as a Workshop page is.
      bare={
        device === "phone" &&
        (isWorkshop(page) ||
          page === "settings" ||
          page === "profile" ||
          page === ALL_THREADS ||
          opens !== undefined ||
          ((page === "meetings" || page === "research" || page === "canvas" || page === "shelf") &&
            Boolean(thread)))
      }
      noRow={
        isWorkshop(page) ||
        page === "settings" ||
        page === "profile" ||
        page === ALL_THREADS ||
        ((page === "meetings" || page === "research" || page === "canvas" || page === "shelf") &&
          Boolean(thread))
      }
      wide={activeMeta?.wide}
      aside={page === "chat" ? chat.aside : aside}
      workshop={workshop}
      onNewThread={() => openThread("new")}
      onNewCode={startCode}
      onSettings={() => go("settings")}
      collapsed={device === "phone" ? undefined : (folded[device] ?? device === "tablet")}
      onExpand={() => fold(false)}
      dock={dock}
      rosterOpen={rosterOpen}
      rosterAnchor={rosterAnchor}
      onCard={cardHold}
      onFaceTap={faceTap}
      onFaceHold={faceHold}
      onMenu={() => setDrawer(true)}
      roster={
        <Presence key={rosterEpoch}>
          {rosterOpen && (
            <Roster
              bots={bots}
              current={bot}
              recent={recent.filter((id) => id !== bot.id)}
              query={query}
              onQueryChange={setQuery}
              onPick={open}
              onNew={openNewBot}
              onProfile={() => go("profile")}
              onClose={closeRoster}
              noManage
              noArrow={device !== "phone" && rosterAnchor === "side"}
              sliding={sliding}
            />
          )}
        </Presence>
      }
      over={
        <>
          {rosterOpen && held && (
            <RosterHint>
              {slidBot ? `Let go to open ${slidBot.name}` : "Slide onto a bot, or let go to look"}
            </RosterHint>
          )}
          <Presence>
            {drawer && device === "phone" && (
              <Drawer
                bot={bot}
                others={others}
                threads={
                  <SidebarThreads
                    rows={threads.rows}
                    later={threads.later}
                    current={opens ?? undefined}
                    onOpen={openRow}
                    onLater={openLater}
                    onAll={() => go(ALL_THREADS)}
                    allCurrent={page === ALL_THREADS && opens === undefined}
                  />
                }
                workshop={workshop}
                onNewThread={() => {
                  setDrawer(false)
                  openThread("new")
                }}
                onNewCode={() => {
                  setDrawer(false)
                  startCode()
                }}
                onSettings={() => go("settings")}
                onSearch={() => {
                  setDrawer(false)
                  go("search")
                }}
                onBot={() => {
                  setDrawer(false)
                  setRosterAnchor("face")
                  setRosterOpen(true)
                }}
                onClose={() => setDrawer(false)}
              />
            )}
          </Presence>
          <Presence>{page === "chat" && chat.sheetWith({})}</Presence>
          <div ref={setSheetHost} className="contents" />
          {page === ALL_THREADS && threads.over}
          <div ref={setOverHost} className="contents" />
          <Presence>
            {newBot && (
              <Suspense fallback={<InlineFallback />}>
                <NewBotSheet
                  bots={bots}
                  name={newBot.name}
                  onClose={() => setNewBot(undefined)}
                  onJoined={(joined) => {
                    setNewBot(undefined)
                    open(joined)
                  }}
                />
              </Suspense>
            )}
          </Presence>
        </>
      }
    >
      <TopOnNewPage page={opens !== undefined ? `${page}:open` : location.pathname} />
      {opens !== undefined ? (
        <>
          <Suspense
            fallback={
              <ThreadChromePortal
                forKey={slotKey}
                head={threadHead()}
                dock={threadDock()}
                chatSheet={chat.sheetWith({})}
                headHost={headHost}
                dockHost={dockHost}
                asideHost={asideHost}
                overHost={overHost}
                sheetHost={sheetHost}
                onMeta={onMeta}
                pending
              />
            }
          >
            <CodeSessionBridge
              bot={bot}
              chat={chat}
              options={{ chatId: opens ?? undefined, onScreen: true, onBack: leaveThread }}
              render={(codeSession) => (
                <ThreadChromePortal
                  forKey={slotKey}
                  head={threadHead(codeSession)}
                  dock={threadDock(codeSession)}
                  aside={codeSession.aside}
                  over={codeSession.over}
                  chatSheet={chat.sheetWith({ mode: codeSession.mode })}
                  headHost={headHost}
                  dockHost={dockHost}
                  asideHost={asideHost}
                  overHost={overHost}
                  sheetHost={sheetHost}
                  onMeta={onMeta}
                />
              )}
            />
          </Suspense>
          {chat.log}
        </>
      ) : page === "chat" ? (
        chat.log
      ) : page === "threads" ? (
        threads.body
      ) : (
        <Suspense key={page} fallback={<PlaceFallback />}>
          {page === "settings" ? (
            <SettingsPage
              section={section}
              hostUrl={hostKey}
              onOpen={openSettings}
              onOpenHost={openHost}
              onBack={leaveSettings}
            />
          ) : page === "profile" ? (
            <ProfilePlace
              bot={bot}
              bots={bots}
              options={{
                onScreen: true,
                tab: profileTab,
                counts: todayCounts(threads.rows, threads.later),
                jobs: threads.jobs,
                // A tab is a place on the same page, so the address follows it without a step back to undo.
                onTab: (next) =>
                  void navigate(
                    next === "profile"
                      ? botPath(bot.id, "profile")
                      : `${botPath(bot.id, "profile")}/${next}`,
                    { replace: true },
                  ),
                // A settings page is a page under the profile, and its Back names the page it steps to: the
                // profile or Advanced settings. The entry keeps whether the app pushed it, so a deep link steps
                // to the parent in place of leaving the app, and the browser's own back leaves no stale step.
                settings: subpageAt(thread),
                onSettings: (next) => {
                  const current = subpageAt(thread)
                  if (next) {
                    changePage(
                      () =>
                        void navigate(`${botPath(bot.id, "profile")}/${subpageSegment(next)}`, {
                          state: { profileStep: true },
                        }),
                      "forward",
                      1,
                    )
                    return
                  }
                  const parent = current ? subpageBack(current) : undefined
                  const to = parent
                    ? `${botPath(bot.id, "profile")}/${subpageSegment(parent)}`
                    : botPath(bot.id, "profile")
                  const stepped = Boolean(
                    (location.state as { profileStep?: boolean } | null)?.profileStep,
                  )
                  if (stepped) changePage(() => void navigate(-1), "back", -1)
                  else changePage(() => void navigate(to, { replace: true }), "back", -1)
                },
                onBack: () => go("chat"),
                onThreads: () => go("threads"),
                onRoutine: (id) => {
                  boardPushed.current = true
                  changePage(
                    () => void navigate(`${routinesPath}/${encodeURIComponent(id)}`),
                    "forward",
                    1,
                  )
                },
                onLeave: (next) =>
                  new Promise<void>((resolve) => {
                    open(next)
                    // The next bot's page is drawn before this one goes, so the hub never shows a bot that's gone.
                    setTimeout(resolve, 400)
                  }),
              }}
              render={renderPlace}
            />
          ) : page === "projects" ? (
            <ProjectsPlace
              bot={bot}
              bots={bots}
              options={{
                onScreen: true,
                open: thread,
                onOpen: boardOpener(projectsPath),
                onThread: (id) => {
                  setFromBoard("Projects")
                  openThread(id)
                },
                onMenu: () => setDrawer(true),
                onSearch: () => go("search"),
              }}
              render={renderPlace}
            />
          ) : page === "code" ? (
            <CodePlace
              bot={bot}
              options={{
                onScreen: true,
                onThread: (id) => {
                  setFromBoard("Code")
                  openThread(id)
                },
                onStart: (projectId, words, extra) => {
                  setFromBoard("Code")
                  openThread("new", { send: words || undefined, projectId, ...extra })
                },
                onProjects: () => go("projects"),
                onMenu: () => setDrawer(true),
                onSearch: () => go("search"),
              }}
              render={renderPlace}
            />
          ) : page === "routines" ? (
            <RoutinesPlace
              bot={bot}
              options={{
                onScreen: true,
                open: thread,
                openRun: runId,
                onOpen: boardOpener(routinesPath),
                onThread: (id) => {
                  setFromBoard("Routines")
                  openThread(id)
                },
                onAsk: (words) => {
                  setFromBoard("Routines")
                  openThread("new", { quote: words })
                },
                onMenu: () => setDrawer(true),
                onSearch: () => go("search"),
              }}
              render={renderPlace}
            />
          ) : page === "meetings" ? (
            <MeetingsPlace
              bot={bot}
              options={{
                onScreen: true,
                open: thread,
                onOpen: boardOpener(meetingsPath),
                onStart: (projectId, words) => {
                  setFromBoard("Meetings")
                  openThread("new", { quote: words, projectId })
                },
              }}
              render={renderPlace}
            />
          ) : page === "research" ? (
            <ResearchPlace
              bot={bot}
              options={{
                onScreen: true,
                open: thread,
                onOpen: boardOpener(researchPath),
                onProfile: () => go("profile"),
                fill: researchFill,
              }}
              render={renderPlace}
            />
          ) : page === "canvas" ? (
            <CanvasPlace
              bot={bot}
              options={{
                onScreen: true,
                open: thread,
                onOpen: boardOpener(canvasPath),
                onOther: (other, id) =>
                  void navigate(`${botPath(other, "canvas")}/${encodeURIComponent(id)}`),
                bots,
              }}
              render={renderPlace}
            />
          ) : page === "shelf" ? (
            <ShelfPlace
              bot={bot}
              options={{
                onScreen: true,
                open: thread,
                onOpen: boardOpener(shelfPath),
                onChat: (words) => {
                  setFromBoard("Shelf")
                  openThread("new", { quote: words })
                },
                onThread: (id, other) => {
                  setFromBoard("Shelf")
                  if (other) void navigate(threadPath(other, id))
                  else openThread(id)
                },
                onResearch: (words) => {
                  setResearchFill({ words, at: Date.now() })
                  go("research")
                },
              }}
              render={renderPlace}
            />
          ) : (
            <UnbuiltPage page={page} onMenu={() => setDrawer(true)} onSearch={() => go("search")} />
          )}
        </Suspense>
      )}
    </Hub>
  )
}

/** Which layouts this device keeps on the rail. A tablet starts there, a desktop opens. */
function readFolded(): Partial<Record<Device, boolean>> {
  let value: unknown
  try {
    value = JSON.parse(readLocal("rail") ?? "{}")
  } catch {
    return {}
  }
  if (!value || typeof value !== "object") return {}
  const kept: Partial<Record<Device, boolean>> = {}
  for (const device of ["tablet", "desktop"] as const) {
    const rail = (value as Record<string, unknown>)[device]
    if (typeof rail === "boolean") kept[device] = rail
  }
  return kept
}

/**
 * The phone's menu: the sidebar. The bot card (tap it for Roster), then this bot's threads as Pinned
 * and Today with the All threads row under them, and the foot's Workshop, New chat and Settings. No
 * search field: the floating header's own magnifier is one tap away behind it. It slides in from the
 * left over a dimmed screen, and out again.
 */
function Drawer({
  bot,
  others,
  threads,
  workshop,
  onNewThread,
  onNewCode,
  onSettings,
  onSearch,
  onBot,
  onClose,
}: {
  bot: Bot
  others: number
  /** Pinned and Today with this bot's threads, and the All threads row under them. */
  threads: ReactNode
  workshop: WorkshopProps
  onNewThread: () => void
  onNewCode: () => void
  onSettings: () => void
  onSearch: () => void
  onBot: () => void
  onClose: () => void
}) {
  return (
    <PhoneMenuDrawer onClose={onClose}>
      <div className="flex min-h-0 flex-1 [scrollbar-gutter:stable] flex-col gap-3 overflow-y-auto p-3">
        <BotCard bot={bot} others={others} onClick={onBot} />
        {threads}
      </div>
      <SidebarFoot
        workshop={workshop}
        onNewThread={onNewThread}
        onNewCode={onNewCode}
        onSettings={onSettings}
        onSearch={onSearch}
      />
    </PhoneMenuDrawer>
  )
}

function threadsRow(rows: Thread[], id: string) {
  return rows.find((row) => row.id === id)
}

/**
 * Every page shares the one scrolling middle, so a page opens at its top rather than where the last
 * one was left: Profile opened from a chat scrolled to its end opened partway down. A chat's log
 * then takes itself to its end. Moving between threads keeps the log's own place.
 */
function TopOnNewPage({ page }: { page: string }) {
  const mark = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const scroller = mark.current?.closest("main")
    if (scroller) scroller.scrollTop = 0
  }, [page])
  return <span ref={mark} hidden />
}

/** Routines' tile in Workshop: how many fail, read off the jobs the Threads list already asks for. */
function routinesLine(jobs: unknown[] | undefined): WorkshopLine {
  if (!jobs) return { line: "" }
  const failing = routinesOf({ jobs }).filter((r) => isFailing(r) && !isPaused(r)).length
  return failing ? { line: `${failing} failing`, tone: "danger" } : { line: "" }
}

/** Centered spinner while a lazy-loaded hub place chunk arrives on first visit. */
function PlaceFallback() {
  return (
    <div data-lazy-fallback className="flex min-h-full items-center justify-center py-12">
      <Spinner aria-label="Loading" className="size-5 text-muted-foreground" />
    </div>
  )
}

/** Quiet marker while an inline overlay or thread bridge chunk arrives over an already-drawn page. */
function InlineFallback() {
  return <span data-lazy-fallback hidden />
}

/** Renders a lazy place's body inline while portaling its dock and overlays into the shared Hub. */
function PlaceSlotsPortal({
  forKey,
  slots,
  dockHost,
  overHost,
  onMeta,
}: {
  forKey: string
  slots: PlaceSlots
  dockHost: HTMLDivElement | null
  overHost: HTMLDivElement | null
  onMeta: (next: PlaceMeta) => void
}) {
  const hasDock = Boolean(slots.dock)
  useLayoutEffect(() => {
    onMeta({ forKey, wide: slots.wide, hasDock, hasAside: false })
  }, [forKey, slots.wide, hasDock, onMeta])
  return (
    <>
      {slots.body}
      {slots.dock && dockHost ? createPortal(slots.dock, dockHost) : null}
      {slots.over && overHost ? createPortal(slots.over, overHost) : null}
    </>
  )
}

/** Portals an open thread's bar, dock, work aside, and sheets into the shared Hub. */
function ThreadChromePortal({
  forKey,
  head,
  dock,
  aside,
  over,
  chatSheet,
  headHost,
  dockHost,
  asideHost,
  overHost,
  sheetHost,
  onMeta,
  pending,
}: {
  forKey: string
  head: ReactNode
  dock: ReactNode
  aside?: ReactNode
  over?: ReactNode
  chatSheet?: ReactNode
  headHost: HTMLDivElement | null
  dockHost: HTMLDivElement | null
  asideHost: HTMLDivElement | null
  overHost: HTMLDivElement | null
  sheetHost: HTMLDivElement | null
  onMeta: (next: PlaceMeta) => void
  pending?: boolean
}) {
  const hasAside = Boolean(aside)
  useLayoutEffect(() => {
    onMeta({ forKey, wide: undefined, hasDock: true, hasAside })
  }, [forKey, hasAside, onMeta])
  return (
    <>
      {pending ? <InlineFallback /> : null}
      {headHost ? createPortal(head, headHost) : null}
      {dockHost ? createPortal(dock, dockHost) : null}
      {aside && asideHost ? createPortal(aside, asideHost) : null}
      {over && overHost ? createPortal(over, overHost) : null}
      {sheetHost ? createPortal(<Presence>{chatSheet}</Presence>, sheetHost) : null}
    </>
  )
}
