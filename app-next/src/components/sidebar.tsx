/**
 * The sidebar, rebuilt around one bot. The bot card on top opens Roster, so the sidebar never lists
 * bots and stays one length whether you have 3 or 30. Under it: search, the places with a live
 * line each, and this bot's threads by what you do next, scrolling under them. Workshop is pinned at
 * the foot, above you, and never scrolls away. A phone gets the same thing minus the five places
 * in the row under its composer.
 */
import {
  ChevronsUpDownIcon,
  HistoryIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  SearchIcon,
  SettingsIcon,
} from "lucide-react"
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"

import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"
import { THREE, botById, faceState, type Bot } from "./bots"
import { CoinFace } from "./coin-face"
import { ALL, AWAY, NO_LINES, TODAY, TONE_CLASS, type PlaceLine, type SideGroup } from "./menu-data"
import { PLACES, ROW_PLACES, shownPlaces, type Place } from "./places"
import { Segmented } from "./segmented"
import { CountBadge } from "./status-marks"
import {
  DONE_SHOWN,
  KIND_ICON,
  todayGroups,
  todayIsEmpty,
  type LaterRow,
  type Thread,
} from "./threads-data"
import { RailWorkshop, WorkshopPanel, type WorkshopProps } from "./workshop"

interface BotCardProps {
  bot: Bot
  others?: number
  superAgent?: boolean
  open?: boolean
  onClick?: () => void
}

export function BotCard({ bot, others = 0, superAgent, open, onClick }: BotCardProps) {
  const away = bot.presence === "offline"
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-expanded={!!open}
      onClick={onClick}
      aria-label={
        superAgent
          ? "Everyone. Switch bots"
          : `${bot.name}, ${away ? "offline" : "online"}. ${others ? `${others} other bots need you. ` : ""}Switch bots`
      }
      className={cn(
        "flex h-14 w-full items-center gap-3 rounded-2xl px-2 text-left hover:bg-accent",
        open && "bg-accent",
      )}
    >
      <span className="relative">
        <CoinFace
          coin={bot}
          state={faceState(bot)}
          size={44}
          members={superAgent ? THREE : undefined}
        />
        <CountBadge count={others} className="absolute -top-1 -right-1.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{superAgent ? "Everyone" : bot.name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {superAgent
            ? "Hermes, Scout and Courier together"
            : `${bot.host} · ${away ? "offline" : "online"}`}
        </span>
      </span>
      <ChevronsUpDownIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
    </button>
  )
}

/** Search in this bot's hub on a phone; anywhere, with Ctrl K, on a wider screen. */
export function SearchAnywhere({
  bot,
  phone,
  onClick,
}: {
  bot: Bot
  phone?: boolean
  onClick?: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-11 w-full items-center gap-2 rounded-full bg-muted px-3 text-sm text-muted-foreground hover:bg-accent"
    >
      <SearchIcon className="size-4" aria-hidden />
      <span className="min-w-0 flex-1 truncate text-left">
        {phone ? `Search ${bot.name}` : "Search or go anywhere"}
      </span>
      {!phone && (
        <kbd className="rounded-md bg-background px-1.5 font-mono text-[11px] whitespace-nowrap">
          Ctrl K
        </kbd>
      )}
    </button>
  )
}

export function PlaceList({
  current,
  lines = NO_LINES,
  places,
  onGo,
}: {
  /** The place open now; none while a Workshop screen is open. */
  current?: Place
  lines?: Record<Place, PlaceLine>
  /** The places built so far; every place when left out. */
  places?: Place[]
  onGo?: (p: Place) => void
}) {
  return (
    <nav aria-label="Places" className="flex flex-col gap-1">
      {shownPlaces(places).map(({ id, name, icon: Icon }) => {
        const on = id === current
        const L = lines[id]
        return (
          <button
            key={id}
            type="button"
            aria-current={on ? "page" : undefined}
            onClick={() => onGo?.(id)}
            className={cn(
              "relative isolate flex h-11 items-center gap-3 rounded-xl px-3 text-left text-sm",
              on ? "font-semibold text-(--hub-fg)" : "font-medium hover:bg-accent",
            )}
          >
            {on && (
              <span
                data-side-active
                aria-hidden
                className="absolute inset-0 -z-10 rounded-xl bg-(--hub-soft)"
              />
            )}
            <span className="relative">
              <Icon className="size-[18px]" aria-hidden />
              {L.ring && (
                <span
                  aria-hidden
                  className="absolute -inset-1.5 rounded-full border-2 border-(--hub)/30 border-t-(--hub) motion-safe:animate-spin motion-safe:[animation-duration:2s]"
                />
              )}
            </span>
            <span className="flex-1">{name}</span>
            {L.dot && <span aria-hidden className="size-2 rounded-full bg-info" />}
            {L.line && (
              <span
                className={cn(
                  "text-xs font-medium whitespace-nowrap",
                  TONE_CLASS[L.tone ?? "muted"],
                )}
              >
                {L.line}
              </span>
            )}
          </button>
        )
      })}
    </nav>
  )
}

/**
 * Today and All as a real two-list slide, but only while it runs: the incoming list is mounted
 * offscreen for the 300ms slide, then the outgoing one is dropped and the sidebar rests with one
 * list. The wrapper follows the visible list's height so a shorter list never leaves the other's
 * empty space under it. The moving-in pane is inert until it is the one landing.
 */
const THREAD_SLIDE_MS = 300

export function ThreadSlide({
  view,
  today,
  all,
}: {
  view: "today" | "all"
  today: ReactNode
  all: ReactNode
}) {
  const todayRef = useRef<HTMLDivElement>(null)
  const allRef = useRef<HTMLDivElement>(null)
  const [heights, setHeights] = useState({ today: 0, all: 0 })
  const [shown, setShown] = useState<"today" | "all">(view)
  const [pair, setPair] = useState<{ from: "today" | "all"; to: "today" | "all" } | null>(null)
  const [sliding, setSliding] = useState(false)
  // Swapping the two-pane track for the resting single pane must not animate: the outgoing pane is
  // unmounted at the transform's landing position, so the reset is a snap under the new list.
  const land = () => {
    if (!pair) return
    setShown(pair.to)
    setPair(null)
    setSliding(false)
  }

  const measure = () => {
    setHeights((prev) => {
      const next = { ...prev }
      if (todayRef.current) next.today = todayRef.current.offsetHeight
      if (allRef.current) next.all = allRef.current.offsetHeight
      return prev.today === next.today && prev.all === next.all ? prev : next
    })
  }
  // Rows can arrive after the first paint (and "Show more" changes them later), so measure when the
  // pane pair or view changes, and let the observer catch later content height changes. Measuring on
  // every render would force layout again halfway through the slide, when the sliding state flips.
  useLayoutEffect(measure, [pair, shown])
  useLayoutEffect(() => {
    const panes = [todayRef.current, allRef.current].filter(Boolean)
    const observer = new ResizeObserver(measure)
    for (const pane of panes) if (pane) observer.observe(pane)
    return () => observer.disconnect()
  }, [pair, shown])

  // Start a slide when the local view changes; a change that lands mid-slide waits for the next
  // one rather than cutting the current transition short.
  useEffect(() => {
    if (!pair && view !== shown) setPair({ from: shown, to: view })
  }, [view, shown, pair])
  // The pair is painted at its start position first, then the transform target changes on the next
  // frame so the track actually transitions instead of jumping.
  useEffect(() => {
    if (!pair) return
    setSliding(false)
    let inner = 0
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setSliding(true))
    })
    return () => {
      cancelAnimationFrame(outer)
      if (inner) cancelAnimationFrame(inner)
    }
  }, [pair])

  // The transform's `transitionend` lands the pair; this timer only covers a browser that never
  // fires it (or reduced motion's disabled transition).
  useEffect(() => {
    if (!pair || !sliding) return
    const timer = setTimeout(land, THREAD_SLIDE_MS + 80)
    return () => clearTimeout(timer)
  }, [pair, sliding])

  const forward = pair ? pair.to === "all" && pair.from === "today" : true
  const panes = pair ? (forward ? [pair.from, pair.to] : [pair.to, pair.from]) : [shown]
  const active = pair ? (sliding ? pair.to : pair.from) : shown
  const heightView = pair ? (sliding ? pair.to : pair.from) : shown
  const transform = pair
    ? forward
      ? sliding
        ? "translateX(-50%)"
        : "translateX(0)"
      : sliding
        ? "translateX(0)"
        : "translateX(-50%)"
    : "translateX(0)"
  // Swapping the two-pane track for the resting single pane must not animate: the outgoing pane is
  // unmounted at the transform's landing position, so the reset is a snap under the new list.
  return (
    <div
      data-thread-track
      className="relative shrink-0 overflow-hidden transition-[height] duration-[var(--dur-short4)] ease-[var(--ease-standard)] motion-reduce:transition-none"
      style={{ height: heights[heightView] ? `${heights[heightView]}px` : undefined }}
    >
      <div
        className="absolute top-0 left-0 flex w-[200%] items-start transition-transform duration-[var(--dur-medium2)] ease-linear motion-reduce:transition-none"
        style={{ transform, transition: sliding ? undefined : "none" }}
        onTransitionEnd={(event) => {
          if (event.target !== event.currentTarget || event.propertyName !== "transform") return
          land()
        }}
      >
        {panes.map((pane) => (
          <div
            key={pane}
            ref={pane === "today" ? todayRef : allRef}
            data-thread-pane={pane}
            aria-hidden={pane !== active ? true : undefined}
            inert={pane !== active ? true : undefined}
            className="w-1/2 shrink-0"
          >
            {pane === "today" ? today : all}
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * Today or All threads: the one switch both the Threads list and the sidebar draw, so its height,
 * gutter and sliding pill stay in step.
 */
export function ViewSwitch({
  view,
  onView,
}: {
  view: "today" | "all"
  onView?: (v: "today" | "all") => void
}) {
  const pick = (next: "today" | "all") => {
    if (next === view) return
    onView?.(next)
  }
  return (
    <Segmented
      label="Which threads"
      options={[
        { value: "today", label: "Today" },
        { value: "all", label: "All threads" },
      ]}
      value={view}
      onChange={pick}
      className="shrink-0"
    />
  )
}

export function ThreadGroups({
  groups,
  superAgent,
}: {
  groups: SideGroup[]
  superAgent?: boolean
}) {
  const [seenGroups, setSeenGroups] = useState(groups)
  const [allDone, setAllDone] = useState(false)
  if (seenGroups !== groups) {
    setSeenGroups(groups)
    setAllDone(false)
  }
  return (
    <div className="flex flex-col gap-2">
      {groups.map((g) => {
        const rows = g.name === "Done" && !allDone ? g.rows.slice(0, DONE_SHOWN) : g.rows
        return (
          <section key={g.name} aria-label={g.name} className="flex flex-col gap-1">
            <h3
              className={cn(
                "flex justify-between px-3 pt-2 pb-1 text-[13px] font-semibold",
                g.urgent ? "text-info" : "text-muted-foreground",
              )}
            >
              {g.name}
              {g.note && <span className="font-normal">{g.note}</span>}
            </h3>
            {rows.map((r) => (
              <button
                key={r.title}
                type="button"
                className={cn(
                  "flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left hover:bg-accent",
                  r.done && "opacity-60",
                )}
              >
                {superAgent && r.bot ? (
                  <CoinFace coin={botById(r.bot)} size={28} />
                ) : (
                  <span
                    className={cn(
                      "inline-flex size-7 shrink-0 items-center justify-center rounded-lg",
                      r.tone === "info"
                        ? "bg-info/12 text-info"
                        : r.working
                          ? "bg-(--hub-soft) text-(--hub-fg)"
                          : "bg-muted text-muted-foreground",
                    )}
                  >
                    <r.icon className="size-3.5" aria-hidden />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{r.title}</span>
                  <span className={cn("block truncate text-xs", TONE_CLASS[r.tone ?? "muted"])}>
                    {r.line}
                  </span>
                </span>
                {r.working && <Spinner aria-label="Working" className="shrink-0 text-(--hub)" />}
              </button>
            ))}
            {g.name === "Done" && g.rows.length > DONE_SHOWN && (
              <button
                type="button"
                aria-expanded={allDone}
                onClick={() => setAllDone(!allDone)}
                className="mx-3 flex min-h-11 items-center justify-center rounded-full text-sm font-medium whitespace-nowrap text-muted-foreground hover:bg-accent"
              >
                {allDone ? "Show less" : "Show more"}
              </button>
            )}
          </section>
        )
      })}
    </div>
  )
}

/**
 * A bot's real threads under the places: Today's waits, runs and finished rows, or All's pins and
 * newest rows. Each opens its thread; the one open now is marked.
 */
export function ThreadSideList({
  rows,
  view,
  current,
  later = [],
  onOpen,
  onLater,
}: {
  rows: Thread[]
  view: "today" | "all"
  current?: string
  /** Today's routines still to run, listed under what is moving. */
  later?: LaterRow[]
  onOpen: (t: Thread) => void
  onLater?: (r: LaterRow) => void
}) {
  const { live, need, working, idle, done } = todayGroups(rows)
  const [seenView, setSeenView] = useState(view)
  const [allDone, setAllDone] = useState(false)
  if (seenView !== view) {
    setSeenView(view)
    setAllDone(false)
  }
  // Each group's place in the list: Later, drawn on its own, sits between Idle and Done.
  const groups: { id: string; name: string; urgent?: boolean; note?: string; rows: Thread[] }[] =
    view === "today"
      ? [
          { id: "need", name: "Needs you", urgent: true, rows: need },
          {
            id: "working",
            name: "Working",
            note: `${working.length}`,
            rows: working,
          },
          { id: "idle", name: "Idle", note: `${idle.length}`, rows: idle },
          {
            id: "done",
            name: "Done",
            note: `${done.length}`,
            rows: allDone ? done : done.slice(0, DONE_SHOWN),
          },
        ]
      : [
          { id: "pinned", name: "Pinned", rows: live.filter((r) => r.pinned) },
          { id: "recent", name: "Recent", rows: live.filter((r) => !r.pinned).slice(0, 40) },
        ]
  const shown = groups.filter((g) => g.rows.length)
  const laterShown = view === "today" ? later : []
  if (!shown.length && !laterShown.length)
    return <p className="px-3 py-2 text-sm text-muted-foreground">Nothing here yet</p>
  return (
    <div className="flex flex-col gap-2">
      {shown.map((g) => (
        <section
          key={g.id}
          aria-label={g.name}
          className="flex flex-col gap-1"
          style={{ order: g.id === "done" ? 2 : 0 }}
        >
          <h3
            className={cn(
              "flex justify-between px-3 pt-2 pb-1 text-[13px] font-semibold",
              g.urgent ? "text-info-ink" : "text-muted-foreground",
            )}
          >
            {g.name}
            {g.note && <span className="font-normal">{g.note}</span>}
          </h3>
          {g.rows.map((r) => {
            const waiting = r.state === "waiting"
            const working = r.state === "working"
            const Icon = KIND_ICON[r.kind]
            return (
              <button
                key={r.id}
                type="button"
                aria-current={r.id === current ? "page" : undefined}
                onClick={() => onOpen(r)}
                className={cn(
                  "flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left hover:bg-accent",
                  r.id === current && "bg-accent",
                )}
              >
                <span
                  className={cn(
                    "inline-flex size-7 shrink-0 items-center justify-center rounded-lg",
                    waiting
                      ? "bg-info/12 text-info-ink"
                      : working
                        ? "bg-(--hub-soft) text-(--hub-fg)"
                        : "bg-muted text-muted-foreground",
                  )}
                >
                  <Icon className="size-3.5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      "block truncate text-sm",
                      r.unread ? "font-semibold" : "font-medium",
                    )}
                  >
                    {r.title}
                  </span>
                  <span
                    className={cn(
                      "block truncate text-xs",
                      waiting ? "text-info-ink" : "text-muted-foreground",
                    )}
                  >
                    {(waiting && r.reason) || r.line || r.when}
                  </span>
                </span>
                {working && <Spinner aria-label="Working" className="shrink-0 text-(--hub)" />}
                {!working && r.unread && (
                  <span aria-label="Unread" className="size-2 shrink-0 rounded-full bg-info" />
                )}
              </button>
            )
          })}
          {g.id === "done" && done.length > DONE_SHOWN && (
            <button
              type="button"
              aria-expanded={allDone}
              onClick={() => setAllDone(!allDone)}
              className="mx-3 flex min-h-11 items-center justify-center rounded-full text-sm font-medium whitespace-nowrap text-muted-foreground hover:bg-accent"
            >
              {allDone ? "Show less" : "Show more"}
            </button>
          )}
        </section>
      ))}
      {laterShown.length > 0 && (
        <section aria-label="Later" className="flex flex-col gap-1" style={{ order: 1 }}>
          <h3 className="flex justify-between px-3 pt-2 pb-1 text-[13px] font-semibold text-muted-foreground">
            Later
            <span className="font-normal">{laterShown[0].time}</span>
          </h3>
          {laterShown.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onLater?.(r)}
              className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left hover:bg-accent"
            >
              <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <HistoryIcon className="size-3.5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{r.title}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {r.time} · {r.line}
                </span>
              </span>
            </button>
          ))}
        </section>
      )}
    </div>
  )
}

/**
 * Today or All threads with the list under it: one part for the docked sidebar and the phone
 * drawer, so the switch, its empty-day rule and the rows stay in step.
 */
export function SidebarThreads({
  rows,
  later,
  current,
  onOpen,
  onLater,
}: {
  rows: Thread[]
  /** Today's routines still to run, listed under what is moving. */
  later?: LaterRow[]
  current?: string
  onOpen: (t: Thread) => void
  onLater?: (r: LaterRow) => void
}) {
  const [view, setView] = useState<"today" | "all">("today")
  // With nothing for today, the sidebar shows All and leaves the switch out, as Threads does.
  const todayEmpty = todayIsEmpty(rows, later ?? [])
  const shownView = todayEmpty ? "all" : view
  return (
    <>
      {!todayEmpty && <ViewSwitch view={shownView} onView={setView} />}
      <ThreadSlide
        view={shownView}
        today={
          <ThreadSideList
            rows={rows}
            later={later}
            view="today"
            current={current}
            onOpen={onOpen}
            onLater={onLater}
          />
        }
        all={
          <ThreadSideList
            rows={rows}
            later={later}
            view="all"
            current={current}
            onOpen={onOpen}
            onLater={onLater}
          />
        }
      />
    </>
  )
}

/**
 * The desktop's 320 px sidebar. Whatever a screen lists in it scrolls, top to bottom; Workshop stays
 * pinned under it, then you and the collapse button. The menu, every place and every Workshop screen
 * draw it the same way, and a Workshop screen marks its own tile.
 */
export function SidebarFrame({
  children,
  workshop,
  you,
  onCollapse,
}: {
  children: ReactNode
  /** The Workshop screen this is, if any; `false` while no Workshop screen is built. */
  workshop?: WorkshopProps | false
  /** Drawn in place of the you row's stand-in. */
  you?: ReactNode
  onCollapse?: () => void
}) {
  return (
    <aside
      aria-label="Sidebar"
      className="relative flex h-full w-80 shrink-0 flex-col border-r border-border bg-sidebar"
    >
      <div className="m-side flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 [scrollbar-gutter:stable]">
        {children}
      </div>
      <SidebarFoot workshop={workshop} you={you} collapse onCollapse={onCollapse} />
    </aside>
  )
}

/**
 * The docked sidebar a bot's places draw beside their column: the bot card (and Roster under it, when
 * the screen opens it there), search, the places, then Today or All. The hub and the menu board
 * draw this one sidebar, so the two cannot drift.
 */
export function DockedSidebar({
  bot,
  others,
  superAgent,
  open,
  onCard,
  roster,
  place,
  lines,
  onGo,
  view: firstView = "today",
}: {
  bot: Bot
  others?: number
  superAgent?: boolean
  /** Whether Roster is open from the card. */
  open?: boolean
  onCard?: () => void
  /** Roster, when the screen opens it inside the sidebar under the card. */
  roster?: ReactNode
  place?: Place
  lines: Record<Place, PlaceLine>
  onGo?: (p: Place) => void
  /** The list it starts on. */
  view?: "today" | "all"
}) {
  const [view, setView] = useState(firstView)
  // A bot that's away has only its last day to show, whichever list is picked.
  const away = bot.presence === "offline"
  const groupsFor = (which: "today" | "all") => (away ? AWAY : which === "all" ? ALL : TODAY)
  return (
    <SidebarFrame>
      <BotCard bot={bot} others={others} superAgent={superAgent} open={open} onClick={onCard} />
      {roster}
      <SearchAnywhere bot={bot} />
      <PlaceList current={place} lines={lines} onGo={onGo} />
      <ViewSwitch view={view} onView={setView} />
      <ThreadSlide
        view={view}
        today={<ThreadGroups groups={groupsFor("today")} superAgent={superAgent} />}
        all={<ThreadGroups groups={groupsFor("all")} superAgent={superAgent} />}
      />
    </SidebarFrame>
  )
}

/** Workshop and you, the foot the sidebar and the phone's menu share. */
export function SidebarFoot({
  workshop,
  you,
  collapse,
  onCollapse,
}: {
  workshop?: WorkshopProps | false
  you?: ReactNode
  collapse?: boolean
  onCollapse?: () => void
}) {
  return (
    <div className="shrink-0">
      {workshop !== false && <WorkshopPanel {...workshop} className="mx-3 mb-2" />}
      <div className="border-t border-border px-1 py-2">
        {you ?? <YouRow collapse={collapse} onCollapse={onCollapse} />}
      </div>
    </div>
  )
}

/** You, at the bottom: your account, Settings, and on a wide screen the button that folds the sidebar. */
export function YouRow({
  name = "You",
  line,
  action,
  onSettings,
  collapse,
  onCollapse,
}: {
  name?: string
  /** A second line under the name, as "Signed in". */
  line?: string
  /** Drawn in place of the Settings button. */
  action?: ReactNode
  onSettings?: () => void
  collapse?: boolean
  onCollapse?: () => void
}) {
  return (
    <div className="flex items-center gap-2 px-2">
      <span
        aria-hidden
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold"
      >
        {name.charAt(0).toUpperCase()}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{name}</span>
        {line && <span className="block truncate text-xs text-muted-foreground">{line}</span>}
      </span>
      {action ?? (
        <button
          type="button"
          aria-label="Settings"
          onClick={onSettings}
          className="inline-flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
        >
          <SettingsIcon className="size-5" />
        </button>
      )}
      {collapse && (
        <button
          type="button"
          aria-label="Collapse the sidebar"
          onClick={onCollapse}
          className="inline-flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
        >
          <PanelLeftCloseIcon className="size-5" />
        </button>
      )}
    </div>
  )
}

/**
 * The tablet's 80 px rail: the face, then the row's five places named under their icons. At its foot, Workshop's
 * square, which opens the four as a menu, and the button that opens the full sidebar.
 */
export function Rail({
  bot,
  current,
  lines = NO_LINES,
  places,
  onGo,
  onExpand,
  peek,
  face,
  onFace,
  faceOpen,
  workshop,
  workshopOpen,
}: {
  bot: Bot
  current?: Place
  lines?: Record<Place, PlaceLine>
  /** The places built so far; every place when left out. */
  places?: Place[]
  onGo?: (p: Place) => void
  /** Opens the full sidebar. */
  onExpand?: () => void
  peek?: Place
  /** Drawn in place of the bot's face, as a super agent's joined Coin is. */
  face?: ReactNode
  /** Makes the face a button, as the desktop's bot card is: a click opens Roster beside the rail. */
  onFace?: () => void
  faceOpen?: boolean
  /** The Workshop screen this is, if any, and its live lines; `false` while none is built. */
  workshop?: WorkshopProps | false
  /** Draws Workshop's menu open. */
  workshopOpen?: boolean
}) {
  const drawn = face ?? <CoinFace coin={bot} state={faceState(bot)} size={44} label={bot.name} />
  return (
    <nav
      aria-label="Places"
      className="relative flex h-full w-20 flex-col items-center gap-2 border-r border-border bg-sidebar py-3"
    >
      {onFace ? (
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={!!faceOpen}
          aria-label={`${bot.name}. Switch bots`}
          onClick={onFace}
          className={cn("mb-2 rounded-full", faceOpen && "ring-2 ring-(--hub)")}
        >
          {drawn}
        </button>
      ) : (
        <span className="mb-2">{drawn}</span>
      )}
      {shownPlaces(places)
        .filter((p) => ROW_PLACES.includes(p.id))
        .map(({ id, name, icon: Icon }) => {
          const on = id === current
          return (
            <button
              key={id}
              type="button"
              aria-current={on ? "page" : undefined}
              onClick={() => onGo?.(id)}
              className={cn(
                "relative flex h-14 w-16 flex-col items-center justify-center gap-1 rounded-2xl text-[11px]",
                on
                  ? "bg-(--hub-soft) font-semibold text-(--hub-fg)"
                  : "font-medium text-muted-foreground hover:bg-accent",
              )}
            >
              <Icon className="size-5" aria-hidden />
              {name}
              {lines[id].dot && (
                <span aria-hidden className="absolute top-2 right-3 size-2 rounded-full bg-info" />
              )}
            </button>
          )
        })}
      <div className="mt-auto flex flex-col items-center gap-1">
        {workshop !== false && <RailWorkshop {...workshop} defaultOpen={workshopOpen} />}
        <button
          type="button"
          aria-label="Open the sidebar"
          onClick={onExpand}
          className="inline-flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
        >
          <PanelLeftOpenIcon aria-hidden className="size-5" />
        </button>
      </div>
      {peek && (
        <Peek
          place={peek}
          line={lines[peek]}
          top={78 + PLACES.findIndex((p) => p.id === peek) * 64 - 4}
        />
      )}
    </nav>
  )
}

const PEEK_ROWS: Record<Place, string[]> = {
  chat: ["Thursday plumber", "Morning check-in"],
  threads: [
    "Heat pump quotes, needs you",
    "Fix the router’s DNS, step 3 of 5",
    "Smoother drawer in Gots, checks running",
  ],
  canvas: ["Family calendar", "Energy use", "Holiday packing"],
  research: ["Best e-bike for city trips, reading 14 sources"],
  meetings: ["Weekly team sync, 3 to-dos for you", "Tap Record to start"],
  shelf: ["Local-first software, 42 min read", "Designing tools an agent can use"],
}

function Peek({ place, line, top }: { place: Place; line: PlaceLine; top: number }) {
  const name = PLACES.find((p) => p.id === place)?.name
  return (
    <div
      role="tooltip"
      className="absolute left-[88px] z-10 w-64 rounded-2xl bg-popover p-3 shadow-lg ring-1 ring-border"
      style={{ top }}
    >
      <p className="flex justify-between text-sm font-semibold">
        {name}
        {line.line && (
          <span
            className={cn(
              "text-xs font-medium whitespace-nowrap",
              TONE_CLASS[line.tone ?? "muted"],
            )}
          >
            {line.line}
          </span>
        )}
      </p>
      <ul className="mt-2 flex flex-col gap-1.5 text-sm text-muted-foreground">
        {PEEK_ROWS[place].map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </div>
  )
}
