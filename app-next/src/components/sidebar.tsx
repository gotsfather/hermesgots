/**
 * The sidebar, rebuilt around one bot. The bot card on top opens Roster, so the sidebar never lists
 * bots and stays one length whether you have 3 or 30. Under it: the places with a live line each,
 * and this bot's threads by what you do next, scrolling under them. Workshop is pinned at the foot,
 * above Settings, Search and the plus, and never scrolls away. A phone gets the same thing minus the five places
 * in the row under its composer.
 */
import {
  ChevronsUpDownIcon,
  CodeXmlIcon,
  HistoryIcon,
  MessageSquarePlusIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  SlidersHorizontalIcon,
} from "lucide-react"
import { Fragment, useRef, useState, type ReactNode } from "react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"
import { THREE, botById, faceState, type Bot } from "./bots"
import { CoinFace } from "./coin-face"
import { Presence } from "./presence"
import { useDevice } from "./responsive"
import { BottomSheet, SheetRow } from "./sheets"
import {
  AWAY,
  NO_LINES,
  TODAY,
  TONE_CLASS,
  type PlaceLine,
  type SideGroup,
} from "./menu-data"
import {
  DEFAULT_HOME_ROW,
  PLACES,
  hubPlace,
  type HubPlaceId,
  type Place,
} from "./places"
import { CountBadge } from "./status-marks"
import {
  DONE_SHOWN,
  KIND_ICON,
  todayGroups,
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
          : `${bot.name}, ${away ? "offline" : "online"}. ${others ? `${others} other ${others === 1 ? "bot needs you or has news" : "bots need you or have news"}. ` : ""}Switch bots`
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
            : `${bot.host} · ${bot.news ? `${bot.news} unread` : away ? "offline" : "online"}`}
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
  label,
  onClick,
}: {
  bot?: Bot
  phone?: boolean
  /** Its words where the field is short, as in the sidebar's foot: "Search", with no shortcut. */
  label?: string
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
        {label ?? (phone && bot ? `Search ${bot.name}` : "Search or go anywhere")}
      </span>
      {!phone && !label && (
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
  places = DEFAULT_HOME_ROW,
  onGo,
  onEditPlaces,
  editingPlaces,
  onResetPlaces,
  canResetPlaces,
  overflow,
}: {
  /** The place open now; none while a place in the sidebar row draws its own page. */
  current?: HubPlaceId
  lines?: Partial<Record<HubPlaceId, PlaceLine>>
  /** The page row's places, in their arranged order; the table's first five when left out. */
  places?: readonly HubPlaceId[]
  onGo?: (p: HubPlaceId) => void
  onEditPlaces?: () => void
  editingPlaces?: boolean
  onResetPlaces?: () => void
  canResetPlaces?: boolean
  overflow?: ReactNode
}) {
  const editButton = useRef<HTMLButtonElement>(null)
  const finishEdit = () => {
    onEditPlaces?.()
    requestAnimationFrame(() => editButton.current?.focus())
  }
  return (
    <nav
      aria-label="Places"
      className="flex flex-col gap-1"
      onKeyDown={editingPlaces ? (e) => {
        if (e.key !== "Escape") return
        e.preventDefault()
        e.stopPropagation()
        finishEdit()
      } : undefined}
    >
      {(onEditPlaces || overflow) && (
        <div className="flex min-h-11 items-center justify-between gap-2 pl-3">
          <h2 className="text-xs font-semibold text-muted-foreground">Places</h2>
          {onEditPlaces &&
            (editingPlaces ? (
              <div className="flex items-center gap-1.5">
                {onResetPlaces && (
                  <button
                    type="button"
                    disabled={!canResetPlaces}
                    onClick={onResetPlaces}
                    aria-label="Reset places to default"
                    className="min-h-11 rounded-full px-3 text-xs font-medium whitespace-nowrap text-muted-foreground hover:bg-accent disabled:pointer-events-none disabled:opacity-40"
                  >
                    Reset
                  </button>
                )}
                <button
                  type="button"
                  onClick={finishEdit}
                  className="min-h-11 rounded-full bg-(--hub-soft) px-3.5 text-xs font-semibold whitespace-nowrap text-(--hub-fg)"
                >
                  Done
                </button>
              </div>
            ) : (
              <button
                type="button"
                ref={editButton}
                aria-label="Edit places"
                onClick={onEditPlaces}
                className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-accent"
              >
                <SlidersHorizontalIcon className="size-4" aria-hidden />
              </button>
            ))}
        </div>
      )}
      {places.map((id) => {
        const { name, icon: Icon } = hubPlace(id)
        const on = id === current
        const L = lines[id] ?? NO_LINES[id]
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
      {overflow}
    </nav>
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
 * A bot's real threads under the places, as the sidebar draws them: Pinned first, then Today's
 * waits, runs and finished rows, with Done's five most recent behind Show more. Each opens its
 * thread; the one open now is marked.
 */
export function ThreadSideList({
  rows,
  current,
  later = [],
  onOpen,
  onLater,
}: {
  rows: Thread[]
  current?: string
  /** Today's routines still to run, listed under what is moving. */
  later?: LaterRow[]
  onOpen: (t: Thread) => void
  /** A routine still to run: opens that routine's own page. */
  onLater?: (r: LaterRow) => void
}) {
  // A pinned thread stands in its own group: the day's groups leave it out, so no thread is drawn twice.
  const unpinned = rows.filter((r) => !r.pinned)
  const { need, working, idle, done } = todayGroups(unpinned)
  const pinnedRows = rows.filter((r) => r.pinned)
  const [allDone, setAllDone] = useState(false)
  // Each group's place in the list: Pinned first, then Later between Idle and Done.
  const groups: { id: string; name: string; urgent?: boolean; note?: string; rows: Thread[] }[] = [
    { id: "pinned", name: "Pinned", rows: pinnedRows },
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
  const shown = groups.filter((g) => g.rows.length)
  const laterShown = later
  if (!shown.length && !laterShown.length)
    return (
      <div className="flex flex-col gap-2">
        <h3 className="px-3 pt-3 pb-1 text-[13px] font-semibold text-foreground">Today</h3>
        <p className="px-3 py-2 text-sm text-muted-foreground">Nothing here yet</p>
      </div>
    )
  const pinned = shown.filter((g) => g.id === "pinned")
  return (
    <div className="flex flex-col gap-2">
      {shown.map((g, at) => (
        <Fragment key={g.id}>
          {at === pinned.length && (
            <h3 className="px-3 pt-3 pb-1 text-[13px] font-semibold text-foreground">Today</h3>
          )}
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
        </Fragment>
      ))}
      {shown.every((g) => g.id === "pinned") && (
        <h3 className="px-3 pt-3 pb-1 text-[13px] font-semibold text-foreground">Today</h3>
      )}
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
 * The sidebar's threads: Pinned, then Today's groups. One part for the docked sidebar and the phone
 * drawer, so the list stays in step.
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
  return (
    <div className="flex flex-col gap-2">
      <ThreadSideList
        rows={rows}
        later={later}
        current={current}
        onOpen={onOpen}
        onLater={onLater}
      />
    </div>
  )
}

/**
 * The desktop's 320 px sidebar. Whatever a screen lists in it scrolls, top to bottom; Workshop stays
 * pinned under it, then New chat and Settings. The menu, every place and every Workshop screen draw
 * it the same way, and a Workshop screen marks its own tile.
 */
export function SidebarFrame({
  children,
  workshop,
  onNewThread,
  onNewCode,
  onSettings,
  onSearch,
}: {
  children: ReactNode
  /** The Workshop screen this is, if any; `false` while no Workshop screen is built. */
  workshop?: WorkshopProps | false
  onNewThread?: () => void
  onNewCode?: () => void
  onSettings?: () => void
  onSearch?: () => void
}) {
  return (
    <aside
      aria-label="Sidebar"
      className="relative flex h-full w-80 shrink-0 flex-col border-r border-border bg-sidebar"
    >
      <div className="m-side flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 [scrollbar-gutter:stable]">
        {children}
      </div>
      <SidebarFoot
        workshop={workshop}
        onNewThread={onNewThread}
        onNewCode={onNewCode}
        onSettings={onSettings}
        onSearch={onSearch}
      />
    </aside>
  )
}

/**
 * The docked sidebar a bot's places draw beside their column: the bot card (and Roster under it, when
 * the screen opens it there), the places, then Pinned and Today. The hub and the menu board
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
}: {
  bot: Bot
  others?: number
  superAgent?: boolean
  /** Whether Roster is open from the card. */
  open?: boolean
  onCard?: () => void
  /** Roster, when the screen opens it inside the sidebar under the card. */
  roster?: ReactNode
  place?: HubPlaceId
  lines: Partial<Record<HubPlaceId, PlaceLine>>
  onGo?: (p: HubPlaceId) => void
}) {
  // A bot that's away has only its last day to show.
  const away = bot.presence === "offline"
  return (
    <SidebarFrame>
      <BotCard bot={bot} others={others} superAgent={superAgent} open={open} onClick={onCard} />
      {roster}
      <PlaceList current={place} lines={lines} onGo={onGo} />
      <ThreadGroups groups={away ? AWAY : TODAY} superAgent={superAgent} />
    </SidebarFrame>
  )
}

/**
 * The foot the sidebar and the phone's menu share: this bot's Workshop tiles above a hairline, then
 * one row — Settings on the left, Search in the middle, and a plus that opens the two starts on the
 * right.
 */
export function SidebarFoot({
  workshop,
  onNewThread,
  onNewCode,
  onSettings,
  onSearch,
}: {
  workshop?: WorkshopProps | false
  /** Starts a new side thread with this bot. */
  onNewThread?: () => void
  /** Opens the picker that starts a code session. */
  onNewCode?: () => void
  onSettings?: () => void
  onSearch?: () => void
}) {
  return (
    <div className="relative shrink-0">
      {workshop !== false && <WorkshopPanel {...workshop} className="mx-3 mb-2" />}
      <div className="relative border-t border-border px-3 py-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Settings"
            onClick={onSettings}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
          >
            <SettingsIcon className="size-5" aria-hidden />
          </button>
          <div className="min-w-0 flex-1">
            <SearchAnywhere label="Search" onClick={onSearch} />
          </div>
          <NewChatButton onNewThread={onNewThread} onNewCode={onNewCode} />
        </div>
      </div>
    </div>
  )
}

/** New starts: a phone bottom sheet, or an upward menu beside the wide sidebar or rail. */
export function NewChatButton({
  onNewThread,
  onNewCode,
}: {
  onNewThread?: () => void
  onNewCode?: () => void
}) {
  const device = useDevice()
  const [open, setOpen] = useState(false)
  if (device === "phone") return (
    <>
      <button
        type="button"
        aria-label="New thread or code session"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-(--hub-soft) text-(--hub-fg) hover:opacity-90"
      >
        <PlusIcon className="size-5" aria-hidden />
      </button>
      <Presence>
        {open && (
          <BottomSheet label="New" onClose={() => setOpen(false)}>
            <SheetRow icon={MessageSquarePlusIcon} title="New thread" onClick={() => { setOpen(false); onNewThread?.() }} />
            <SheetRow icon={CodeXmlIcon} title="New code session" onClick={() => { setOpen(false); onNewCode?.() }} />
          </BottomSheet>
        )}
      </Presence>
    </>
  )
  if (device === "tablet")
    return (
      <>
        {open && (
          <button
            type="button"
            aria-label="Close the menu"
            tabIndex={-1}
            onClick={() => setOpen(false)}
            className="absolute inset-y-0 left-0 z-20 w-[100vw] cursor-default"
          />
        )}
        <div className="relative">
          <button
            type="button"
            aria-label="New thread or code session"
            aria-haspopup="menu"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-(--hub-soft) text-(--hub-fg) hover:opacity-90"
          >
            <PlusIcon className="size-5" aria-hidden />
          </button>
          {open && (
            <div
              role="menu"
              aria-label="New"
              className="absolute bottom-0 left-[72px] z-30 w-[260px] rounded-2xl bg-popover p-1.5 shadow-xl ring-1 ring-border"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  onNewThread?.()
                }}
                className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium hover:bg-accent"
              >
                <MessageSquarePlusIcon className="size-4 shrink-0 text-(--hub-fg)" aria-hidden />
                New thread
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  onNewCode?.()
                }}
                className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium hover:bg-accent"
              >
                <CodeXmlIcon className="size-4 shrink-0 text-info" aria-hidden />
                New code session
              </button>
            </div>
          )}
        </div>
      </>
    )
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="New thread or code session"
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-(--hub-soft) text-(--hub-fg) hover:opacity-90 data-[popup-open]:opacity-90"
      >
        <PlusIcon className="size-5" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent aria-label="New" side="top" align="end" sideOffset={6} className="p-1.5">
        <DropdownMenuItem
          onClick={() => onNewThread?.()}
          className="h-11 gap-3 rounded-xl px-3 text-sm font-medium"
        >
          <MessageSquarePlusIcon className="size-4 shrink-0 text-(--hub-fg)" aria-hidden />
          New thread
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => onNewCode?.()}
          className="h-11 gap-3 rounded-xl px-3 text-sm font-medium"
        >
          <CodeXmlIcon className="size-4 shrink-0 text-info" aria-hidden />
          New code session
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * The tablet's 80 px rail: the face, then the row's five places named under their icons. At its foot, Workshop's
 * square, which opens the five as a menu, and the button that opens the full sidebar.
 */
export function Rail({
  bot,
  current,
  lines = NO_LINES,
  places = DEFAULT_HOME_ROW,
  onGo,
  onEditPlaces,
  overflow,
  peek,
  face,
  onFace,
  faceOpen,
  workshop,
  workshopOpen,
  onNewThread,
  onNewCode,
  onSettings,
  onSearch,
}: {
  bot: Bot
  current?: HubPlaceId
  lines?: Partial<Record<HubPlaceId, PlaceLine>>
  /** The page row's places, in their arranged order; the table's first five when left out. */
  places?: readonly HubPlaceId[]
  onGo?: (p: HubPlaceId) => void
  onEditPlaces?: () => void
  overflow?: ReactNode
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
  onNewThread?: () => void
  onNewCode?: () => void
  onSettings?: () => void
  onSearch?: () => void
}) {
  const drawn = face ?? <CoinFace coin={bot} state={faceState(bot)} size={44} label={bot.name} />
  const unified = Boolean(onEditPlaces || overflow)
  const tiles = places.map((id) => {
    const { name, icon: Icon } = hubPlace(id)
    const on = id === current
    const L = lines[id] ?? NO_LINES[id]
    return (
      <button
        key={id}
        type="button"
        aria-current={on ? "page" : undefined}
        onClick={() => onGo?.(id)}
        aria-label={unified && L.line ? `${name}: ${L.line}` : undefined}
        className={cn(
          "relative flex w-16 shrink-0 flex-col items-center justify-center gap-1 rounded-2xl text-[11px]",
          onEditPlaces && !overflow ? "h-11" : "h-14",
          on
            ? "bg-(--hub-soft) font-semibold text-(--hub-fg)"
            : "font-medium text-muted-foreground hover:bg-accent",
        )}
      >
        {unified ? (
          <span className="relative">
            <Icon className="size-[18px]" aria-hidden />
            {L.ring && (
              <span
                aria-hidden
                className="absolute -inset-1 rounded-full border-2 border-(--hub)/30 border-t-(--hub) motion-safe:animate-spin motion-safe:[animation-duration:2s]"
              />
            )}
          </span>
        ) : (
          <Icon className="size-5" aria-hidden />
        )}
        {name}
        {(L.dot ||
          (unified && (L.tone === "danger" || L.tone === "info" || L.tone === "green"))) && (
          <span
            aria-hidden
            className={cn(
              "absolute top-2 right-3 size-2 rounded-full",
              L.tone === "danger" && unified
                ? "bg-destructive"
                : L.tone === "green" && unified
                  ? "bg-success"
                  : "bg-info",
            )}
          />
        )}
      </button>
    )
  })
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
      {unified ? (
        <div
          role="group"
          aria-label="Sidebar places"
          className="flex min-h-0 w-full flex-1 [scrollbar-width:thin] flex-col items-center gap-0.5 overflow-y-auto overscroll-contain"
        >
          {tiles}
          {overflow}
        </div>
      ) : (
        tiles
      )}
      {/* The foot, stacked: Workshop's square, then the plus, Search under it, Settings at the
          bottom. */}
      <div className="mt-auto flex shrink-0 flex-col items-center gap-1">
        {onEditPlaces && (
          <button
            type="button"
            aria-label="Edit places"
            onClick={onEditPlaces}
            className="grid size-11 place-items-center rounded-full text-muted-foreground hover:bg-accent"
          >
            <SlidersHorizontalIcon className="size-5" aria-hidden />
          </button>
        )}
        {workshop !== false && <RailWorkshop {...workshop} defaultOpen={workshopOpen} />}
        <NewChatButton onNewThread={onNewThread} onNewCode={onNewCode} />
        <button
          type="button"
          aria-label="Search"
          onClick={onSearch}
          className="inline-flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
        >
          <SearchIcon aria-hidden className="size-5" />
        </button>
        <button
          type="button"
          aria-label="Settings"
          onClick={onSettings}
          className="inline-flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
        >
          <SettingsIcon aria-hidden className="size-5" />
        </button>
      </div>
      {peek && PEEK_ROWS[peek] && (
        <Peek
          place={peek}
          line={lines[peek] ?? NO_LINES[peek]}
          top={78 + places.findIndex((p) => p === peek) * 64 - 4}
        />
      )}
    </nav>
  )
}

const PEEK_ROWS: Record<Place, string[]> = {
  chat: ["Thursday plumber", "Morning check-in"],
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