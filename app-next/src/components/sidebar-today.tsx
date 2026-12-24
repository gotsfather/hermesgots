/**
 * A proposal for the sidebar's Today, drawn beside today's sidebar so the two can be compared.
 * Storybook only: the live sidebar is unchanged.
 *
 * Three changes, each aimed at the same thing waiting on you showing in four places:
 *
 * 1. One signal, one home. Today owns what needs you and what is working, so a place's line keeps
 *    only what Today can't say: a failing routine, unread items, research reading.
 * 2. Today shows what needs a move. Needs you, Working and Later stay open; the threads that are
 *    idle or done today fold into one row, which carries the news dot when one of them is unread.
 * 3. Triage in place. An idle row can be snoozed (it moves to Later with its time) or marked done (a
 *    session resolves, a chat archives) without opening it: hover on a wide screen, swipe right on a
 *    phone, since a swipe left closes the menu. Each action leaves an Undo.
 *
 * A row that waits on you gets neither, because its prompt runs out on the host whatever the app does:
 * it wears the time left, the soonest first, or nothing where the host waits without limit. One that
 * ran out stays in Needs you until it is opened. A command nobody approved was blocked, so it offers
 * Ask again, which sends a new request, since the host can't open an expired one again. A question
 * nobody answered let the bot carry on, so the row says it went ahead: there is nothing to ask again,
 * only a choice to look at.
 */
import {
  AlarmClockIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  HistoryIcon,
  MoonIcon,
  SunriseIcon,
  TimerIcon,
} from "lucide-react"
import { useEffect, useRef, useState, type ReactNode } from "react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"
import { botById, type Bot } from "./bots"
import { chatSeed } from "./chat-seed"
import { ChatLog } from "./chat-screen"
import { Composer } from "./composer"
import { WideColumn } from "./hub"
import { HubScope } from "./hub-scope"
import { OverlayFrameContext } from "./overlay"
import { GotsHead } from "./mark"
import type { PlaceLine } from "./menu-data"
import type { HubPlaceId } from "./places"
import { DeviceProvider, useDevice, type Device } from "./responsive"
import { BottomSheet, SheetRow } from "./sheets"
import { BotCard, FacedKind, PlaceList, SidebarFoot, SidebarFrame, SidebarThreads } from "./sidebar"
import { KIND_ICON, todayGroups, type LaterRow, type Thread } from "./threads-data"
import { usePlacesChrome } from "./use-places-chrome"

export type TodayFrame = "sidebar" | "phone"
export type TodayLayout = "lineup" | "spotlight"
export type TodayVersion = "now" | "proposed"

const SIZES: Record<TodayFrame, string> = {
  sidebar: "h-[1200px] w-[1280px]",
  phone: "h-[844px] w-[390px]",
}
const DEVICE: Record<TodayFrame, Device> = { sidebar: "desktop", phone: "phone" }

const hermes = botById("hermes")

/** Tuesday at 14:30: what every bot is doing, as Today would list it. */
const ROWS: Thread[] = [
  {
    id: "login",
    kind: "session",
    title: "Fix the login bug",
    line: "",
    when: "14:18",
    day: 0,
    state: "waiting",
    reason: "2 questions to answer",
    bot: botById("hermes"),
  },
  {
    id: "porto",
    kind: "chat",
    title: "Weekend in Porto",
    line: "",
    when: "13:55",
    day: 0,
    state: "waiting",
    reason: "Book the 10:40 or the 13:15?",
    bot: botById("scout"),
  },
  {
    id: "packages",
    kind: "session",
    title: "Clean up old packages",
    line: "",
    when: "13:40",
    day: 0,
    state: "waiting",
    reason: "Approve rm -rf node_modules",
    bot: botById("courier"),
  },
  {
    id: "cert",
    kind: "chat",
    title: "Renew the certificate",
    line: "Working",
    when: "14:22",
    day: 0,
    state: "working",
    bot: botById("hermes"),
  },
  {
    id: "backups",
    kind: "session",
    title: "Move backups to the NAS",
    line: "Working",
    when: "14:10",
    day: 0,
    state: "working",
    bot: botById("homelab"),
  },
  {
    id: "shopping",
    kind: "chat",
    title: "Shopping for Friday",
    line: "The list is ready",
    when: "12:31",
    day: 0,
    unread: true,
    bot: botById("chef"),
  },
  {
    id: "disk",
    kind: "session",
    title: "Free up disk space",
    line: "Skipped the cleanup",
    when: "12:05",
    day: 0,
    bot: botById("homelab"),
  },
  {
    id: "notes",
    kind: "session",
    title: "Draft the release notes",
    line: "Grouped the notes by area",
    when: "11:48",
    day: 0,
    bot: botById("scout"),
  },
  {
    id: "budget",
    kind: "chat",
    title: "November budget",
    line: "4% under budget",
    when: "11:02",
    day: 0,
    bot: botById("ledger"),
  },
  {
    id: "crew",
    kind: "room",
    title: "Launch crew",
    line: "Scout: see you at 6",
    when: "10:15",
    day: 0,
    bot: botById("scout"),
  },
  {
    id: "slider",
    kind: "session",
    title: "Servings slider",
    line: "Added the slider.",
    when: "09:40",
    day: 0,
    bot: botById("chef"),
  },
  {
    id: "parcel",
    kind: "chat",
    title: "Where is the parcel",
    line: "Delivered to the neighbour",
    when: "09:02",
    day: 0,
    state: "resolved",
    closedDay: 0,
    closedAt: 2,
    bot: botById("courier"),
  },
  {
    id: "gym",
    kind: "chat",
    title: "Gym plan for December",
    line: "Three days a week",
    when: "08:20",
    day: 0,
    archived: true,
    closedDay: 0,
    closedAt: 1,
    bot: botById("scout"),
  },
]

/**
 * What each prompt has left on its host, in minutes, or how it ended with no answer: a command is
 * blocked, a question lets the bot go ahead. A waiting row not named here waits without limit.
 */
const MINUTES_LEFT: Record<string, number> = { packages: 4, porto: 60 }
const RAN_OUT: Record<string, "blocked" | "went-ahead"> = { disk: "blocked", notes: "went-ahead" }

const LATER: LaterRow[] = [
  {
    id: "flights",
    title: "Flight prices",
    time: "15:00",
    line: "Every day",
    bot: botById("scout"),
  },
  { id: "plan", title: "Plan tomorrow", time: "21:00", line: "Every day", bot: botById("hermes") },
]

/** Today's lines on the places: every bot's, added up, as Lineup draws them now. */
const LINES_NOW: Partial<Record<HubPlaceId, PlaceLine>> = {
  chat: { name: "Bots", line: "1 needs you", tone: "info" },
  threads: { line: "1 needs you", tone: "info" },
  code: { line: "2 need you", tone: "info" },
  canvas: { line: "1 working", tone: "green" },
  research: { line: "Reading", ring: true },
  shelf: { line: "4 unread", tone: "info", dot: true },
  routines: { line: "1 failing", tone: "danger" },
}

/**
 * The same places beside the proposed Today: a wait and a run are Today's to say, so only what Today
 * can't hold stays on a place.
 */
const LINES_BESIDE_TODAY: Partial<Record<HubPlaceId, PlaceLine>> = {
  chat: { name: "Bots", line: "" },
  research: { line: "Reading", ring: true },
  shelf: { line: "4 unread", tone: "info", dot: true },
  routines: { line: "1 failing", tone: "danger" },
}

/** The times a row can be snoozed to, worded as the clock will read them. */
const SNOOZE = [
  { id: "hour", label: "In an hour", time: "15:30", icon: TimerIcon },
  { id: "evening", label: "This evening", time: "18:00", icon: MoonIcon },
  { id: "morning", label: "Tomorrow morning", time: "Tomorrow 08:00", icon: SunriseIcon },
] as const
type SnoozeId = (typeof SNOOZE)[number]["id"]

interface BoardProps {
  frame: TodayFrame
  layout?: TodayLayout
  version: TodayVersion
  /** Idle and Done start unfolded. */
  unfolded?: boolean
  /** A row drawn with its actions showing, as a hover or a swipe leaves it. */
  actionsOn?: string
  /** A row whose snooze menu (or sheet) starts open. */
  snoozing?: string
  /** Rows already snoozed when the moment opens, with the last one offering Undo. */
  snoozed?: { id: string; to: SnoozeId }[]
}

/** One moment: the sidebar (or the phone's menu) over a chat, today's Today or the proposed one. */
export function SidebarTodayBoard({
  frame,
  layout = "lineup",
  version,
  unfolded,
  actionsOn,
  snoozing,
  snoozed,
}: BoardProps) {
  const lineup = layout === "lineup"
  // Spotlight is one bot's hub: its rows carry no faces.
  const rows = lineup ? ROWS : ROWS.map((r) => ({ ...r, bot: undefined }))
  const later = lineup ? LATER : LATER.map((r) => ({ ...r, bot: undefined }))
  const today =
    version === "now" ? (
      <SidebarThreads rows={rows} later={later} onOpen={() => {}} />
    ) : (
      <ProposedToday
        rows={rows}
        later={later}
        unfolded={unfolded}
        actionsOn={actionsOn}
        snoozing={snoozing}
        snoozed={snoozed}
      />
    )
  const head = lineup ? <GotsHead /> : <BotCard bot={hermes} others={2} />
  // Sheets open over the whole frame, not inside the row that opened them.
  const [overlay, setOverlay] = useState<HTMLDivElement | null>(null)
  return (
    <DeviceProvider device={DEVICE[frame]}>
      <HubScope
        bot={hermes}
        className={cn("relative flex overflow-hidden bg-background text-foreground", SIZES[frame])}
      >
        <OverlayFrameContext.Provider value={overlay}>
          {frame === "phone" ? (
            <PhoneMenu head={head}>{today}</PhoneMenu>
          ) : (
            <Docked head={head} lines={version === "now" ? LINES_NOW : LINES_BESIDE_TODAY}>
              {today}
            </Docked>
          )}
        </OverlayFrameContext.Provider>
        <ChatBehind />
        <div ref={setOverlay} className="contents" />
      </HubScope>
    </DeviceProvider>
  )
}

function ChatBehind() {
  return (
    <WideColumn dock={<Composer botName={hermes.name} value="" />}>
      <ChatLog items={chatSeed("talk", hermes.name).items} botName={hermes.name} />
    </WideColumn>
  )
}

function Docked({
  head,
  lines,
  children,
}: {
  head: ReactNode
  lines: Partial<Record<HubPlaceId, PlaceLine>>
  children: ReactNode
}) {
  const [place, setPlace] = useState<HubPlaceId>("chat")
  const chrome = usePlacesChrome({ current: place, lines, onGo: setPlace, scope: "today-mock" })
  return (
    <SidebarFrame>
      <PlaceList {...chrome.list} head={head} />
      {children}
    </SidebarFrame>
  )
}

/** The phone's menu, drawn still and open over the chat; its places stay in the dock. */
function PhoneMenu({ head, children }: { head: ReactNode; children: ReactNode }) {
  return (
    <div className="absolute inset-0 z-30 flex">
      <div className="absolute inset-0 bg-black/32" />
      <aside
        aria-label="Menu"
        className="relative flex h-full w-[85%] max-w-80 flex-col bg-sidebar shadow-xl"
      >
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-3">
          {head}
          {children}
        </div>
        <SidebarFoot />
      </aside>
    </div>
  )
}

interface Moved {
  id: string
  to: "done" | SnoozeId
}

/** The proposed Today: what needs a move open, the rest folded, and each row triaged in place. */
function ProposedToday({
  rows,
  later,
  unfolded,
  actionsOn,
  snoozing,
  snoozed = [],
}: {
  rows: Thread[]
  later: LaterRow[]
  unfolded?: boolean
  actionsOn?: string
  snoozing?: string
  snoozed?: { id: string; to: SnoozeId }[]
}) {
  const [moved, setMoved] = useState<Moved[]>(snoozed)
  const [undo, setUndo] = useState<Moved | null>(snoozed.at(-1) ?? null)
  const [open, setOpen] = useState(Boolean(unfolded))
  const [swiped, setSwiped] = useState<string | null>(actionsOn ?? null)
  // What became of a prompt that ran out: asked for again, or cleared by opening its thread.
  const [ranOut, setRanOut] = useState<Record<string, "asked" | "opened">>({})

  // A row done today joins Done; a snoozed one leaves the day's groups for Later, at its time.
  const shown = rows.flatMap((r) => {
    const m = moved.find((x) => x.id === r.id)
    if (!m && RAN_OUT[r.id]) {
      if (ranOut[r.id] === "asked")
        return [{ ...r, state: "working" as const, line: "Asking again" }]
      if (ranOut[r.id] === "opened") return [r]
      const reason = RAN_OUT[r.id] === "blocked" ? "Timed out" : "Went ahead without you"
      return [{ ...r, state: "waiting" as const, reason }]
    }
    if (!m) return [r]
    if (m.to !== "done") return []
    return [
      r.kind === "session"
        ? { ...r, state: "resolved" as const, closedDay: 0, closedAt: 9 }
        : { ...r, archived: true, closedDay: 0, closedAt: 9 },
    ]
  })
  const laterRows: (LaterRow & { snoozed?: boolean })[] = [
    ...later,
    ...moved.flatMap((m) => {
      const r = rows.find((x) => x.id === m.id)
      const when = SNOOZE.find((s) => s.id === m.to)
      return r && when
        ? [
            {
              id: r.id,
              title: r.title,
              time: when.time,
              line: "Snoozed",
              bot: r.bot,
              snoozed: true,
            },
          ]
        : []
    }),
  ].sort((a, b) => clock(a.time) - clock(b.time))
  const { need: waiting, working, idle, done } = todayGroups(shown)
  // The soonest to run out first, then what waits without limit, then what already ran out.
  const rank = (id: string) => (RAN_OUT[id] ? 1e9 : (MINUTES_LEFT[id] ?? 1e8))
  const need = [...waiting].sort((a, b) => rank(a.id) - rank(b.id))
  const folded = idle.length + done.length
  const news = idle.some((r) => r.unread)

  const act = (id: string, to: Moved["to"]) => {
    setMoved((m) => [...m.filter((x) => x.id !== id), { id, to }])
    setUndo({ id, to })
    setSwiped(null)
  }
  const triage = (r: Thread) => ({
    onDone: () => act(r.id, "done"),
    onSnooze: (to: SnoozeId) => act(r.id, to),
    swiped: swiped === r.id,
    onSwipe: (on: boolean) => setSwiped(on ? r.id : null),
    snoozing: snoozing === r.id,
    forceActions: actionsOn === r.id,
  })

  return (
    <div className="flex flex-col gap-2">
      <h3 className="px-3 pt-3 pb-1 text-[13px] font-semibold text-foreground">Today</h3>
      {need.length > 0 && (
        <Group name="Needs you" urgent>
          {need.map((r) =>
            !RAN_OUT[r.id] ? (
              <TodayRow key={r.id} row={r} minutesLeft={MINUTES_LEFT[r.id]} />
            ) : (
              <RanOutRow
                key={r.id}
                row={r}
                onOpen={() => setRanOut((e) => ({ ...e, [r.id]: "opened" }))}
                onAskAgain={
                  RAN_OUT[r.id] === "blocked"
                    ? () => setRanOut((e) => ({ ...e, [r.id]: "asked" }))
                    : undefined
                }
              />
            ),
          )}
        </Group>
      )}
      {working.length > 0 && (
        <Group name="Working" note={`${working.length}`}>
          {working.map((r) => (
            <TodayRow key={r.id} row={r} />
          ))}
        </Group>
      )}
      {laterRows.length > 0 && (
        <Group name="Later" note={laterRows[0].time}>
          {laterRows.map((r) => (
            <LaterRowView key={r.id} row={r} />
          ))}
        </Group>
      )}
      {folded > 0 && (
        <section aria-label="Idle and done" className="flex flex-col gap-1">
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-[13px] font-semibold text-muted-foreground hover:bg-accent"
          >
            <span className="flex-1">
              {[idle.length && `${idle.length} idle`, done.length && `${done.length} done`]
                .filter(Boolean)
                .join(" · ")}
            </span>
            {news && !open && (
              <span aria-label="Unread" className="size-2 shrink-0 rounded-full bg-info" />
            )}
            {open ? (
              <ChevronUpIcon aria-hidden className="size-4 shrink-0" />
            ) : (
              <ChevronDownIcon aria-hidden className="size-4 shrink-0" />
            )}
          </button>
          {open && (
            <>
              {idle.map((r) => (
                <TodayRow key={r.id} row={r} {...triage(r)} />
              ))}
              {done.map((r) => (
                <TodayRow key={r.id} row={r} faded />
              ))}
            </>
          )}
        </section>
      )}
      {undo && (
        <UndoBar
          key={`${undo.id}:${undo.to}`}
          words={undo.to === "done" ? "Marked done" : `Snoozed to ${snoozeTime(undo.to)}`}
          onUndo={() => {
            setMoved((m) => m.filter((x) => x.id !== undo.id))
            setUndo(null)
          }}
          onGone={() => setUndo(null)}
          still={snoozed.length > 0}
        />
      )}
    </div>
  )
}

const snoozeTime = (id: SnoozeId) => SNOOZE.find((s) => s.id === id)?.time ?? ""

/** A clock time as minutes, for Later's order; tomorrow sorts after today. */
function clock(time: string) {
  const tomorrow = time.startsWith("Tomorrow")
  const [h, m] = time.replace("Tomorrow ", "").split(":").map(Number)
  return (tomorrow ? 24 * 60 : 0) + h * 60 + m
}

/** A prompt's time left as a row prints it: `4m left`, `1h left`, `2d left`. */
function timeLeft(minutes: number) {
  if (minutes < 1) return "<1m left"
  if (minutes < 60) return `${Math.floor(minutes)}m left`
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}h left`
  return `${Math.floor(minutes / (24 * 60))}d left`
}

function Group({
  name,
  note,
  urgent,
  children,
}: {
  name: string
  note?: string
  urgent?: boolean
  children: ReactNode
}) {
  return (
    <section aria-label={name} className="flex flex-col gap-1">
      <h3
        className={cn(
          "flex justify-between px-3 pt-2 pb-1 text-[13px] font-semibold",
          urgent ? "text-info-ink" : "text-muted-foreground",
        )}
      >
        {name}
        {note && <span className="font-normal">{note}</span>}
      </h3>
      {children}
    </section>
  )
}

function RowMark({ row }: { row: Thread }) {
  const Icon = KIND_ICON[row.kind]
  const waiting = row.state === "waiting"
  if (row.bot) return <FacedKind bot={row.bot} icon={Icon} waiting={waiting} />
  return (
    <span
      className={cn(
        "inline-flex size-7 shrink-0 items-center justify-center rounded-lg",
        waiting
          ? "bg-info/12 text-info-ink"
          : row.state === "working"
            ? "bg-(--hub-soft) text-(--hub-fg)"
            : "bg-muted text-muted-foreground",
      )}
    >
      <Icon className="size-3.5" aria-hidden />
    </span>
  )
}

/** A prompt that ran out with no answer. Opening its thread clears it. */
function RanOutRow({
  row,
  onOpen,
  onAskAgain,
}: {
  row: Thread
  onOpen: () => void
  /** Sends the blocked request again; a question the bot went ahead without has none. */
  onAskAgain?: () => void
}) {
  return (
    <div className="flex min-h-12 items-center gap-1">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-xl px-3 text-left hover:bg-accent"
      >
        <RowMark row={{ ...row, state: undefined }} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{row.title}</span>
          <span className="block truncate text-xs text-muted-foreground">{row.reason}</span>
        </span>
      </button>
      {onAskAgain && (
        <button
          type="button"
          aria-label={`Ask again: ${row.title}`}
          onClick={onAskAgain}
          className="inline-flex min-h-11 shrink-0 items-center rounded-full px-3 text-xs font-semibold whitespace-nowrap text-info-ink hover:bg-accent"
        >
          Ask again
        </button>
      )}
    </div>
  )
}

const SWIPE = 112

/**
 * A Today row. Given triage, it offers Snooze and Done: beside the row on hover or focus on a wide
 * screen, and under it, uncovered by a swipe to the right, on a phone, where a swipe to the left closes the menu.
 */
function TodayRow({
  row,
  faded,
  minutesLeft,
  onDone,
  onSnooze,
  swiped,
  onSwipe,
  snoozing,
  forceActions,
}: {
  row: Thread
  faded?: boolean
  /** How long its prompt still waits on the host. */
  minutesLeft?: number
  onDone?: () => void
  onSnooze?: (to: SnoozeId) => void
  swiped?: boolean
  onSwipe?: (on: boolean) => void
  snoozing?: boolean
  forceActions?: boolean
}) {
  const phone = useDevice() === "phone"
  const waiting = row.state === "waiting"
  const working = row.state === "working"
  const triage = Boolean(onDone && onSnooze)
  const [drag, setDrag] = useState<number | null>(null)
  const start = useRef<{ x: number; y: number; from: number } | null>(null)
  // A mouse sends a click after its drag; a finger does not.
  const dragged = useRef(false)
  const [sheet, setSheet] = useState(Boolean(snoozing && phone))
  const offset = drag ?? (swiped ? SWIPE : 0)

  const body = (
    <>
      <RowMark row={row} />
      <span className="min-w-0 flex-1">
        <span
          className={cn("block truncate text-sm", row.unread ? "font-semibold" : "font-medium")}
        >
          {row.title}
        </span>
        <span
          className={cn(
            "block truncate text-xs",
            waiting ? "text-info-ink" : "text-muted-foreground",
          )}
        >
          {(waiting && row.reason) || row.line || row.when}
        </span>
      </span>
      {minutesLeft !== undefined && (
        <span className="shrink-0 text-xs whitespace-nowrap text-info-ink tabular-nums">
          {timeLeft(minutesLeft)}
        </span>
      )}
      {working && <Spinner aria-label="Working" className="shrink-0 text-(--hub)" />}
      {!working && row.unread && (
        <span
          aria-label="Unread"
          className={cn(
            "size-2 shrink-0 rounded-full bg-info",
            triage && !phone && "group-focus-within:invisible group-hover:invisible",
            forceActions && !phone && "invisible",
          )}
        />
      )}
    </>
  )

  if (!triage)
    return (
      <button
        type="button"
        className={cn(
          "flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left hover:bg-accent",
          faded && "opacity-60",
        )}
      >
        {body}
      </button>
    )

  if (!phone)
    return (
      <div className="group relative">
        <button
          type="button"
          className={cn(
            "flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left hover:bg-accent",
            forceActions && "bg-accent",
          )}
        >
          {body}
        </button>
        <div
          className={cn(
            "absolute inset-y-0 right-1 flex items-center gap-0.5 rounded-r-xl bg-linear-to-l from-accent from-75% to-transparent pl-6 opacity-0 transition-opacity duration-[var(--dur-short2)] group-focus-within:opacity-100 group-hover:opacity-100",
            (forceActions || snoozing) && "opacity-100",
          )}
        >
          <DropdownMenu defaultOpen={snoozing}>
            <DropdownMenuTrigger
              aria-label={`Snooze ${row.title}`}
              className="inline-flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-background/60 hover:text-foreground"
            >
              <AlarmClockIcon aria-hidden className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent aria-label="Snooze until" align="end" className="w-64">
              {SNOOZE.map((s) => (
                <DropdownMenuItem key={s.id} onClick={() => onSnooze?.(s.id)}>
                  <s.icon />
                  <span className="flex-1">{s.label}</span>
                  <span className="text-xs text-muted-foreground">
                    {s.time.replace("Tomorrow ", "")}
                  </span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <button
            type="button"
            aria-label={`Mark ${row.title} done`}
            onClick={onDone}
            className="inline-flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-background/60 hover:text-foreground"
          >
            <CheckIcon aria-hidden className="size-4" />
          </button>
        </div>
      </div>
    )

  return (
    <div className="relative overflow-hidden rounded-xl">
      <div
        className={cn(
          "absolute inset-y-0 left-0 flex flex-row-reverse",
          offset === 0 && "invisible",
        )}
        aria-hidden={!swiped}
      >
        <button
          type="button"
          tabIndex={swiped ? 0 : -1}
          onClick={() => setSheet(true)}
          className="flex w-14 flex-col items-center justify-center gap-0.5 bg-muted text-[11px] font-medium text-foreground"
        >
          <AlarmClockIcon aria-hidden className="size-4" />
          Snooze
        </button>
        <button
          type="button"
          tabIndex={swiped ? 0 : -1}
          onClick={onDone}
          className="flex w-14 flex-col items-center justify-center gap-0.5 bg-(--hub) text-[11px] font-medium text-background"
        >
          <CheckIcon aria-hidden className="size-4" />
          Done
        </button>
      </div>
      <button
        type="button"
        onPointerDown={(e) => {
          dragged.current = false
          start.current = { x: e.clientX, y: e.clientY, from: swiped ? SWIPE : 0 }
        }}
        onPointerMove={(e) => {
          const s = start.current
          if (!s) return
          const dx = e.clientX - s.x
          if (drag === null && Math.abs(dx) < 8) return
          if (drag === null && Math.abs(e.clientY - s.y) > Math.abs(dx)) {
            start.current = null
            return
          }
          e.currentTarget.setPointerCapture(e.pointerId)
          dragged.current = true
          setDrag(Math.max(0, Math.min(SWIPE, s.from + dx)))
        }}
        onPointerCancel={() => {
          setDrag(null)
          start.current = null
        }}
        onPointerUp={() => {
          if (drag !== null) onSwipe?.(drag > SWIPE / 2)
          setDrag(null)
          start.current = null
        }}
        onClick={(e) => {
          // A swipe's release is no tap; a tap on a swiped row only closes it.
          if (dragged.current || swiped) e.preventDefault()
          if (swiped && !dragged.current) {
            onSwipe?.(false)
          }
        }}
        style={{ transform: `translateX(${offset}px)` }}
        className={cn(
          "relative flex min-h-12 w-full touch-pan-y items-center gap-3 bg-sidebar px-3 text-left",
          drag === null &&
            "transition-transform duration-[var(--dur-medium1)] ease-[var(--ease-emphasized-decelerate)]",
        )}
      >
        {body}
      </button>
      {sheet && (
        <BottomSheet label="Snooze until" onClose={() => setSheet(false)}>
          <p className="px-2 pb-1 text-center text-base font-semibold">Snooze until</p>
          {SNOOZE.map((s) => (
            <SheetRow
              key={s.id}
              icon={s.icon}
              title={s.label}
              end={
                <span className="text-sm text-muted-foreground">
                  {s.time.replace("Tomorrow ", "")}
                </span>
              }
              onClick={() => {
                setSheet(false)
                onSnooze?.(s.id)
              }}
            />
          ))}
        </BottomSheet>
      )}
    </div>
  )
}

function LaterRowView({ row }: { row: LaterRow & { snoozed?: boolean } }) {
  const Icon = row.snoozed ? AlarmClockIcon : HistoryIcon
  return (
    <button
      type="button"
      className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left hover:bg-accent"
    >
      {row.bot ? (
        <FacedKind bot={row.bot as Bot} icon={Icon} />
      ) : (
        <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <Icon className="size-3.5" aria-hidden />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{row.title}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {row.time} · {row.line}
        </span>
      </span>
    </button>
  )
}

/** What an action did, with Undo, for five seconds; a still moment keeps it up. */
function UndoBar({
  words,
  onUndo,
  onGone,
  still,
}: {
  words: string
  onUndo: () => void
  onGone: () => void
  still?: boolean
}) {
  useEffect(() => {
    if (still) return
    const t = setTimeout(onGone, 5000)
    return () => clearTimeout(t)
  }, [still, onGone])
  return (
    <div
      role="status"
      className="sticky bottom-0 z-10 mt-1 flex min-h-11 items-center gap-2 rounded-full bg-foreground pr-1 pl-4 text-sm text-background shadow-lg"
    >
      <span className="flex-1 truncate">{words}</span>
      <button
        type="button"
        onClick={onUndo}
        className="inline-flex min-h-9 items-center rounded-full px-3 font-semibold hover:bg-background/15"
      >
        Undo
      </button>
    </div>
  )
}
