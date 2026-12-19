/**
 * Interactive UX exploration prototype:
 * - Drops the standalone Threads tab and promotes Shelf into the 5 bottom places
 *   (Chat, Canvas, Research, Meetings, Shelf).
 * - Makes Main Chat the center: `/thread <prompt>` spawns a side thread and drops a launch card
 *   in Main; simple replies stay calm by default, and tapping a finished message reveals its
 *   activity pill, which opens the full step rail in a sheet (phone) or side panel (wide).
 * - Streamlines the sidebar/drawer:
 *   - Phone drawer drops the duplicate search bar (the floating header already has Search).
 *   - Sidebar shows Pinned + Today (with Done capped at 5 behind Show more / Show less), plus an
 *     `All threads` row that opens a dedicated All threads page (with no duplicate New button).
 *   - Future routines in the sidebar open the routine itself; past routine runs open that run.
 *   - Replaces the account row at the bottom with a `+ New chat` pill (pops upward for New thread
 *     or New code session) alongside Settings (and Collapse on desktop).
 * - Contrasts Simple Chat (abstracted tool calls) against Code Sessions (full inline WorkRow,
 *   diffs, terminal cards, mode badge, and Work panel).
 */
import {
  ArchiveIcon,
  ArrowLeftIcon,
  AudioLinesIcon,
  CalendarClockIcon,
  CheckCircle2Icon,
  ChevronRightIcon,
  CodeXmlIcon,
  FolderIcon,
  FrameIcon,
  HistoryIcon,
  LayersIcon,
  LibraryBigIcon,
  MenuIcon,
  MessageCircleIcon,
  MessageSquarePlusIcon,
  PanelLeftCloseIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  SparklesIcon,
  TelescopeIcon,
  UsersIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react"
import { useEffect, useRef, useState } from "react"

import type { Step } from "@/chat-next/rows"
import { MODE_WORDS, type SessionMode } from "@/lib/session-work"
import { cn } from "@/lib/utils"
import { BOTS, type Bot } from "./bots"
import { BotText, DayLine, MyBubble } from "./chat-parts"
import { CODE_PROJECTS } from "./code-data"
import { WorkAside, WorkList } from "./code-parts"
import { CoinFace } from "./coin-face"
import { Composer } from "./composer"
import { FaceButton } from "./face-button"
import { FloatButton } from "./float-button"
import { HubScope } from "./hub-scope"
import { Toast } from "./hub"
import { TONE_CLASS, type LineTone } from "./menu-data"
import { PageSheet } from "./page-frame"
import { PhoneMenuDrawer } from "./phone-drawer"
import { Presence } from "./presence"
import { useDevice } from "./responsive"
import { BotCard, SearchAnywhere, SidebarFrame } from "./sidebar"
import { CountBadge } from "./status-marks"
import { Spinner } from "./ui/spinner"
import { Orb } from "./ui/thinking-orbs"
import { WorkRow } from "./work-row"
import { WorkshopPanel } from "./workshop"

export type ExplorationPlace = "chat" | "canvas" | "research" | "meetings" | "shelf"

export type ExplorationStart =
  | "main"
  | "working"
  | "sidebar-new"
  | "all-threads"
  | "inspector"
  | "code-session"

const DONE_LIMIT = 5

const FIVE_PLACES: { id: ExplorationPlace; name: string; icon: LucideIcon; line?: string }[] = [
  { id: "chat", name: "Chat", icon: MessageCircleIcon },
  { id: "canvas", name: "Canvas", icon: FrameIcon, line: "3" },
  { id: "research", name: "Research", icon: TelescopeIcon, line: "Reading" },
  { id: "meetings", name: "Meetings", icon: AudioLinesIcon, line: "Record" },
  { id: "shelf", name: "Shelf", icon: LibraryBigIcon, line: "6 unread" },
]

interface ProtoSideRow {
  id: string
  title: string
  line: string
  icon: LucideIcon
  kind: "chat" | "code" | "room" | "routine-future" | "routine-past"
  tone?: LineTone
  working?: boolean
  done?: boolean
  /** For routines: schedule or run details shown when opened. */
  routineMeta?: {
    schedule: string
    when: string
    prompt: string
    output?: string
  }
}

interface ProtoSideGroup {
  name: string
  pinned?: boolean
  done?: boolean
  rows: ProtoSideRow[]
}

const PINNED_ROWS: ProtoSideRow[] = [
  {
    id: "car-insurance",
    title: "Car insurance renewal",
    line: "2 questions to answer",
    icon: MessageCircleIcon,
    kind: "chat",
    tone: "info",
  },
  {
    id: "shelf-bottom",
    title: "Promote Shelf to bottom 5",
    line: "Gots app · PR checks passed",
    icon: CodeXmlIcon,
    kind: "code",
  },
]

const BASE_TODAY_GROUPS: ProtoSideGroup[] = [
  {
    name: "Needs you",
    rows: [
      {
        id: "sync-retry",
        title: "Fix offline sync queue",
        line: "Approve pnpm test",
        icon: CodeXmlIcon,
        kind: "code",
        tone: "info",
      },
    ],
  },
  {
    name: "Working",
    rows: [
      {
        id: "heat-pump",
        title: "Heat pump quotes",
        line: "2 sub-agents at work",
        icon: LayersIcon,
        kind: "chat",
        working: true,
      },
    ],
  },
  {
    name: "Idle",
    rows: [
      {
        id: "lisbon-trip",
        title: "Lisbon weekend itinerary",
        line: "Drafted 3 neighbourhoods near Alfama",
        icon: MessageCircleIcon,
        kind: "chat",
      },
      {
        id: "design-room",
        title: "Design review",
        line: "Hermes & Scout · 4 messages",
        icon: UsersIcon,
        kind: "room",
      },
    ],
  },
  {
    name: "Later",
    rows: [
      {
        id: "routine-lisbon-fares",
        title: "Watch Lisbon fares",
        line: "Runs at 19:00",
        icon: CalendarClockIcon,
        kind: "routine-future",
        routineMeta: {
          schedule: "Daily at 19:00",
          when: "Next run today at 19:00",
          prompt: "Check direct flights AMS → LIS for the last weekend of January under €180.",
        },
      },
      {
        id: "routine-bins",
        title: "Bin night reminder",
        line: "Runs at 20:30",
        icon: CalendarClockIcon,
        kind: "routine-future",
        routineMeta: {
          schedule: "Tuesdays at 20:30",
          when: "Next run today at 20:30",
          prompt: "Remind me which bin goes out tomorrow morning based on the municipality calendar.",
        },
      },
    ],
  },
  {
    name: "Done",
    done: true,
    rows: [
      {
        id: "run-morning-brief",
        title: "Morning brief",
        line: "Ran at 07:00",
        icon: CalendarClockIcon,
        kind: "routine-past",
        done: true,
        routineMeta: {
          schedule: "Weekdays at 07:00",
          when: "Ran today at 07:00 · 11s",
          prompt: "Summarise today’s calendar, overnight backup status, and urgent emails.",
          output:
            "2 meetings today (10:30 Design sync, 15:00 Dentist). Photo backup finished at 03:12 (+4.1 GB, no errors). No urgent emails.",
        },
      },
      {
        id: "done-auth-race",
        title: "Fix token refresh race",
        line: "Gots app · Resolved",
        icon: CodeXmlIcon,
        kind: "code",
        done: true,
      },
      {
        id: "done-dentist",
        title: "Dentist confirmation",
        line: "Archived",
        icon: MessageCircleIcon,
        kind: "chat",
        done: true,
      },
      {
        id: "done-readme",
        title: "Update plugin README",
        line: "Gots app · Resolved",
        icon: CodeXmlIcon,
        kind: "code",
        done: true,
      },
      {
        id: "done-grocery",
        title: "Weekend grocery list",
        line: "Archived",
        icon: MessageCircleIcon,
        kind: "chat",
        done: true,
      },
      {
        id: "done-invoice",
        title: "Check December invoice",
        line: "Archived",
        icon: MessageCircleIcon,
        kind: "chat",
        done: true,
      },
      {
        id: "done-storybook-ci",
        title: "Fix Storybook build cache",
        line: "Gots app · Resolved",
        icon: CodeXmlIcon,
        kind: "code",
        done: true,
      },
    ],
  },
]

interface ActivityData {
  summary: string
  title: string
  sub: string
  added?: number
  removed?: number
  steps: Step[]
}

type ProtoItem =
  | { k: "day"; id: string; label: string }
  | { k: "me"; id: string; text: string }
  | {
      k: "bot"
      id: string
      text: string
      activity?: ActivityData
    }
  | {
      k: "thread-card"
      id: string
      threadId: string
      title: string
      sub: string
      status: "working" | "done"
    }

type ThreadFilter = "all" | "unread" | "code" | "rooms" | "archived"

interface ArchiveEntry {
  id: string
  title: string
  line: string
  kind: "chat" | "code" | "room"
  group: "Pinned" | "Today" | "Yesterday" | "This week" | "Earlier"
  unread?: boolean
  archived?: boolean
  project?: string
  when: string
}

const ARCHIVE_ENTRIES: ArchiveEntry[] = [
  {
    id: "car-insurance",
    title: "Car insurance renewal",
    line: "2 questions to answer",
    kind: "chat",
    group: "Pinned",
    unread: true,
    when: "09:14",
  },
  {
    id: "shelf-bottom",
    title: "Promote Shelf to bottom 5",
    line: "Gots app · PR checks passed",
    kind: "code",
    group: "Pinned",
    project: "Gots app",
    when: "10:42",
  },
  {
    id: "lisbon-trip",
    title: "Lisbon weekend itinerary",
    line: "Drafted 3 neighbourhoods near Alfama",
    kind: "chat",
    group: "Today",
    unread: true,
    when: "11:05",
  },
  {
    id: "design-room",
    title: "Design review",
    line: "Hermes & Scout · 4 messages",
    kind: "room",
    group: "Today",
    when: "08:30",
  },
  {
    id: "auth-refresh",
    title: "Fix token refresh race",
    line: "Gots app · Resolved",
    kind: "code",
    group: "Yesterday",
    project: "Gots app",
    when: "Yesterday",
  },
  {
    id: "heat-pump",
    title: "Heat pump quotes",
    line: "3 installers compared in a table",
    kind: "chat",
    group: "Yesterday",
    when: "Yesterday",
  },
  {
    id: "tax-receipts",
    title: "Q4 travel receipts",
    line: "Grouped 14 PDFs by trip",
    kind: "chat",
    group: "This week",
    when: "Mon",
  },
  {
    id: "visa-photos",
    title: "Visa photos",
    line: "Cropped to 35×45 mm",
    kind: "chat",
    group: "Earlier",
    archived: true,
    when: "Nov 28",
  },
]

const SAMPLE_STEPS_CALENDAR: Step[] = [
  {
    kind: "thought",
    t: "Check Thursday’s calendar and the last email from the dentist so I can suggest two open slots.",
  },
  {
    kind: "read",
    t: "Checked calendar and inbox",
    items: ["Google Calendar · Thu 19 Dec", "Gmail · Dr. Vermeer confirmation"],
  },
  {
    kind: "web",
    t: "Checked tram times to Oud-West",
    input: "GVB line 17 Centraal to Overtoom",
  },
]

const SAMPLE_STEPS_BACKUP: Step[] = [
  {
    kind: "thought",
    t: "Look at last night’s restic log to see which folder grew and why the upload took longer.",
  },
  {
    kind: "read",
    t: "Read backup.log",
    input: "/var/log/restic/backup.log",
  },
  {
    kind: "command",
    t: "Ran a command",
    input: "restic snapshots --last 2 --compact",
    dir: "~/Pictures",
    output: [
      "ID        Time                 Host    Paths",
      "---------------------------------------------------",
      "8f12c9a0  2026-12-18 03:04:11  mac-m4  ~/Pictures",
      "c4b8e211  2026-12-19 03:12:44  mac-m4  ~/Pictures (+4.1 GB)",
    ],
    exit: 0,
  },
]

const CODE_STEPS: Step[] = [
  {
    kind: "thought",
    t: "Move Shelf into ROW_PLACES, drop Threads from the bottom bar, and move the wait badge to the phone menu button.",
  },
  {
    kind: "read",
    t: "Read places.ts and floating-header.tsx",
    items: ["app-next/src/components/places.ts", "app-next/src/components/floating-header.tsx"],
  },
  {
    kind: "edit",
    t: "Edited places.ts",
    input: "app-next/src/components/places.ts",
    added: 3,
    removed: 2,
    diff: [
      { k: "ctx", n: 26, t: "export const ROW_PLACES: readonly Place[] = [" },
      { k: "del", n: 27, t: '  "chat", "threads", "canvas", "research", "meetings",' },
      { k: "add", n: 27, t: '  "chat", "canvas", "research", "meetings", "shelf",' },
      { k: "ctx", n: 28, t: "]" },
    ],
  },
  {
    kind: "command",
    t: "Ran a command",
    input: "pnpm test && pnpm typecheck",
    dir: "app-next",
    output: [
      "✔ places row renders 5 places including Shelf (14ms)",
      "✔ menu button carries waiting badge on phone (8ms)",
      "All 42 tests passed.",
    ],
    exit: 0,
  },
]

const INITIAL_MAIN: ProtoItem[] = [
  { k: "day", id: "d1", label: "Today" },
  { k: "me", id: "m1", text: "Why did last night’s photo backup take so long?" },
  {
    k: "bot",
    id: "b1",
    text: "The photo folder grew by 4.1 GB yesterday—mostly raw clips from your walk—so restic uploaded more than usual. It finished cleanly at 3:12 with no errors.",
    activity: {
      summary: "Checked 2 sources · 9s",
      title: "Worked for 9s",
      sub: "3 steps",
      steps: SAMPLE_STEPS_BACKUP,
    },
  },
  { k: "me", id: "m2", text: "Can I move my dentist appointment to Thursday afternoon?" },
  {
    k: "bot",
    id: "b2",
    text: "You’re free Thursday between **14:00 and 16:30**, and tram 17 gets you there in 18 minutes. Want me to draft a quick email to Dr. Vermeer’s clinic?",
    activity: {
      summary: "Checked calendar & transit · 12s",
      title: "Worked for 12s",
      sub: "3 steps",
      steps: SAMPLE_STEPS_CALENDAR,
    },
  },
]

const INITIAL_CODE_ITEMS: ProtoItem[] = [
  { k: "day", id: "cd1", label: "Today" },
  {
    k: "me",
    id: "cm1",
    text: "Move Shelf into the 5 bottom places and move the waiting badge onto the phone menu button.",
  },
  {
    k: "bot",
    id: "cb1",
    text: "Done. `ROW_PLACES` now holds `chat`, `canvas`, `research`, `meetings`, and `shelf`. The phone menu button carries the waiting count badge, and all 42 tests pass.",
    activity: {
      summary: "Worked for 34s · 4 steps",
      title: "Worked for 34s",
      sub: "4 steps",
      added: 3,
      removed: 2,
      steps: CODE_STEPS,
    },
  },
]

type ActiveSurface =
  | { kind: "main" }
  | { kind: "all-threads" }
  | { kind: "thread"; id: string; title: string }
  | { kind: "code"; id: string; title: string; project: string; branch: string; mode: SessionMode }
  | {
      kind: "routine"
      id: string
      title: string
      schedule: string
      when: string
      prompt: string
    }
  | {
      kind: "routine-run"
      id: string
      title: string
      schedule: string
      when: string
      prompt: string
      output: string
    }

const hermes: Bot = BOTS[0]

const FILTERS: { id: ThreadFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "code", label: "Code" },
  { id: "rooms", label: "Rooms" },
  { id: "archived", label: "Archived" },
]

export function ChatFirstPrototype({ start = "main" }: { start?: ExplorationStart }) {
  const device = useDevice()
  const phone = device === "phone"
  const desktop = device === "desktop"

  const [place, setPlace] = useState<ExplorationPlace>("chat")
  const [drawerOpen, setDrawerOpen] = useState(start === "sidebar-new")
  const [newMenuOpen, setNewMenuOpen] = useState(start === "sidebar-new")
  const [newCodeModal, setNewCodeModal] = useState(false)
  const [pickedProject, setPickedProject] = useState(CODE_PROJECTS[0] ?? "Gots app")
  const [pickedMode, setPickedMode] = useState<SessionMode>("auto")
  const [codePrompt, setCodePrompt] = useState("")
  const [doneExpanded, setDoneExpanded] = useState(false)

  const [allFilter, setAllFilter] = useState<ThreadFilter>("all")
  const [allQuery, setAllQuery] = useState("")

  const [active, setActive] = useState<ActiveSurface>(() => {
    if (start === "code-session") {
      return {
        kind: "code",
        id: "storybook",
        title: "Promote Shelf to bottom 5",
        project: "Gots app",
        branch: "feat/shelf-bottom-row",
        mode: "accept_edits",
      }
    }
    if (start === "all-threads") return { kind: "all-threads" }
    return { kind: "main" }
  })

  const [mainItems, setMainItems] = useState<ProtoItem[]>(INITIAL_MAIN)
  const [sideLogs, setSideLogs] = useState<Record<string, ProtoItem[]>>({})
  const [codeItems, setCodeItems] = useState<ProtoItem[]>(INITIAL_CODE_ITEMS)
  const [extraThreads, setExtraThreads] = useState<ProtoSideRow[]>([])
  const [extraArchive, setExtraArchive] = useState<ArchiveEntry[]>([])

  const [expandedMsgId, setExpandedMsgId] = useState<string | null>(
    start === "inspector" ? "b2" : null,
  )
  const [inspector, setInspector] = useState<ActivityData | null>(
    start === "inspector"
      ? {
          summary: "Checked calendar & transit · 12s",
          title: "Worked for 12s",
          sub: "3 steps",
          steps: SAMPLE_STEPS_CALENDAR,
        }
      : null,
  )
  const [workSheetOpen, setWorkSheetOpen] = useState(false)

  const [draft, setDraft] = useState("")
  const [plusOpen, setPlusOpen] = useState(false)
  const [workingLine, setWorkingLine] = useState<string | null>(
    start === "working" ? "Checking calendar…" : null,
  )
  const [toast, setToast] = useState("")
  const seq = useRef(1)
  const timers = useRef<number[]>([])

  const nextId = (prefix: string) => `${prefix}-${seq.current++}`

  useEffect(() => {
    const list = timers.current
    return () => {
      for (const id of list) window.clearTimeout(id)
    }
  }, [])

  const schedule = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms)
    timers.current.push(id)
  }

  const showToast = (msg: string) => {
    setToast(msg)
    schedule(() => setToast(""), 2400)
  }

  const todayGroupsWithExtra: ProtoSideGroup[] = BASE_TODAY_GROUPS.map((g) =>
    g.name === "Working" && extraThreads.length ? { ...g, rows: [...extraThreads, ...g.rows] } : g,
  )

  const currentItems =
    active.kind === "main"
      ? mainItems
      : active.kind === "code"
        ? codeItems
        : active.kind === "thread"
          ? (sideLogs[active.id] ?? [
              { k: "day", id: "sd1", label: "Today" },
              {
                k: "bot",
                id: "sb0",
                text: `Focused side thread for **${active.title}**. Everything stays quiet here—tap any reply to inspect its steps.`,
              },
            ])
          : []

  const openSidebarRow = (row: ProtoSideRow) => {
    setPlace("chat")
    setInspector(null)
    setExpandedMsgId(null)
    setDrawerOpen(false)
    setNewMenuOpen(false)

    if (row.kind === "routine-future" && row.routineMeta) {
      setActive({
        kind: "routine",
        id: row.id,
        title: row.title,
        schedule: row.routineMeta.schedule,
        when: row.routineMeta.when,
        prompt: row.routineMeta.prompt,
      })
      return
    }
    if (row.kind === "routine-past" && row.routineMeta) {
      setActive({
        kind: "routine-run",
        id: row.id,
        title: row.title,
        schedule: row.routineMeta.schedule,
        when: row.routineMeta.when,
        prompt: row.routineMeta.prompt,
        output: row.routineMeta.output ?? "Completed with no errors.",
      })
      return
    }
    if (row.kind === "code") {
      setActive({
        kind: "code",
        id: row.id,
        title: row.title,
        project: "Gots app",
        branch: `feat/${row.id}`,
        mode: "accept_edits",
      })
      return
    }
    setActive({ kind: "thread", id: row.id, title: row.title })
  }

  const openArchiveEntry = (entry: ArchiveEntry) => {
    setPlace("chat")
    setInspector(null)
    setExpandedMsgId(null)
    setDrawerOpen(false)
    if (entry.kind === "code") {
      setActive({
        kind: "code",
        id: entry.id,
        title: entry.title,
        project: entry.project ?? "Gots app",
        branch: `feat/${entry.id}`,
        mode: "accept_edits",
      })
    } else {
      setActive({ kind: "thread", id: entry.id, title: entry.title })
    }
  }

  const startNewThread = (prompt?: string) => {
    const id = nextId("t")
    const title = prompt ? prompt.slice(0, 40) : "New thread"
    const row: ProtoSideRow = {
      id,
      title,
      line: prompt ? "Working…" : "Just started",
      icon: LayersIcon,
      kind: "chat",
      working: Boolean(prompt),
    }
    setExtraThreads((prev) => [row, ...prev])
    setExtraArchive((prev) => [
      {
        id,
        title,
        line: row.line,
        kind: "chat",
        group: "Today",
        when: "Just now",
      },
      ...prev,
    ])
    setSideLogs((prev) => ({
      ...prev,
      [id]: prompt
        ? [
            { k: "day", id: `${id}-d`, label: "Today" },
            { k: "me", id: `${id}-m`, text: prompt },
            {
              k: "bot",
              id: `${id}-b`,
              text: `On it. I’ve pulled together a first draft for “${prompt}”. Tap this message if you want to inspect the steps I ran.`,
              activity: {
                summary: "Searched 2 sources · 8s",
                title: "Worked for 8s",
                sub: "2 steps",
                steps: SAMPLE_STEPS_CALENDAR.slice(0, 2),
              },
            },
          ]
        : [{ k: "day", id: `${id}-d`, label: "Today" }],
    }))
    setNewMenuOpen(false)
    setDrawerOpen(false)
    setPlace("chat")
    if (!prompt) {
      setActive({ kind: "thread", id, title })
      showToast("Started a new thread")
    }
    return { id, title }
  }

  const startNewCodeSession = () => {
    const prompt = codePrompt.trim() || "Audit bottom navigation tokens"
    const id = nextId("code")
    const title = prompt.slice(0, 42)
    const row: ProtoSideRow = {
      id,
      title,
      line: `${pickedProject} · ${MODE_WORDS[pickedMode]}`,
      icon: CodeXmlIcon,
      kind: "code",
      working: true,
    }
    setExtraThreads((prev) => [row, ...prev])
    setExtraArchive((prev) => [
      {
        id,
        title,
        line: row.line,
        kind: "code",
        group: "Today",
        project: pickedProject,
        when: "Just now",
      },
      ...prev,
    ])
    setCodeItems([
      { k: "day", id: `${id}-d`, label: "Today" },
      { k: "me", id: `${id}-m`, text: prompt },
      ...INITIAL_CODE_ITEMS.slice(2),
    ])
    setNewCodeModal(false)
    setNewMenuOpen(false)
    setDrawerOpen(false)
    setCodePrompt("")
    setPlace("chat")
    setActive({
      kind: "code",
      id,
      title,
      project: pickedProject,
      branch: `feat/${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 20)}`,
      mode: pickedMode,
    })
    showToast(`Started code session in ${pickedProject}`)
  }

  const handleSend = () => {
    const text = draft.trim()
    if (!text) return
    setDraft("")

    // `/thread <prompt>` from Main Chat spawns a side thread and leaves a compact launch card in Main
    if (active.kind === "main" && text.toLowerCase().startsWith("/thread")) {
      const prompt = text.replace(/^\/thread\s*/i, "").trim() || "New side topic"
      const { id, title } = startNewThread(prompt)
      const userId = nextId("u")
      const cardId = nextId("tc")
      setMainItems((prev) => [
        ...prev,
        { k: "me", id: userId, text },
        {
          k: "thread-card",
          id: cardId,
          threadId: id,
          title,
          sub: "Running in a side thread · Tap to open",
          status: "working",
        },
      ])
      schedule(() => {
        setMainItems((prev) =>
          prev.map((item) =>
            item.k === "thread-card" && item.threadId === id
              ? { ...item, sub: "Ready in side thread · Tap to open", status: "done" }
              : item,
          ),
        )
      }, 1400)
      return
    }

    const msgId = nextId("u")
    if (active.kind === "main") {
      const replyId = nextId("r")
      setMainItems((prev) => [...prev, { k: "me", id: msgId, text }])
      setWorkingLine("Checking your notes…")
      schedule(() => setWorkingLine("Reading 2 sources…"), 700)
      schedule(() => {
        setWorkingLine(null)
        setMainItems((prev) => [
          ...prev,
          {
            k: "bot",
            id: replyId,
            text: "Got it—I checked your notes and put together a clean answer. Tap this message whenever you want to inspect what I ran under the hood.",
            activity: {
              summary: "Checked 2 sources · 6s",
              title: "Worked for 6s",
              sub: "3 steps",
              steps: SAMPLE_STEPS_CALENDAR,
            },
          },
        ])
      }, 1500)
      return
    }

    if (active.kind === "code") {
      const replyId = nextId("cr")
      setCodeItems((prev) => [
        ...prev,
        { k: "me", id: msgId, text },
        {
          k: "bot",
          id: replyId,
          text: "Updated the component and verified the suite—diffs and test output are inline above.",
          activity: {
            summary: "Worked for 19s · 4 steps",
            title: "Worked for 19s",
            sub: "4 steps",
            added: 8,
            removed: 3,
            steps: CODE_STEPS,
          },
        },
      ])
      return
    }

    if (active.kind !== "thread") return
    const threadId = active.id
    const replyId = nextId("sr")
    setSideLogs((prev) => ({
      ...prev,
      [threadId]: [
        ...(prev[threadId] ?? []),
        { k: "me", id: msgId, text },
        {
          k: "bot",
          id: replyId,
          text: "Done. Everything in this side thread stays separated from Main Chat.",
          activity: {
            summary: "2 steps · 4s",
            title: "Worked for 4s",
            sub: "2 steps",
            steps: SAMPLE_STEPS_BACKUP.slice(0, 2),
          },
        },
      ],
    }))
  }

  const branchFromMessage = (msgText: string) => {
    const title = msgText.slice(0, 38)
    const { id } = startNewThread(title)
    setExpandedMsgId(null)
    setActive({ kind: "thread", id, title })
    showToast("Branched into a side thread")
  }

  const panelSteps = [
    { t: "Move Shelf into ROW_PLACES", kind: "done" as const },
    { t: "Add waiting badge to phone menu button", kind: "done" as const },
    { t: "Update Storybook stories and run checks", kind: "doing" as const },
  ]
  const panelChanges = [
    { path: "app-next/src/components/places.ts", add: 3, rem: 2 },
    { path: "app-next/src/components/floating-header.tsx", add: 6, rem: 1 },
  ]

  const renderSidebarRow = (row: ProtoSideRow) => {
    const Icon = row.icon
    const isCurrent =
      (active.kind === "thread" ||
        active.kind === "code" ||
        active.kind === "routine" ||
        active.kind === "routine-run") &&
      active.id === row.id
    return (
      <button
        key={row.id}
        type="button"
        onClick={() => openSidebarRow(row)}
        className={cn(
          "flex min-h-12 w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left hover:bg-accent",
          isCurrent && "bg-accent",
          row.done && "opacity-75",
        )}
      >
        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          {row.working ? (
            <Spinner className="size-3.5 text-(--hub-fg)" />
          ) : (
            <Icon className="size-4" aria-hidden />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{row.title}</span>
          <span
            className={cn(
              "block truncate text-xs",
              row.tone ? TONE_CLASS[row.tone] : "text-muted-foreground",
            )}
          >
            {row.line}
          </span>
        </span>
      </button>
    )
  }

  const renderInteractiveGroups = (groups: ProtoSideGroup[]) => (
    <div className="flex flex-col gap-3">
      {groups.map((group) => {
        const hasMore = Boolean(group.done && group.rows.length > DONE_LIMIT)
        const visibleRows =
          hasMore && !doneExpanded ? group.rows.slice(0, DONE_LIMIT) : group.rows
        return (
          <div key={group.name} className="flex flex-col gap-0.5">
            <h3
              className={cn(
                "flex items-center gap-1.5 px-2.5 text-xs font-semibold",
                group.name === "Needs you" ? "text-info" : "text-muted-foreground",
              )}
            >
              {group.pinned && <PinIcon className="size-3 shrink-0" aria-hidden />}
              <span>{group.name}</span>
            </h3>
            {visibleRows.map(renderSidebarRow)}
            {hasMore && (
              <button
                type="button"
                onClick={() => setDoneExpanded((v) => !v)}
                className="flex h-9 w-full items-center rounded-xl px-2.5 text-left text-xs font-medium whitespace-nowrap text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                {doneExpanded ? "Show less" : "Show more"}
              </button>
            )}
          </div>
        )
      })}
    </div>
  )

  /** Sidebar body: Pinned + Today (Done with Show more / Show less), no search on phone, All threads row. */
  const renderSidebarBody = (inDrawer: boolean) => (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
      <BotCard bot={hermes} others={1} />
      {!inDrawer && <SearchAnywhere bot={hermes} />}
      {!inDrawer && (
        <nav aria-label="Places" className="flex flex-col gap-1">
          {FIVE_PLACES.map(({ id, name, icon: Icon, line }) => {
            const on = id === place && active.kind === "main"
            return (
              <button
                key={id}
                type="button"
                aria-current={on ? "page" : undefined}
                onClick={() => {
                  setPlace(id)
                  if (id === "chat") setActive({ kind: "main" })
                }}
                className={cn(
                  "flex h-11 items-center gap-3 rounded-xl px-3 text-left text-sm whitespace-nowrap",
                  on
                    ? "bg-(--hub-soft) font-semibold text-(--hub-fg)"
                    : "font-medium hover:bg-accent",
                )}
              >
                <Icon className="size-[18px] shrink-0" aria-hidden />
                <span className="flex-1 truncate">{name}</span>
                {line && (
                  <span className="text-xs font-medium whitespace-nowrap text-muted-foreground">
                    {line}
                  </span>
                )}
              </button>
            )
          })}
        </nav>
      )}
      {renderInteractiveGroups([{ name: "Pinned", pinned: true, rows: PINNED_ROWS }])}
      <div className="flex items-center justify-between px-2.5 pt-1">
        <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Today
        </span>
      </div>
      {renderInteractiveGroups(todayGroupsWithExtra)}
      <button
        type="button"
        aria-current={active.kind === "all-threads" ? "page" : undefined}
        onClick={() => {
          setPlace("chat")
          setActive({ kind: "all-threads" })
          setInspector(null)
          setDrawerOpen(false)
          setNewMenuOpen(false)
        }}
        className={cn(
          "mt-1 flex h-11 w-full items-center gap-2.5 rounded-xl px-2.5 text-left text-sm font-medium whitespace-nowrap",
          active.kind === "all-threads"
            ? "bg-(--hub-soft) font-semibold text-(--hub-fg)"
            : "text-muted-foreground hover:bg-accent hover:text-foreground",
        )}
      >
        <HistoryIcon className="size-4 shrink-0" aria-hidden />
        <span className="flex-1 truncate">All threads</span>
        <ChevronRightIcon className="size-4 shrink-0 opacity-60" aria-hidden />
      </button>
    </div>
  )

  /** Sidebar foot: pinned Workshop tiles, then `+ New chat` pill alongside Settings (no account row). */
  const renderSidebarFooter = (inDrawer: boolean) => (
    <div className="relative flex shrink-0 flex-col gap-2.5 border-t border-border p-3">
      <WorkshopPanel />
      {newMenuOpen && (
        <div
          role="menu"
          aria-label="Start new"
          className="absolute right-3 bottom-16 left-3 z-30 rounded-2xl bg-popover p-1.5 shadow-xl ring-1 ring-border"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => startNewThread()}
            className="flex h-12 w-full items-center gap-3 rounded-xl px-3 text-left hover:bg-accent"
          >
            <MessageSquarePlusIcon className="size-4 shrink-0 text-(--hub-fg)" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">New thread</span>
              <span className="block truncate text-xs text-muted-foreground">Calm side chat</span>
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setNewMenuOpen(false)
              setNewCodeModal(true)
            }}
            className="flex h-12 w-full items-center gap-3 rounded-xl px-3 text-left hover:bg-accent"
          >
            <CodeXmlIcon className="size-4 shrink-0 text-info" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">New code session</span>
              <span className="block truncate text-xs text-muted-foreground">
                Project, branch &amp; diffs
              </span>
            </span>
          </button>
        </div>
      )}
      <div className="flex items-center gap-2 pt-0.5">
        <button
          type="button"
          aria-expanded={newMenuOpen}
          aria-label="New thread or code session"
          onClick={() => setNewMenuOpen((o) => !o)}
          className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-(--hub-soft) px-4 text-sm font-semibold whitespace-nowrap text-(--hub-fg) hover:opacity-90"
        >
          <PlusIcon className="size-4 shrink-0" aria-hidden />
          New chat
        </button>
        <button
          type="button"
          aria-label="Settings"
          onClick={() => showToast("Opens Settings")}
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <SettingsIcon className="size-[18px]" aria-hidden />
        </button>
        {!inDrawer && (
          <button
            type="button"
            aria-label="Collapse sidebar"
            onClick={() => showToast("Collapses to rail")}
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <PanelLeftCloseIcon className="size-[18px]" aria-hidden />
          </button>
        )}
      </div>
    </div>
  )

  const renderBottomFiveRow = () => {
    const at = FIVE_PLACES.findIndex((p) => p.id === place)
    return (
      <nav
        aria-label="Places"
        className="relative grid h-14 px-2"
        style={{ gridTemplateColumns: `repeat(${FIVE_PLACES.length}, minmax(0, 1fr))` }}
      >
        {at >= 0 && (
          <span
            aria-hidden
            className="absolute inset-y-1.5 left-2 rounded-full bg-(--hub-soft) transition-transform duration-200 motion-reduce:transition-none"
            style={{
              width: `calc((100% - 16px) / ${FIVE_PLACES.length})`,
              transform: `translateX(${at * 100}%)`,
            }}
          />
        )}
        {FIVE_PLACES.map(({ id, name, icon: Icon }) => {
          const on = id === place
          return (
            <button
              key={id}
              type="button"
              aria-current={on ? "page" : undefined}
              onClick={() => {
                setPlace(id)
                if (id === "chat") setActive({ kind: "main" })
              }}
              className={cn(
                "relative flex min-w-11 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] whitespace-nowrap",
                on ? "font-semibold text-(--hub-fg)" : "font-medium text-muted-foreground",
              )}
            >
              <Icon className="size-5 shrink-0" aria-hidden />
              {name}
            </button>
          )
        })}
      </nav>
    )
  }

  const renderTabletRail = () => (
    <aside className="flex w-20 shrink-0 flex-col items-center gap-3 border-r border-border bg-sidebar py-3">
      <CoinFace coin={hermes} size={44} />
      <nav aria-label="Places" className="flex flex-1 flex-col items-center gap-1">
        {FIVE_PLACES.map(({ id, name, icon: Icon }) => {
          const on = id === place && active.kind === "main"
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setPlace(id)
                if (id === "chat") setActive({ kind: "main" })
              }}
              className={cn(
                "flex h-14 w-16 flex-col items-center justify-center gap-1 rounded-2xl text-[11px] whitespace-nowrap",
                on
                  ? "bg-(--hub-soft) font-semibold text-(--hub-fg)"
                  : "font-medium text-muted-foreground hover:bg-accent",
              )}
            >
              <Icon className="size-5 shrink-0" aria-hidden />
              {name}
            </button>
          )
        })}
      </nav>
      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          aria-label="All threads"
          onClick={() => {
            setPlace("chat")
            setActive({ kind: "all-threads" })
          }}
          className={cn(
            "flex size-11 items-center justify-center rounded-full",
            active.kind === "all-threads"
              ? "bg-(--hub-soft) text-(--hub-fg)"
              : "bg-muted text-muted-foreground hover:bg-accent",
          )}
        >
          <HistoryIcon className="size-5" aria-hidden />
        </button>
        <button
          type="button"
          aria-label="New chat"
          onClick={() => setDrawerOpen(true)}
          className="flex size-11 items-center justify-center rounded-full bg-(--hub-soft) text-(--hub-fg)"
        >
          <PlusIcon className="size-5" aria-hidden />
        </button>
        <button
          type="button"
          aria-label="Settings"
          onClick={() => showToast("Opens Settings")}
          className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground hover:bg-accent"
        >
          <SettingsIcon className="size-[18px]" aria-hidden />
        </button>
      </div>
    </aside>
  )

  const renderAllThreadsPage = () => {
    const entries = [...extraArchive, ...ARCHIVE_ENTRIES]
    const q = allQuery.trim().toLowerCase()
    const filtered = entries.filter((entry) => {
      if (allFilter === "archived") {
        if (!entry.archived) return false
      } else {
        if (entry.archived) return false
        if (allFilter === "unread" && !entry.unread) return false
        if (allFilter === "code" && entry.kind !== "code") return false
        if (allFilter === "rooms" && entry.kind !== "room") return false
      }
      if (q && !entry.title.toLowerCase().includes(q) && !entry.line.toLowerCase().includes(q)) {
        return false
      }
      return true
    })

    const groupOrder: ArchiveEntry["group"][] = [
      "Pinned",
      "Today",
      "Yesterday",
      "This week",
      "Earlier",
    ]

    return (
      <div className="mx-auto flex max-w-[672px] flex-col gap-4 pb-8">
        <div className="flex items-center gap-2 rounded-full bg-muted px-3.5 ring-1 ring-border">
          <SearchIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <input
            type="search"
            value={allQuery}
            onChange={(e) => setAllQuery(e.target.value)}
            placeholder={`Search ${hermes.name}’s threads`}
            aria-label={`Search ${hermes.name}’s threads`}
            className="h-11 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          {allQuery && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setAllQuery("")}
              className="flex size-7 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
            >
              <XIcon className="size-3.5" aria-hidden />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          {FILTERS.map((f) => {
            const on = allFilter === f.id
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={on}
                onClick={() => setAllFilter(f.id)}
                className={cn(
                  "h-9 shrink-0 rounded-full px-3.5 text-xs font-semibold whitespace-nowrap",
                  on
                    ? "bg-(--hub-soft) text-(--hub-fg)"
                    : "bg-muted text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                {f.label}
              </button>
            )
          })}
        </div>

        {filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            No threads match this filter.
          </div>
        ) : (
          groupOrder.map((groupName) => {
            const rows = filtered.filter((e) => e.group === groupName)
            if (rows.length === 0) return null
            return (
              <section key={groupName} className="flex flex-col gap-1.5">
                <h2 className="flex items-center gap-1.5 px-1 text-xs font-semibold text-muted-foreground">
                  {groupName === "Pinned" && <PinIcon className="size-3.5" aria-hidden />}
                  <span>{groupName}</span>
                  <span className="opacity-60">· {rows.length}</span>
                </h2>
                <div className="flex flex-col gap-1">
                  {rows.map((entry) => {
                    const Icon =
                      entry.kind === "code"
                        ? CodeXmlIcon
                        : entry.kind === "room"
                          ? UsersIcon
                          : entry.archived
                            ? ArchiveIcon
                            : MessageCircleIcon
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => openArchiveEntry(entry)}
                        className="flex min-h-16 w-full items-center gap-3 rounded-[18px] bg-muted/50 px-3.5 py-2.5 text-left transition-colors hover:bg-accent"
                      >
                        <span
                          className={cn(
                            "flex size-10 shrink-0 items-center justify-center rounded-2xl",
                            entry.kind === "code"
                              ? "bg-info/12 text-info"
                              : "bg-(--hub-soft) text-(--hub-fg)",
                          )}
                        >
                          <Icon className="size-5" aria-hidden />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="truncate text-sm font-semibold">{entry.title}</span>
                            {entry.unread && (
                              <span
                                aria-label="Unread"
                                className="size-2 shrink-0 rounded-full bg-info"
                              />
                            )}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {entry.line}
                          </span>
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">{entry.when}</span>
                      </button>
                    )
                  })}
                </div>
              </section>
            )
          })
        )}
      </div>
    )
  }

  const renderRoutinePage = () => {
    if (active.kind !== "routine" && active.kind !== "routine-run") return null
    const isRun = active.kind === "routine-run"
    return (
      <div className="mx-auto flex max-w-[672px] flex-col gap-4 pb-8">
        <div className="flex items-center gap-3 rounded-3xl bg-muted/60 p-4 ring-1 ring-border">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-(--hub-soft) text-(--hub-fg)">
            {isRun ? (
              <CheckCircle2Icon className="size-5" aria-hidden />
            ) : (
              <CalendarClockIcon className="size-5" aria-hidden />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold">{active.when}</div>
            <div className="text-xs text-muted-foreground">{active.schedule}</div>
          </div>
          {!isRun && (
            <button
              type="button"
              onClick={() => showToast(`Running “${active.title}” now`)}
              className="h-9 shrink-0 rounded-full bg-(--hub-soft) px-3.5 text-xs font-semibold whitespace-nowrap text-(--hub-fg)"
            >
              Run now
            </button>
          )}
        </div>

        {isRun && (
          <div className="flex flex-col gap-2 rounded-3xl bg-card p-4 ring-1 ring-border">
            <span className="text-xs font-semibold text-muted-foreground">Result</span>
            <p className="text-sm leading-relaxed">{active.output}</p>
          </div>
        )}

        <div className="flex flex-col gap-2 rounded-3xl bg-muted/40 p-4 ring-1 ring-border">
          <span className="text-xs font-semibold text-muted-foreground">Instructions</span>
          <p className="text-sm leading-relaxed text-muted-foreground">{active.prompt}</p>
        </div>

        {isRun && (
          <div>
            <button
              type="button"
              onClick={() =>
                setActive({
                  kind: "routine",
                  id: active.id,
                  title: active.title,
                  schedule: active.schedule,
                  when: `Next run · ${active.schedule}`,
                  prompt: active.prompt,
                })
              }
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-muted px-4 text-xs font-semibold whitespace-nowrap text-foreground hover:bg-accent"
            >
              Open routine settings
              <ChevronRightIcon className="size-3.5" aria-hidden />
            </button>
          </div>
        )}
      </div>
    )
  }

  const isCode = active.kind === "code"
  const isNonChatSurface =
    active.kind === "all-threads" || active.kind === "routine" || active.kind === "routine-run"

  const renderChatContent = () => {
    if (active.kind === "all-threads") return renderAllThreadsPage()
    if (active.kind === "routine" || active.kind === "routine-run") return renderRoutinePage()

    if (place !== "chat") {
      const currentMeta = FIVE_PLACES.find((p) => p.id === place) ?? FIVE_PLACES[0]
      const PlaceIcon = currentMeta.icon
      return (
        <div className="mx-auto flex max-w-[672px] flex-col items-center justify-center gap-4 py-20 text-center">
          <div className="flex size-14 items-center justify-center rounded-3xl bg-(--hub-soft) text-(--hub-fg)">
            <PlaceIcon className="size-7" aria-hidden />
          </div>
          <div className="space-y-1">
            <h2 className="text-xl font-semibold">{currentMeta.name}</h2>
            <p className="text-sm text-muted-foreground">
              {place === "shelf"
                ? "Shelf now sits directly in the 5 bottom places—one tap from Main Chat."
                : `${currentMeta.name} sits beside Chat and Shelf in the 5 places.`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPlace("chat")}
            className="h-11 rounded-full bg-(--hub-soft) px-5 text-sm font-semibold whitespace-nowrap text-(--hub-fg)"
          >
            Back to Chat
          </button>
        </div>
      )
    }

    return (
      <div role="log" aria-live="polite" className="mx-auto flex max-w-[672px] flex-col gap-4">
        {currentItems.map((item) => {
          if (item.k === "day") return <DayLine key={item.id} label={item.label} />
          if (item.k === "me") {
            return <MyBubble key={item.id} text={item.text} botName={hermes.name} />
          }
          if (item.k === "thread-card") {
            return (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  setActive({ kind: "thread", id: item.threadId, title: item.title })
                }
                className="flex w-full items-center gap-3 rounded-2xl bg-muted/70 px-4 py-3 text-left ring-1 ring-border transition-colors hover:bg-accent"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-(--hub-soft) text-(--hub-fg)">
                  <LayersIcon className="size-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{item.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">{item.sub}</span>
                </span>
                <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </button>
            )
          }

          // Code session: full inline WorkRow above the bot reply
          if (isCode && item.activity) {
            return (
              <div key={item.id} className="flex flex-col gap-3">
                <WorkRow
                  title={item.activity.title}
                  sub={item.activity.sub}
                  added={item.activity.added}
                  removed={item.activity.removed}
                  steps={item.activity.steps}
                  done
                  defaultOpen
                />
                <BotText text={item.text} />
              </div>
            )
          }

          // Simple chat: calm reply; tap message to reveal activity & actions
          const isExpanded = expandedMsgId === item.id
          return (
            <div key={item.id} className="flex flex-col gap-1.5">
              <div
                role="button"
                tabIndex={0}
                aria-expanded={isExpanded}
                onClick={() => setExpandedMsgId(isExpanded ? null : item.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault()
                    setExpandedMsgId(isExpanded ? null : item.id)
                  }
                }}
                className={cn(
                  "-mx-2 cursor-pointer rounded-2xl px-2 py-1 transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  isExpanded && "bg-muted/60",
                )}
              >
                <BotText text={item.text} />
              </div>
              {isExpanded && (
                <div className="flex flex-wrap items-center gap-2 pl-1">
                  {item.activity && (
                    <button
                      type="button"
                      onClick={() => setInspector(item.activity ?? null)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-muted px-3 text-xs font-medium whitespace-nowrap text-foreground ring-1 ring-border hover:bg-accent"
                    >
                      <SparklesIcon className="size-3.5 shrink-0 text-(--hub-fg)" aria-hidden />
                      <span>{item.activity.summary}</span>
                      <ChevronRightIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                    </button>
                  )}
                  {active.kind === "main" && (
                    <button
                      type="button"
                      onClick={() => branchFromMessage(item.text)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium whitespace-nowrap text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      <LayersIcon className="size-3.5 shrink-0" aria-hidden />
                      Make it a thread
                    </button>
                  )}
                </div>
              )}
            </div>
          )
        })}

        {workingLine && !isCode && (
          <div className="flex items-center justify-between gap-3 py-1">
            <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
              <Orb state="searching" />
              <span>{workingLine}</span>
            </div>
            <button
              type="button"
              onClick={() =>
                setInspector({
                  summary: workingLine,
                  title: workingLine,
                  sub: "Live activity",
                  steps: SAMPLE_STEPS_CALENDAR.slice(0, 2),
                })
              }
              className="inline-flex h-9 items-center gap-1 rounded-full px-3 text-xs font-medium whitespace-nowrap text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              Details
              <ChevronRightIcon className="size-3.5 shrink-0" aria-hidden />
            </button>
          </div>
        )}
      </div>
    )
  }

  const liveBot: Bot = workingLine ? { ...hermes, presence: "busy" } : hermes

  const openLiveActivity = () => {
    if (!workingLine) return
    setInspector({
      summary: workingLine,
      title: workingLine,
      sub: "Live activity",
      steps: SAMPLE_STEPS_CALENDAR.slice(0, 2),
    })
  }

  const renderCoinActivityPill = () =>
    workingLine && !isCode ? (
      <button
        type="button"
        onClick={openLiveActivity}
        aria-label={`Current action: ${workingLine}. Open activity`}
        className="-mt-2.5 inline-flex h-7 max-w-[220px] items-center gap-1.5 rounded-full bg-popover/95 px-2.5 text-[11px] font-semibold whitespace-nowrap text-foreground shadow-sm ring-1 ring-border backdrop-blur-md transition-colors hover:bg-accent"
      >
        <Spinner className="size-3 shrink-0 text-(--hub-fg)" />
        <span className="truncate">{workingLine}</span>
        <ChevronRightIcon className="size-3 shrink-0 text-muted-foreground" aria-hidden />
      </button>
    ) : null

  const renderTopBar = () => {
    if (active.kind === "all-threads") {
      return (
        <div className="flex items-center gap-2 border-b border-border/60 bg-background/90 px-3 py-2.5 backdrop-blur-md">
          <FloatButton
            aria-label="Back to Main chat"
            onClick={() => setActive({ kind: "main" })}
          >
            <ArrowLeftIcon />
          </FloatButton>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-semibold">All threads</h1>
            <div className="truncate text-xs text-muted-foreground">
              {hermes.name} · History &amp; archive
            </div>
          </div>
        </div>
      )
    }

    if (active.kind === "routine" || active.kind === "routine-run") {
      return (
        <div className="flex items-center gap-2 border-b border-border/60 bg-background/90 px-3 py-2.5 backdrop-blur-md">
          <FloatButton
            aria-label="Back to Main chat"
            onClick={() => setActive({ kind: "main" })}
          >
            <ArrowLeftIcon />
          </FloatButton>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-semibold">{active.title}</h1>
            <div className="truncate text-xs text-muted-foreground">
              {active.kind === "routine-run" ? "Routine run" : "Routine"} · {hermes.name}
            </div>
          </div>
        </div>
      )
    }

    if (active.kind !== "main") {
      return (
        <div className="flex items-center gap-2 border-b border-border/60 bg-background/90 px-3 py-2.5 backdrop-blur-md">
          <FloatButton
            aria-label="Back to Main chat"
            onClick={() => {
              setActive({ kind: "main" })
              setInspector(null)
              setExpandedMsgId(null)
            }}
          >
            <ArrowLeftIcon />
          </FloatButton>
          <CoinFace coin={liveBot} size={36} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold">{active.title}</div>
            <div className="truncate text-xs text-muted-foreground">
              {active.kind === "code"
                ? `${active.project} · ${active.branch}`
                : "Side thread · Calm view"}
            </div>
          </div>
          {active.kind === "code" && phone && (
            <button
              type="button"
              onClick={() => setWorkSheetOpen(true)}
              className="h-9 rounded-full bg-muted px-3 text-xs font-semibold whitespace-nowrap text-foreground ring-1 ring-border"
            >
              Work
            </button>
          )}
        </div>
      )
    }

    if (!phone) {
      return (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-center pt-3">
          <div className="pointer-events-auto flex flex-col items-center">
            <FaceButton bot={liveBot} others={0} />
            {renderCoinActivityPill()}
          </div>
        </div>
      )
    }

    // Phone Main Chat header: Menu button carries the waiting count badge (2) now that Threads is gone
    return (
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20">
        <div
          aria-hidden
          className="absolute inset-x-0 top-0 h-[calc(92px+var(--safe-top))] bg-linear-to-b from-background via-background/85 to-transparent"
        />
        <div className="pointer-events-auto relative mt-[calc(var(--safe-top)+8px)] flex items-start justify-between px-3">
          <span className="relative mt-1">
            <FloatButton
              aria-label="Menu, 2 threads need you"
              onClick={() => setDrawerOpen(true)}
            >
              <MenuIcon />
            </FloatButton>
            <CountBadge count={2} className="pointer-events-none absolute -top-1 -right-1" />
          </span>
          <div className="flex flex-col items-center">
            <FaceButton bot={liveBot} others={1} />
            {renderCoinActivityPill()}
          </div>
          <FloatButton aria-label={`Search ${hermes.name}`} className="mt-1">
            <SearchIcon />
          </FloatButton>
        </div>
      </div>
    )
  }

  const renderActivityBody = (data: ActivityData) => (
    <div className="flex flex-col gap-3">
      {!phone && (
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold">Activity</h3>
            <p className="text-xs text-muted-foreground">{data.summary}</p>
          </div>
          <button
            type="button"
            aria-label="Close activity"
            onClick={() => setInspector(null)}
            className="flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
          >
            <XIcon className="size-4" aria-hidden />
          </button>
        </div>
      )}
      <WorkRow
        title={data.title}
        sub={data.sub}
        added={data.added}
        removed={data.removed}
        steps={data.steps}
        done
        defaultOpen
      />
    </div>
  )

  const composerDock = place === "chat" && !isNonChatSurface && (
    <div className="mx-auto w-full max-w-[672px]">
      {active.kind === "main" && !draft && (
        <div className="mb-2 flex items-center gap-2 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() =>
              setWorkingLine((cur) => (cur ? null : "Checking calendar…"))
            }
            className={cn(
              "h-8 shrink-0 rounded-full px-3 text-xs font-medium whitespace-nowrap",
              workingLine
                ? "bg-(--hub-soft) text-(--hub-fg)"
                : "bg-muted text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            {workingLine ? "Stop working" : "Simulate working"}
          </button>
          <button
            type="button"
            onClick={() => setDraft("/thread Plan my Lisbon weekend")}
            className="h-8 shrink-0 rounded-full bg-muted px-3 text-xs font-medium whitespace-nowrap text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            Try /thread
          </button>
          <button
            type="button"
            onClick={() => {
              setExpandedMsgId("b2")
              setInspector(null)
            }}
            className="h-8 shrink-0 rounded-full bg-muted px-3 text-xs font-medium whitespace-nowrap text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            Tap a reply
          </button>
          <button
            type="button"
            onClick={() =>
              setActive({
                kind: "code",
                id: "storybook",
                title: "Promote Shelf to bottom 5",
                project: "Gots app",
                branch: "feat/shelf-bottom-row",
                mode: "accept_edits",
              })
            }
            className="h-8 shrink-0 rounded-full bg-muted px-3 text-xs font-medium whitespace-nowrap text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            Open a code session
          </button>
        </div>
      )}
      <Composer
        botName={hermes.name}
        value={draft}
        onChange={setDraft}
        onSend={handleSend}
        onPlus={() => setPlusOpen((o) => !o)}
        plusOpen={plusOpen}
        mode={active.kind === "code" ? active.mode : undefined}
        placeholder={
          active.kind === "code"
            ? `Message ${hermes.name} in ${active.project}…`
            : active.kind === "main"
              ? `Message ${hermes.name} or type /thread…`
              : `Message ${hermes.name}…`
        }
      />
      {plusOpen && (
        <div className="mt-2 flex flex-wrap gap-2 rounded-2xl bg-popover p-2 shadow-lg ring-1 ring-border">
          <button
            type="button"
            onClick={() => {
              setPlusOpen(false)
              setDraft("/thread ")
            }}
            className="inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium whitespace-nowrap hover:bg-accent"
          >
            <LayersIcon className="size-4 text-(--hub-fg)" aria-hidden />
            Start a side thread
          </button>
          <button
            type="button"
            onClick={() => {
              setPlusOpen(false)
              setNewCodeModal(true)
            }}
            className="inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium whitespace-nowrap hover:bg-accent"
          >
            <CodeXmlIcon className="size-4 text-info" aria-hidden />
            Start a code session
          </button>
        </div>
      )}
    </div>
  )

  return (
    <HubScope bot={hermes} className="relative flex size-full bg-background text-foreground">
      {desktop && (
        <SidebarFrame>
          {renderSidebarBody(false)}
          {renderSidebarFooter(false)}
        </SidebarFrame>
      )}
      {!phone && !desktop && renderTabletRail()}

      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        {renderTopBar()}
        <main
          className={cn(
            "min-h-0 flex-1 overflow-y-auto px-4 pb-6 [scrollbar-gutter:stable]",
            active.kind === "main" ? "pt-[calc(var(--safe-top)+104px)]" : "pt-5",
          )}
        >
          {renderChatContent()}
        </main>
        {(composerDock || (phone && active.kind === "main")) && (
          <div className="shrink-0 px-4 pt-2 pb-[calc(var(--safe-bottom)+8px)]">
            {composerDock}
            {phone && active.kind === "main" && (
              <div className="mt-2">{renderBottomFiveRow()}</div>
            )}
          </div>
        )}
      </div>

      {!phone && !isCode && !isNonChatSurface && inspector && (
        <aside
          aria-label="Activity inspector"
          className="flex w-[400px] shrink-0 flex-col overflow-y-auto border-l border-border bg-background p-4"
        >
          {renderActivityBody(inspector)}
        </aside>
      )}

      {!phone && isCode && (
        <WorkAside device={device}>
          <WorkList steps={panelSteps} changes={panelChanges} />
        </WorkAside>
      )}

      <Presence>
        {drawerOpen && (
          <PhoneMenuDrawer onClose={() => setDrawerOpen(false)}>
            {renderSidebarBody(true)}
            {renderSidebarFooter(true)}
          </PhoneMenuDrawer>
        )}
      </Presence>

      <Presence>
        {phone && inspector && (
          <PageSheet
            title="Activity"
            sub={inspector.summary}
            onClose={() => setInspector(null)}
          >
            {renderActivityBody(inspector)}
          </PageSheet>
        )}
      </Presence>

      <Presence>
        {phone && workSheetOpen && isCode && (
          <PageSheet
            title={active.title}
            sub={`${active.project} · ${active.branch}`}
            onClose={() => setWorkSheetOpen(false)}
          >
            <WorkList steps={panelSteps} changes={panelChanges} />
          </PageSheet>
        )}
      </Presence>

      <Presence>
        {newCodeModal && (
          <PageSheet title="New code session" onClose={() => setNewCodeModal(false)}>
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium text-muted-foreground">Project</span>
                <div className="flex flex-wrap gap-2">
                  {CODE_PROJECTS.map((proj) => (
                    <button
                      key={proj}
                      type="button"
                      onClick={() => setPickedProject(proj)}
                      className={cn(
                        "inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium whitespace-nowrap ring-1",
                        pickedProject === proj
                          ? "bg-(--hub-soft) text-(--hub-fg) ring-(--hub)/40"
                          : "bg-muted text-foreground ring-border hover:bg-accent",
                      )}
                    >
                      <FolderIcon className="size-4 shrink-0" aria-hidden />
                      {proj}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium text-muted-foreground">Mode</span>
                <div className="flex gap-2">
                  {(["plan", "accept_edits", "auto"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPickedMode(m)}
                      className={cn(
                        "h-10 flex-1 rounded-full text-sm font-medium whitespace-nowrap ring-1",
                        pickedMode === m
                          ? "bg-(--hub-soft) text-(--hub-fg) ring-(--hub)/40"
                          : "bg-muted text-foreground ring-border hover:bg-accent",
                      )}
                    >
                      {MODE_WORDS[m]}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={3}
                value={codePrompt}
                onChange={(e) => setCodePrompt(e.target.value)}
                placeholder={`What should ${hermes.name} build in ${pickedProject}?`}
                className="w-full resize-none rounded-2xl bg-muted p-3 text-sm outline-none ring-1 ring-border focus:ring-ring"
              />
              <button
                type="button"
                onClick={startNewCodeSession}
                className="h-11 w-full rounded-full bg-(--hub) text-sm font-semibold whitespace-nowrap text-primary-foreground"
              >
                Start code session
              </button>
            </div>
          </PageSheet>
        )}
      </Presence>

      {toast && <Toast>{toast}</Toast>}
    </HubScope>
  )
}
