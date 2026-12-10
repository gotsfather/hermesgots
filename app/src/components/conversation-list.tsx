import { useLiveQuery } from "dexie-react-hooks"
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { Link, matchPath, NavLink, useLocation, type NavLinkProps } from "react-router"
import {
  BellOffIcon,
  CheckIcon,
  ListChecksIcon,
  MessageCircleQuestionMarkIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  ShieldAlertIcon,
  SlidersHorizontalIcon,
  TriangleAlertIcon,
  UserIcon,
} from "lucide-react"

import { Bot } from "@/components/bot"
import { RowMark } from "@/components/item-list"
import { RailPeek, RailPeekGroup } from "@/components/rail-peek"
import { SidebarEdit } from "@/components/sidebar-edit"
import { SidebarRowBody, type RowForm } from "@/components/sidebar-row-body"
import { SortMenu } from "@/components/sort-menu"
import { newsName, newsOf, spokenNews, wearsDot, type SidebarNews } from "@/components/unread-dot"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { botMainPath } from "@/lib/bot-tabs"
import { stateLine } from "@/lib/bot-chrome"
import type { PresenceAnswer } from "@/lib/presence"
import { closeCanvas, useCanvasOpened } from "@/lib/canvas-open"
import { updateCanvas, usePinnedCanvases, type Canvas } from "@/lib/canvases"
import { chatOwner } from "@/lib/chat-owner"
import { useChatsUnread } from "@/lib/chat-rows"
import { useCharmEnabled, usePairedCharm } from "@/lib/charm"
import { useChatLayout, useListScreensHidden } from "@/lib/chat-layout"
import { useCodeUnread } from "@/lib/code"
import { db } from "@/lib/db"
import { formatRelative } from "@/lib/format"
import { useMeetingsEnabled, useMeetingsUnread } from "@/lib/meetings"
import { MODE_MS } from "@/lib/motion"
import { plainPress, pressOpeningRoot, useNav } from "@/lib/nav"
import { useResearchUnread } from "@/lib/research"
import { ROUTINE_FAILING, useRoutineDot } from "@/lib/routine-dot"
import {
  DEFAULT_SIDEBAR_LAYOUT,
  move,
  moveTo,
  sidebarPlacement,
  sidebarRows,
  withHidden,
  type SidebarSwitch,
  type SidebarLayoutRow,
  type SidebarPinRow,
} from "@/lib/sidebar-layout"
import { useSidebarLayout } from "@/lib/sidebar"
import { SIDEBAR_TYPE, type SidebarScale, type SidebarType } from "@/lib/sidebar-type"
import { useSyncState } from "@/lib/sync"
import {
  BOT_SORTS,
  sortBots,
  useBotSort,
  useBotSummaries,
  useNow,
  type BotSummary,
} from "@/lib/threads"
import { cn } from "@/lib/utils"
import {
  reasonText,
  useWaitingSessions,
  type WaitingReason,
  type WaitingSession,
} from "@/lib/waiting"

/** The rule a section draws above itself, shared so two sections cannot draw two hairlines. */
const SECTION_RULE = "mx-1 my-3 data-horizontal:w-auto"

const rowClass = (type: SidebarType, { isActive }: { isActive: boolean }) =>
  cn(
    "flex items-center gap-2 rounded-2xl px-3 transition-colors hover:bg-muted",
    type.row,
    type.label,
    isActive && "bg-muted font-medium",
  )

const railClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    "flex size-11 shrink-0 items-center justify-center rounded-2xl transition-colors hover:bg-muted",
    isActive && "bg-muted font-medium",
  )

/**
 * A row's own box in the form it is drawn in: the rail's 44px square, the open list's row, or the
 * peek's row — which is never drawn as the current page, since the item it stands beside already is.
 */
const formClass = (
  type: SidebarType,
  form: RowForm,
  state: { isActive: boolean },
  extra?: string,
) =>
  form === "icon"
    ? railClass(state)
    : cn(rowClass(type, { isActive: form === "row" && state.isActive }), extra)

type PinRow = SidebarPinRow<Canvas>

/**
 * A sidebar destination: top-level, so it opens as the only entry and back leaves the app.
 */
function RootLink({
  to,
  onClick,
  ...props
}: NavLinkProps & { to: string } & Record<`data-${string}`, string | undefined>) {
  const { root } = useNav()
  return <NavLink to={to} replace onClick={pressOpeningRoot(root, to, onClick)} {...props} />
}

const REASON_ICONS: Record<WaitingReason["kind"], typeof ListChecksIcon> = {
  question: MessageCircleQuestionMarkIcon,
  approval: ShieldAlertIcon,
  plan: ListChecksIcon,
  stalled: TriangleAlertIcon,
}

/** A row's age, in the one voice every list that draws one uses. */
function RowAge({ at, now, className }: { at: number; now: number; className?: string }) {
  return (
    <span className={cn("shrink-0 font-normal text-muted-foreground", className)}>
      {formatRelative(at, now)}
    </span>
  )
}

/**
 * One feature row of the sidebar's list, drawn from the table (`lib/sidebar-layout.ts`). A pin's own
 * body is `CanvasRow`, since a pin is marked by the tab that opened it and not by its address.
 */
function SidebarRow({
  row,
  form,
  scale,
  onNavigate,
  news,
}: {
  row: Exclude<SidebarLayoutRow<Canvas>, PinRow>
  form: RowForm
  /** The size the app draws this list at: the docked sidebar's, or a phone drawer's. */
  scale: SidebarScale
  onNavigate?: () => void
  /**
   * What this row reports, worn on its mark. Chat, Code, Research and Meetings carry news; Routines
   * carries a state (ADR 0201), which is the same dot spoken in its own words.
   */
  news?: SidebarNews
}) {
  const collapsed = form === "icon"
  return (
    <RootLink
      to={row.address}
      end={row.end}
      onClick={onNavigate}
      aria-current={form === "peek" ? false : undefined}
      // On the rail the label is the row's whole name, so a row's news rides it (`newsName`).
      aria-label={
        collapsed ? (wearsDot(news) ? newsName(row.label, spokenNews(news)) : row.label) : undefined
      }
      data-sidebar-row={form === "peek" ? undefined : row.id}
      className={(state) => formClass(SIDEBAR_TYPE[scale], form, state)}
    >
      <SidebarRowBody row={row} form={form} news={news} />
    </RootLink>
  )
}

/**
 * A pinned canvas's row. No `NavLink`: the canvas this tab opened marks it, not the address
 * (`lib/canvas-open.ts`, ADR 0151).
 */
function CanvasRow({
  row,
  form,
  scale,
  opened,
  onNavigate,
}: {
  row: PinRow
  form: RowForm
  /** The size the app draws this list at: the docked sidebar's, or a phone drawer's. */
  scale: SidebarScale
  /** This tab opened the canvas (`useCanvasOpened`), read once for both of the pin's forms. */
  opened: boolean
  onNavigate?: () => void
}) {
  const { root } = useNav()
  const collapsed = form === "icon"
  const peek = form === "peek"
  return (
    <Link
      to={row.address}
      replace
      onClick={pressOpeningRoot(root, row.address, (event) => {
        onNavigate?.()
        // A row's press is a way onto the canvas like any other and no open, so the mark the flow
        // wrote goes with it (ADR 0151) — a press meant for a new tab leaves this tab as it was.
        if (plainPress(event)) closeCanvas()
      })}
      aria-label={collapsed ? row.label : undefined}
      aria-current={opened && !peek ? "page" : undefined}
      data-canvas-pinned={peek ? undefined : ""}
      data-sidebar-row={peek ? undefined : row.id}
      className={formClass(SIDEBAR_TYPE[scale], form, { isActive: opened })}
    >
      <SidebarRowBody row={row} form={form} />
    </Link>
  )
}

/** A row in the form the sidebar draws it, peeked on the rail so its icon still says what it is. */
function Peeked({ collapsed, row }: { collapsed: boolean; row: (form: RowForm) => ReactNode }) {
  if (!collapsed) return row("row")
  return <RailPeek peek={() => row("peek")}>{row("icon")}</RailPeek>
}

/** A pinned canvas, its tab's open mark read once for the rail's icon and its peek alike. */
function CanvasPin({
  row,
  collapsed,
  scale,
  onNavigate,
}: {
  row: PinRow
  collapsed: boolean
  /** The size the app draws this list at: the docked sidebar's, or a phone drawer's. */
  scale: SidebarScale
  onNavigate?: () => void
}) {
  const opened = useCanvasOpened(row.pin.id)
  return (
    <Peeked
      collapsed={collapsed}
      row={(form) => (
        <CanvasRow row={row} form={form} scale={scale} opened={opened} onNavigate={onNavigate} />
      )}
    />
  )
}

function BotRow({
  summary: { bot, label, latest, unread },
  form,
  scale,
  addressIsBotChat,
  now,
  answer,
  onNavigate,
}: {
  summary: BotSummary
  form: RowForm
  /** The size the app draws this list at: the docked sidebar's, or a phone drawer's. */
  scale: SidebarScale
  addressIsBotChat: boolean
  now: number
  answer: PresenceAnswer | undefined
  onNavigate?: () => void
}) {
  const collapsed = form === "icon"
  const type = SIDEBAR_TYPE[scale]
  const age = latest?.updatedAt
  // A bot's row is the design's row for a title with a line under it, not the menu's 44px one: a
  // 36px picture and two lines leave a 44px row no air, and draw the picture against its top edge
  // (ADR 0153, amended 2026-11-14).
  return (
    <RootLink
      to={botMainPath(bot.id)}
      onClick={onNavigate}
      aria-current={form === "peek" ? false : undefined}
      aria-label={collapsed ? (unread > 0 ? newsName(label) : label) : undefined}
      className={(state) =>
        formClass(type, form, { isActive: state.isActive || addressIsBotChat }, "min-h-14 py-2")
      }
    >
      {form !== "peek" && (
        <span className="relative flex shrink-0">
          <Bot id={bot.botId} className="size-9" />
          {/* News since this device last looked at one of the bot's conversations, as the
              dot an unread chat's row wears (ADR 0110, ADR 0151). A rail draws no line
              under the name, so there the row's own label is what says it (`newsName`). */}
          {unread > 0 && (
            <span
              data-unread
              aria-hidden
              className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-info ring-2 ring-sidebar"
            />
          )}
        </span>
      )}
      {!collapsed && (
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate font-medium">{label}</span>
            {bot.muted && (
              <BellOffIcon className="size-3.5 shrink-0 text-muted-foreground" aria-label="Muted" />
            )}
            {age && <RowAge at={age} now={now} className={type.line} />}
          </span>
          <span
            data-slot="bot-state"
            className={cn("block truncate font-normal text-muted-foreground", type.line)}
          >
            {stateLine({
              unread,
              bot,
              now,
              answer,
            })}
          </span>
        </span>
      )}
    </RootLink>
  )
}

/**
 * Every bot that's turned on, each with the line saying its state — something unread, or whether its
 * host is checking in (ADR 0151) — and a press that opens the bot on its **Main**.
 *
 * The sidebar draws no chat list of its own: a bot's conversations are that bot's screens, one press
 * in (ADR 0161), so the Host's rooms are rows of the bot's own lists rather than a section here. A room
 * its roster seats still counts toward that bot's unread (ADR 0151).
 */
function Bots({
  onNavigate,
  collapsed = false,
  scale,
}: {
  onNavigate?: () => void
  collapsed?: boolean
  /** The size the app draws this list at: the docked sidebar's, or a phone drawer's. */
  scale: SidebarScale
}) {
  const summaries = useBotSummaries()
  const [sort, setSort] = useBotSort()
  const type = SIDEBAR_TYPE[scale]
  const bots = summaries && sortBots(summaries, sort)
  const { pathname } = useLocation()
  const chat = matchPath("/c/:id", pathname)?.params.id
  // The bot whose screen the address is, for the row that says so. A coding session belongs to its
  // bot but is not one of its threads — Code's list is where it stands — so opening one leaves the
  // bot's row alone.
  const owner = useLiveQuery(async () => {
    if (!chat) return undefined
    const found = await db.conversations.get(chat)
    return found ? chatOwner(found).answerer : undefined
  }, [chat])
  const now = useNow()
  // What this device's last chat-list pass answered for each bot: the whole evidence behind the
  // line's Online or Offline.
  const { chatStores } = useSyncState()

  return (
    <nav
      className="flex flex-col gap-0.5"
      aria-labelledby={collapsed ? undefined : "bots-heading"}
      aria-label={collapsed ? "Bots" : undefined}
    >
      {!collapsed && (
        <div className="-mt-2 flex items-center justify-between gap-2 pl-3">
          <h2
            id="bots-heading"
            className={cn("font-medium text-muted-foreground", type.label)}
          >
            Bots
          </h2>
          <SortMenu
            by="bots"
            label="Sort bots by"
            options={BOT_SORTS}
            value={sort}
            onSort={setSort}
          />
        </div>
      )}
      <ul className={cn("flex flex-col gap-0.5", collapsed && "items-center")}>
        {bots?.map((summary) => (
          <li key={summary.bot.id}>
            <Peeked
              collapsed={collapsed}
              row={(form) => (
                <BotRow
                  summary={summary}
                  form={form}
                  scale={scale}
                  addressIsBotChat={owner === summary.bot.id}
                  now={now}
                  answer={chatStores[summary.bot.id]}
                  onNavigate={onNavigate}
                />
              )}
            />
          </li>
        ))}
      </ul>
    </nav>
  )
}

function WaitingRow({
  session: { sessionId, title, reason, project },
  form,
  scale,
  onNavigate,
}: {
  session: WaitingSession
  form: RowForm
  /** The size the app draws this list at: the docked sidebar's, or a phone drawer's. */
  scale: SidebarScale
  onNavigate?: () => void
}) {
  const collapsed = form === "icon"
  const type = SIDEBAR_TYPE[scale]
  const Icon = REASON_ICONS[reason.kind]
  return (
    <RootLink
      to={`/c/${sessionId}`}
      onClick={onNavigate}
      aria-current={form === "peek" ? false : undefined}
      aria-label={collapsed ? title : undefined}
      className={(state) => formClass(type, form, state, "min-h-14 py-2")}
    >
      {/* The row wears the app's row mark, as Code's rows do, so the same session reads
          the same on both screens. The peek stands beside the rail's own mark. */}
      {form !== "peek" &&
        (collapsed ? (
          <Icon className="size-5 shrink-0 text-warning" />
        ) : (
          <RowMark icon={<Icon />} tone="warning" />
        ))}
      {!collapsed && (
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{title}</span>
          <span className={cn("flex gap-1 text-muted-foreground", type.line)}>
            <span className="max-w-full shrink-0 truncate">{reasonText(reason)}</span>
            {project && <span className="min-w-0 truncate">· {project}</span>}
          </span>
        </span>
      )}
    </RootLink>
  )
}

/** Sessions of every kind that wait on the user. Hidden when there are none. */
function Waiting({
  onNavigate,
  collapsed = false,
  scale,
}: {
  onNavigate?: () => void
  collapsed?: boolean
  /** The size the app draws this list at: the docked sidebar's, or a phone drawer's. */
  scale: SidebarScale
}) {
  const waiting = useWaitingSessions()
  if (!waiting.length) return null
  const type = SIDEBAR_TYPE[scale]

  return (
    <>
      {/* The rule above is the waiting section's own: with no row waiting, the list runs on into
          whatever follows without a line to cross (a Decision). */}
      <Separator className={SECTION_RULE} />
      <nav
        className="flex flex-col gap-0.5"
        aria-labelledby={collapsed ? undefined : "waiting-heading"}
        aria-label={collapsed ? "Waiting for input" : undefined}
      >
        {!collapsed && (
          <h2
            id="waiting-heading"
            className={cn(
              "flex items-center gap-2 px-3 pt-1 pb-2 font-medium text-muted-foreground",
              type.label,
            )}
          >
            Waiting for input
            <span
              className={cn(
                "rounded-full bg-warning/15 px-1.5 font-semibold text-warning tabular-nums",
                type.count,
              )}
            >
              {waiting.length}
            </span>
          </h2>
        )}
        <ul className={cn("flex flex-col gap-0.5", collapsed && "items-center")}>
          {waiting.map((session) => (
            <li key={session.sessionId}>
              <Peeked
                collapsed={collapsed}
                row={(form) => (
                  <WaitingRow
                    session={session}
                    form={form}
                    scale={scale}
                    onNavigate={onNavigate}
                  />
                )}
              />
            </li>
          ))}
        </ul>
      </nav>
    </>
  )
}

/** The signed-in GitHub picture, or a plain figure; opens Settings. */
function ProfileButton({ onNavigate }: { onNavigate?: () => void }) {
  const { account } = useSyncState()
  const picture = account.status === "signed-in" ? account.user.pictureUrl : undefined

  return (
    <RootLink
      to="/settings"
      onClick={onNavigate}
      aria-label="Settings"
      className={({ isActive }) =>
        cn(
          "flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-muted-foreground ring-1 ring-foreground/10 transition-shadow",
          isActive && "ring-2 ring-foreground/40",
        )
      }
    >
      {picture ? (
        <img src={picture} alt="" className="size-full object-cover" />
      ) : (
        <UserIcon className="size-5" />
      )}
    </RootLink>
  )
}

/**
 * The app's sidebar: the screens that are places, the sessions waiting on the reader, and every bot
 * with its state. It draws no chat list of its own — a bot's conversations are that bot's screens,
 * one press in (ADR 0161) — and no New chat, since a chat is started from the list it belongs to.
 */
export function ConversationList({
  onNavigate,
  collapsed = false,
  onToggleCollapsed,
  scale = "dock",
}: {
  onNavigate?: () => void
  /** Shrunk to icons. Only the docked sidebar passes it; the phone drawer always shows labels. */
  collapsed?: boolean
  /** Given only by the docked sidebar, so the drawer grows no collapse control of its own. */
  onToggleCollapsed?: () => void
  /**
   * The size the list is drawn at (`sidebar-type.ts`). The docked sidebar is the default; the phone
   * draws the same list in a drawer, where every word is twice the size.
   */
  scale?: SidebarScale
}) {
  const type = SIDEBAR_TYPE[scale]
  const meetings = useMeetingsEnabled()
  // The layout this device draws (`chat-layout.ts`, ADR 0182): `chats` is the app's own front door and
  // `v1` is today's UX frozen. The rows the layout gates (`open`) are drawn only once it answers, so a
  // device is never drawn under the other layout for a frame — no Chat row that is about to go, no
  // Bots that are about to arrive — while the rows no layout gates draw at once.
  const appLayout = useChatLayout()
  // Developer's **Hide Chat, Projects and Code** (`list-screens.ts`): the three list screens' rows go
  // together, and `undefined` until the settings row has been read.
  const screensHidden = useListScreensHidden()
  // The Charm is the charm's own timeline: its row needs a paired charm **and** Developer Settings'
  // Charm switch on, and draws nothing until both have answered. The screen keeps its own refusal
  // for a bot whose host cannot take takes, which is a thing to say and not a row to leave out.
  const charmLinked = usePairedCharm() !== null
  const charmEnabled = useCharmEnabled() === true
  const gates: Record<SidebarSwitch, boolean> = {
    meetings: meetings === true,
    // Drawn only once the settings row has answered that the three are not hidden: a row this switch
    // can take away waits for its answer, as a row gated to a layout waits for its layout.
    listScreens: screensHidden === false,
  }
  // Canvas has no switch left anywhere (ADR 0199), so a row naming no switch is always drawn.
  const open = (row: SidebarLayoutRow<Canvas>) => {
    const gate = row.switch === null || gates[row.switch]
    return (
      (row.layout === null || row.layout === appLayout) &&
      gate &&
      (row.kind === "pin" || !row.charm || (charmEnabled && charmLinked))
    )
  }
  // The pins are read where the store has not loaded, and again when a canvas changes.
  const pinned = usePinnedCanvases()
  // Every row this build knows, gate or no gate: the rule holds a switched-off row's id in the
  // account's record, so turning the switch back on returns the row where the reader put it. The gate
  // decides what is drawn, never what the record says.
  const known = sidebarRows(pinned)
  const [layout, saveLayout] = useSidebarLayout()
  // One placement a render, and the three answers drawn from it: the rows at rest, the mode's rows and
  // whether the record already reads as today's list — which is what holds the foot's Reset while
  // there is nothing to clear. The gate decides what is drawn, never where a row stands.
  const { resting, mode, atDefault } = sidebarPlacement(known, layout)
  const rows = resting.filter(open)
  const editRows = mode.filter(({ row }) => open(row))
  // The ids the mode draws, in the order it draws them: the list a press moves among, since a row a
  // switch has taken away is no place on screen for the row to be moved past.
  const shown = editRows.map(({ row }) => row.id)

  // The news each main feature's row wears. One badge per feature, read from every item its screen
  // leads to against the item's read point — so a chat, session, mission or meeting opened on any
  // device clears the dot on all of them — and asked where the sidebar is drawn rather than by the
  // row, so one read per feature stands in for one per row the list might draw. Meetings asks nothing
  // at all while its switch is off: no row of this device's leads to a meeting then.
  // Routines is the fifth row, and the one whose dot is a state rather than news (ADR 0201): it is
  // learnt from this device's failing record — the screen's own reads plus the slow jobs-only pass
  // the app shell arms — opening the screen does not clear it, it is drawn in the destructive ink a
  // failure wears rather than the blue an unread chat wears, and its `words` are what it is spoken
  // as on the rail, where another row says only "new activity".
  const news: Partial<Record<string, SidebarNews>> = {
    chat: newsOf(useChatsUnread()),
    code: newsOf(useCodeUnread()),
    research: newsOf(useResearchUnread()),
    meetings: newsOf(useMeetingsUnread(gates.meetings)),
    routines: useRoutineDot()
      ? { dot: true, words: ROUTINE_FAILING, tone: "destructive" }
      : undefined,
  }

  // The mode is this component's own state and never a stored setting: a reload must not land a
  // reader in a mode where a row press navigates nowhere. The switch's ref is what the mode gives the
  // focus back to.
  const [editing, setEditing] = useState(false)
  /**
   * Whether the mode is on its way out. It stays mounted while its column closes, because at zero the
   * column is the resting row's spacing: the list that replaces it lands exactly where the motion
   * left off, so leaving is not a jump. `MODE_MS` is the column's own transition.
   */
  const [leaving, setLeaving] = useState(false)
  const closing = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(closing.current), [])
  const editButton = useRef<HTMLButtonElement>(null)
  // Held as one function for the sidebar's whole life: the mode answers Escape on the document, and a
  // fresh `onLeave` every render would re-register that listener on every one.
  const leaveEdit = useCallback(() => {
    // A second press while the mode is already folding away is the same press: the focus is back on
    // the switch, and the list underneath is not there yet.
    if (closing.current !== undefined) return
    setLeaving(true)
    editButton.current?.focus()
    closing.current = window.setTimeout(() => {
      closing.current = undefined
      setLeaving(false)
      setEditing(false)
    }, MODE_MS)
  }, [])

  const rail = useRef<HTMLDivElement>(null)

  return (
    <div ref={rail} className="flex h-full min-h-0 flex-col">
      <RailPeekGroup rail={rail}>
        <div
          className={cn(
            "flex items-center gap-2 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-2",
            collapsed && "flex-col gap-1 px-2",
          )}
        >
          {!collapsed && (
            <span className={cn("flex-1 pl-1 font-semibold tracking-tight", type.heading)}>
              Gots
            </span>
          )}
          {onToggleCollapsed && !editing && (
            <Button
              variant="ghost"
              size="icon-lg"
              className={cn("size-11 rounded-full", collapsed && "text-muted-foreground")}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!collapsed}
              // The control is not drawn while the rows are being arranged (below), so there is no
              // mode to leave on the way to the rail: the press is the fold, and nothing else.
              onClick={onToggleCollapsed}
            >
              {collapsed ? <PanelLeftOpenIcon className="size-5" /> : <PanelLeftCloseIcon />}
            </Button>
          )}
          {/* The rail keeps no edit button, so a collapsed sidebar draws none at all. The switch's
            glyph is the mode's too: sliders while the list is a list, a check while it is being
            arranged, so the press that leaves reads as the press that keeps the order. */}
          {!collapsed && (
            <Button
              ref={editButton}
              variant="ghost"
              size="icon-lg"
              className="size-11 rounded-full aria-pressed:bg-muted aria-pressed:text-foreground"
              aria-label={editing ? "Done editing sidebar" : "Edit sidebar"}
              aria-pressed={editing}
              onClick={() => (editing ? leaveEdit() : setEditing(true))}
            >
              {editing ? (
                <CheckIcon className="size-5" />
              ) : (
                <SlidersHorizontalIcon className="size-5" />
              )}
            </Button>
          )}
        </div>

        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          <nav
            className={cn("flex flex-col gap-0.5", collapsed && "items-center")}
            aria-label="Main"
          >
            {editing || leaving ? (
              <SidebarEdit
                rows={editRows}
                open={!leaving}
                scale={scale}
                atDefault={atDefault}
                onLeave={leaveEdit}
                onSetHidden={(id, hidden) => saveLayout(withHidden(known, layout, id, hidden))}
                // One write per press, through the appearance clock, so the account and a second device
                // arrive at the same order this one draws. The press is placed over the rows the mode
                // draws (`shown`), so it moves the row past the next row the reader can see rather than
                // swapping with one a lab switch took off the screen.
                onMove={(id, direction) => saveLayout(move(id, direction, layout, known, shown))}
                // A drop names the row whose place the reader took, and the index is read off the whole
                // placement rather than off the rows the mode drew: a row a lab switch has taken off the
                // screen still holds its place, so a drop below it lands below it, not one place early.
                onDrop={(id, onto) => {
                  const at = mode.findIndex(({ row }) => row.id === onto)
                  return at === -1 ? Promise.resolve() : saveLayout(moveTo(id, at, layout, known))
                }}
                // A pin is the host's record, not the account's arrangement: the write goes to the
                // canvas's own bot, and its answer folds into the store the sidebar's pins are read from.
                // The layout record is not touched either way. `quiet`, since the row draws the refusal
                // itself: the same sentence in a toast is gone before the reader finds it there.
                onUnpin={(canvasId) => updateCanvas(canvasId, { pinned: false }, { quiet: true })}
                // Reset clears the arrangement and nothing else: the default record, written through
                // the live record's writer so the account carries it as it carries every other edit.
                // A new object rather than `DEFAULT_SIDEBAR_LAYOUT` itself, which is the default
                // settings row's own. No pin is asked about, so no canvas is unpinned.
                onReset={() => saveLayout({ ...DEFAULT_SIDEBAR_LAYOUT })}
              />
            ) : (
              rows.map((row) =>
                row.kind === "pin" ? (
                  <CanvasPin
                    key={row.id}
                    row={row}
                    collapsed={collapsed}
                    scale={scale}
                    onNavigate={onNavigate}
                  />
                ) : (
                  <Peeked
                    key={row.id}
                    collapsed={collapsed}
                    row={(form) => (
                      <SidebarRow
                        row={row}
                        form={form}
                        scale={scale}
                        onNavigate={onNavigate}
                        news={news[row.id]}
                      />
                    )}
                  />
                ),
              )
            )}
          </nav>
          <Waiting onNavigate={onNavigate} collapsed={collapsed} scale={scale} />
          {/* Bots are Bot Chat v1's: the new UX's rows are the app's screens, and a bot is reached
            through Settings alone (ADR 0182), so the section is drawn under the frozen layout only.
            Bots' rule is drawn here, by the list that composes it: the frozen layout keeps the
            break even when nothing waits, and a list with no section after it draws no rule. */}
          {appLayout === "v1" && (
            <>
              <Separator className={SECTION_RULE} />
              <Bots onNavigate={onNavigate} collapsed={collapsed} scale={scale} />
            </>
          )}
        </div>

        <div
          className={cn(
            "flex items-center px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]",
            collapsed && "justify-center px-2",
          )}
        >
          <ProfileButton onNavigate={onNavigate} />
        </div>
      </RailPeekGroup>
    </div>
  )
}
