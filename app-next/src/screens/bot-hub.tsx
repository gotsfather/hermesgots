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
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"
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
import { Responsive, useDevice } from "@/components/responsive"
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
import { changePage, swapBot, swapTabs, type PagePattern } from "@/lib/motion"
import { PROFILE_TAB_ORDER } from "@/lib/profile-tabs"
import { tell } from "@/lib/tell"
import { Spinner } from "@/components/ui/spinner"
import { isSettingsSection, type SettingsSectionId } from "@/lib/settings-sections"
import { markRead, reopenThread } from "@/lib/thread-marks"
import { useChatPlace } from "./chat-place"
import { NewBotSheet } from "./new-bot-sheet"
import { useProfilePlace } from "./profile-place"
import { useProjectsPlace } from "./projects-place"
import { useCodePlace } from "./code-place"
import { useRoutinesPlace } from "./routines-place"
import { useMeetingsPlace } from "./meetings-place"
import { useCanvasPlace } from "./canvas-place"
import { useResearchPlace } from "./research-place"
import { useShelfPlace } from "./shelf-place"
import { useCodeSession } from "./code-session"
import { subpageAt, subpageBack, subpageSegment } from "@/lib/profile-subpages"
import { SettingsPage } from "./settings-place"
import { useThreadsPlace } from "./threads-place"
import { rosterOrder } from "@/components/roster-groups"
import { UnbuiltPage } from "./unbuilt-page"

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
  const [head, sub, more] = (rest ?? "").split("/")
  const page = PAGES.find((p) => p === head)
  const runId = page === "routines" && sub === "run" && more ? more : undefined
  // An address with no page, or one this build doesn't have: the bot's chat. Only Threads opens a
  // thread under it (`threads/<chat>`, or `threads/new` for one not started), Projects a project's
  // board (`projects/<id>`), Routines a routine's page (`routines/<id>`) or a run's screen
  // (`routines/run/<run>`), Meetings a meeting's page (`meetings/<id>`), Research a mission's (`research/<id>`), Canvas a canvas's (`canvas/<id>`), Shelf an item's (`shelf/<id>`), Settings a page of its own (`settings/notifications`) and the profile
  // one of its tabs (`profile/upcoming`). Code also has the blank start at `code/new`.
  const under =
    sub === undefined ||
    (page === "threads" || (page === "code" && sub === "new") ||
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
  if (!page || (!runId && more !== undefined) || !under)
    return <Navigate to={botPath(bot.id)} replace />
  return (
    <BotHubFor
      bot={bot}
      bots={bots}
      recent={recent}
      page={page}
      thread={runId ? undefined : sub || undefined}
      runId={runId}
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
}: {
  bot: Bot
  bots: Bot[]
  recent: string[]
  page: Page
  /** The thread open on Threads: a chat's id, or `new`; on Projects, the project open. */
  thread?: string
  /** The run open on Routines: its run id, from `/bot/:bot/routines/run/:run`. */
  runId?: string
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
  const pointerDown = useRef(false)
  /** The history keys of the entries pushed above the Chat entry, oldest first. */
  const overChat = useRef<string[]>([])
  const navType = useNavigationType()
  /** Told once a step back has drawn the page under it. */
  const landed = useRef<() => void>(undefined)
  const goBack = (steps = 1) =>
    new Promise<void>((resolve) => {
      landed.current = resolve
      void navigate(-steps)
      // A step back with nowhere to go never lands: the slide gives up waiting in a moment.
      setTimeout(resolve, 600)
    })
  const newCode = page === "code" && thread === "new"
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
    onOpen: openRow,
    onNew: (text, extra) =>
      openThread("new", { send: text, files: extra?.files, mentions: extra?.mentions }),
    onStartWith: (how, text) => openThread("new", { with: how, quote: text || undefined }),
    onStartCode: (text, projectId, extra) =>
      openThread("new", {
        ...extra,
        send: extra?.with ? undefined : text,
        quote: extra?.with ? text : undefined,
        projectId,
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
  const codeSession = useCodeSession(bot, chat, {
    chatId: opens ?? undefined,
    onScreen: opens !== undefined,
    onBack: leaveThread,
  })
  /** Whether the board open now was opened from the gallery, so going back is a step back. */
  const boardPushed = useRef(false)
  const boardOpener = (path: string) => (id?: string) => {
    if (id) {
      boardPushed.current = true
      turnPage(() => void navigate(`${path}/${encodeURIComponent(id)}`), "forward", 1)
    } else if (boardPushed.current) {
      boardPushed.current = false
      changePage(goBack, "back", -1)
    } else changePage(() => void navigate(path, { replace: true }), "back", -1)
  }
  const projectsPath = botPath(bot.id, "projects")
  const projectsPage = useProjectsPlace(bot, bots, {
    onScreen: page === "projects",
    open: page === "projects" ? thread : undefined,
    onOpen: boardOpener(projectsPath),
    onThread: (id) => {
      setFromBoard("Projects")
      openThread(id)
    },
    onMenu: () => setDrawer(true),
    onSearch: () => go("search"),
  })
  const codePage = useCodePlace(bot, {
    onScreen: page === "code",
    newSession: newCode,
    onThread: (id) => {
      setFromBoard("Code")
      openThread(id)
    },
    onStart: (projectId, words, extra) => {
      setFromBoard("Code")
      openThread("new", {
        ...extra,
        send: extra?.with ? undefined : words,
        quote: extra?.with ? words : undefined,
        projectId,
      })
    },
    onProjects: () => go("projects"),
    onMenu: () => setDrawer(true),
    onSearch: () => go("search"),
  })
  const routinesPath = botPath(bot.id, "routines")
  const routinesPage = useRoutinesPlace(bot, {
    onScreen: page === "routines",
    open: page === "routines" ? thread : undefined,
    openRun: page === "routines" ? runId : undefined,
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
  })
  const meetingsPath = botPath(bot.id, "meetings")
  const meetingsPage = useMeetingsPlace(bot, {
    onScreen: page === "meetings",
    open: page === "meetings" ? thread : undefined,
    onOpen: boardOpener(meetingsPath),
    onStart: (projectId, words) => {
      setFromBoard("Meetings")
      openThread("new", { quote: words, projectId })
    },
  })
  const researchPath = botPath(bot.id, "research")
  const researchPage = useResearchPlace(bot, {
    onScreen: page === "research",
    open: page === "research" ? thread : undefined,
    onOpen: boardOpener(researchPath),
    onProfile: () => go("profile"),
    fill: researchFill,
  })
  const canvasPath = botPath(bot.id, "canvas")
  const canvasPage = useCanvasPlace(bot, {
    onScreen: page === "canvas",
    open: page === "canvas" ? thread : undefined,
    onOpen: boardOpener(canvasPath),
    onOther: (other, id) => void navigate(`${botPath(other, "canvas")}/${encodeURIComponent(id)}`),
    bots,
  })
  const shelfPath = botPath(bot.id, "shelf")
  const shelfPage = useShelfPlace(bot, {
    onScreen: page === "shelf",
    open: page === "shelf" ? thread : undefined,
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
  })
  const profileTab: ProfileTab = page === "profile" && isProfileTab(thread) ? thread : "profile"
  const profilePage = useProfilePlace(bot, bots, {
    onScreen: page === "profile",
    tab: profileTab,
    counts: todayCounts(threads.rows, threads.later),
    jobs: threads.jobs,
    // A tab is a place on the same page, so the address follows it without a step back to undo.
    onTab: (next) =>
      void navigate(
        next === "profile" ? botPath(bot.id, "profile") : `${botPath(bot.id, "profile")}/${next}`,
        { replace: true },
      ),
    // A settings page is a page under the profile, and its Back names the page it steps to: the
    // profile or Advanced settings. The entry keeps whether the app pushed it, so a deep link steps
    // to the parent in place of leaving the app, and the browser's own back leaves no stale step.
    settings: page === "profile" ? subpageAt(thread) : undefined,
    onSettings: (next) => {
      const current = page === "profile" ? subpageAt(thread) : undefined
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
      const stepped = Boolean((location.state as { profileStep?: boolean } | null)?.profileStep)
      if (stepped) changePage(() => void navigate(-1), "back", -1)
      else changePage(() => void navigate(to, { replace: true }), "back", -1)
    },
    onBack: () => go("chat"),
    onThreads: () => go("threads"),
    onRoutine: (id) => {
      boardPushed.current = true
      changePage(() => void navigate(`${routinesPath}/${encodeURIComponent(id)}`), "forward", 1)
    },
    onLeave: (next) =>
      new Promise<void>((resolve) => {
        open(next)
        // The next bot's page is drawn before this one goes, so the hub never shows a bot that's gone.
        setTimeout(resolve, 400)
      }),
  })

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
    [bot.id, bots, navigate],
  )

  /** Goes to a top-level page, fading it through unless the phone's menu covers the move. */
  const go = (next: Page, tab?: ProfileTab, still = drawer) => {
    setDrawer(false)
    closeRoster()
    if (rosterOpen) setRosterEpoch((n) => n + 1)
    const to = tab && tab !== "profile" ? `${botPath(bot.id, next)}/${tab}` : botPath(bot.id, next)
    if (next === page) {
      // Another tab of the page on screen is a place on the same page, as its own tabs are.
      if (tab && tab !== thread && next === "profile") {
        const dir = PROFILE_TAB_ORDER.indexOf(tab) > PROFILE_TAB_ORDER.indexOf(profileTab) ? 1 : -1
        swapTabs(() => void navigate(to, { replace: true }), dir, profilePage.tabBody.current)
      }
      // Threads again from an open thread: back to the list. A thread pushed over Chat gives its
      // place to the list, which then sits over Chat as any page does, so Chat is still a step back.
      if (next === "threads" && thread)
        turnPage(
          () => void navigate(botPath(bot.id, next), { replace: overChat.current.length > 0 }),
          "back",
          -1,
          still,
        )
      // Code again from the blank New code session: back to the Code board.
      if (next === "code" && thread === "new")
        turnPage(() => void navigate(botPath(bot.id, next), { replace: true }), "back", -1, still)
      return
    }
    if (next === "chat" && overChat.current.length) {
      const steps = overChat.current.length
      overChat.current = []
      if (page === "profile" && !still) turnPage(() => goBack(steps), "back", -1, still)
      else turnPage(() => goBack(steps), "top", 1, still)
      return
    }
    const push = page === "chat"
    const change = () => void navigate(to, { replace: !push })
    if (next === "profile") turnPage(change, "forward", 1, still)
    else if (page === "profile" && next === "chat") turnPage(change, "back", -1, still)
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
    const next = n ? rosterOrder(bots, bot.id, recent)[Number(n) - 1] : undefined
    if (!next) return
    e.preventDefault()
    open(next)
  })
  useEffect(() => {
    const key = (e: KeyboardEvent) => onKey(e)
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  }, [])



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
  /** Back from a settings page: to its list, or from the list to the hub. */
  const leaveSettings = () => {
    if (section) {
      const stepped = Boolean((location.state as { settingsStep?: boolean } | null)?.settingsStep)
      if (stepped) changePage(() => void navigate(-1), "settings", -1)
      else changePage(() => void navigate(botPath(bot.id, "settings"), { replace: true }), "settings", -1)
      return
    }
    changePage(() => go("chat", undefined, true), "top", -1)
  }
  const placeLines: Record<Place, PlaceLine> = {
    ...NO_LINES,
    // Known once Shelf has been open: it reads the host only while it shows.
    ...(shelfPage.unread > 0 && { shelf: { line: `${shelfPage.unread} unread` } }),
  }

  /** A blank coding start, with the shared composer fixed to code and its project chip visible. */
  const startCode = () => {
    setDrawer(false)
    closeRoster()
    turnPage(
      () => void navigate(`${botPath(bot.id, "code")}/new`),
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
  const session = codeSession.on ? codeSession.header : null
  const finish = session?.finish
  // An open thread's bar, a chat thread's and a coding session's alike; on a wider screen the main
  // chat floats the bot's face over its top, as a phone's header does.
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

  /** A thread opened from one of Main's cards: Back returns to Main, not to the list. */
  const fromMain = Boolean((location.state as { fromMain?: boolean } | null)?.fromMain)

  const head =
    opens !== undefined ? (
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
        progress={codeSession.on ? codeSession.progress : null}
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
    ) : newCode ? (
      <ThreadBar
        bot={bot}
        phone={device === "phone"}
        title="New code session"
        line={codePage.project?.name ?? ""}
        backTo="Main chat"
        onBack={() => go("chat")}
      />
    ) : page === "chat" && device !== "phone" ? (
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
      wide={
        page === "projects"
          ? projectsPage.wide
          : page === "code"
            ? codePage.wide
            : page === "routines"
              ? routinesPage.wide
              : page === "meetings"
                ? meetingsPage.wide
                : page === "research"
                  ? researchPage.wide
                  : page === "canvas"
                    ? canvasPage.wide
                    : page === "shelf"
                      ? shelfPage.wide
                      : undefined
      }
      aside={page === "chat" ? chat.aside : opens !== undefined ? codeSession.aside : undefined}
      workshop={workshop}
      onNewThread={() => openThread("new")}
      onNewCode={startCode}
      onSettings={() => go("settings")}
      dock={
        page === "chat" || opens !== undefined ? (
          openChat?.state === "resolved" ? (
            <ResolvedCard onReopen={() => void reopenThread(openChat.id)} />
          ) : codeSession.on ? (
            chat.dockWith({
              mode: codeSession.mode,
              slot: codeSession.slot,
              steps: false,
            })
          ) : codeSession.aside ? (
            // The thread's steps sit in the work beside it, so the box drops its to-do pill.
            chat.dockWith({ steps: false })
          ) : (
            chat.dock
          )
        ) : page === "threads" ? (
          threads.dock
        ) : page === "projects" ? (
          projectsPage.dock
        ) : page === "code" ? (
          codePage.dock
        ) : page === "routines" ? (
          routinesPage.dock
        ) : page === "meetings" ? (
          meetingsPage.dock
        ) : page === "research" ? (
          researchPage.dock
        ) : page === "canvas" ? (
          canvasPage.dock
        ) : page === "shelf" ? (
          shelfPage.dock
        ) : undefined
      }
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
                onBot={() => {
                  setDrawer(false)
                  setRosterAnchor("face")
                  setRosterOpen(true)
                }}
                onClose={() => setDrawer(false)}
              />
            )}
          </Presence>
          <Presence>
            {(page === "chat" || opens !== undefined) && chat.sheetWith({ mode: codeSession.mode })}
          </Presence>
          {page === ALL_THREADS && threads.over}
          {page === "profile" && profilePage.over}
          {page === "code" && codePage.over}
          {page === "projects" && projectsPage.over}
          {page === "routines" && routinesPage.over}
          {page === "meetings" && meetingsPage.over}
          {page === "research" && researchPage.over}
          {page === "canvas" && canvasPage.over}
          {page === "shelf" && shelfPage.over}
          {opens !== undefined && codeSession.over}
          <Presence>
            {newBot && (
              <NewBotSheet
                bots={bots}
                name={newBot.name}
                onClose={() => setNewBot(undefined)}
                onJoined={(joined) => {
                  setNewBot(undefined)
                  open(joined)
                }}
              />
            )}
          </Presence>
        </>
      }
    >
      <TopOnNewPage page={opens !== undefined ? `${page}:open` : location.pathname} />
      {page === "chat" ? (
        chat.log
      ) : opens !== undefined ? (
        chat.log
      ) : page === "threads" ? (
        threads.body
      ) : page === "settings" ? (
        <SettingsPage section={section} onOpen={openSettings} onBack={leaveSettings} />
      ) : page === "profile" ? (
        profilePage.body
      ) : page === "projects" ? (
        projectsPage.body
      ) : page === "code" ? (
        codePage.body
      ) : page === "routines" ? (
        routinesPage.body
      ) : page === "meetings" ? (
        meetingsPage.body
      ) : page === "research" ? (
        researchPage.body
      ) : page === "canvas" ? (
        canvasPage.body
      ) : page === "shelf" ? (
        shelfPage.body
      ) : (
        <UnbuiltPage page={page} onMenu={() => setDrawer(true)} onSearch={() => go("search")} />
      )}
    </Hub>
  )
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
  onBot: () => void
  onClose: () => void
}) {
  return (
    <PhoneMenuDrawer onClose={onClose}>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 [scrollbar-gutter:stable]">
        <BotCard bot={bot} others={others} onClick={onBot} />
        {threads}
      </div>
      <SidebarFoot
        workshop={workshop}
        onNewThread={onNewThread}
        onNewCode={onNewCode}
        onSettings={onSettings}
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
