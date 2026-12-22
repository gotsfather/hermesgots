/**
 * Roster opened in place from the sidebar's bot card, rather than as the big panel beside the
 * sidebar (desktop) or on the main coin (phone). Storybook only, while the ways to draw it are
 * compared: the live app still opens the old Roster.
 *
 * - `over`: the card grows down into a panel that holds the card at its top, over the places.
 * - `inline`: the card opens a list under it, in the sidebar's own flow, pushing the places down.
 * - `coins` (the collapsed rail only): the rail's coin opens a column of faces under it.
 *
 * The current bot's card carries no status, as the sidebar no longer repeats the coin's; every
 * other bot keeps its status in the list, since that is the only place it shows.
 */
import { ChevronsUpDownIcon, ChevronUpIcon, PlusIcon, SearchIcon } from "lucide-react"
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"

import { SearchField } from "@/components/search-field"
import { cn } from "@/lib/utils"
import { faceState, needYou, type Bot } from "./bots"
import { CoinFace } from "./coin-face"
import { chatSeed } from "./chat-seed"
import { ChatLog } from "./chat-screen"
import { Composer } from "./composer"
import { WideColumn } from "./hub"
import { HubScope } from "./hub-scope"
import { PLACE_LINES, TODAY } from "./menu-data"
import type { HubPlaceId } from "./places"
import { DeviceProvider, type Device } from "./responsive"
import { RosterRow } from "./roster"
import { FLAT_MOST, rosterGroups, type RosterGroup } from "./roster-groups"
import { PlaceList, Rail, SidebarFoot, SidebarFrame, ThreadGroups } from "./sidebar"
import { CountBadge } from "./status-marks"
import { usePlacesChrome } from "./use-places-chrome"

export type RosterDrop = "over" | "inline" | "coins"
export type RosterFrame = "sidebar" | "rail" | "phone"

interface BoardProps {
  frame: RosterFrame
  drop: RosterDrop
  bots: Bot[]
  current?: Bot
  recent?: string[]
  open?: boolean
  /** Starts the inline list with every bot shown. */
  more?: boolean
  query?: string
  /** A coin in the rail's column whose name peeks beside it, as a hover does. */
  peek?: string
}

const SIZES: Record<RosterFrame, string> = {
  sidebar: "h-[800px] w-[1280px]",
  rail: "h-[800px] w-[1024px]",
  phone: "h-[844px] w-[390px]",
}
const DEVICE: Record<RosterFrame, Device> = { sidebar: "desktop", rail: "tablet", phone: "phone" }

/** One moment: the sidebar (or rail, or phone menu) over a chat, Roster open or shut. */
export function SidebarRosterBoard({
  frame,
  drop,
  bots,
  current = bots[0],
  recent = ["scout", "courier", "atlas"],
  open: startOpen = true,
  more,
  query: startQuery = "",
  peek,
}: BoardProps) {
  const [open, setOpen] = useState(startOpen)
  const [query, setQuery] = useState(startQuery)
  const roster = {
    bots,
    current,
    recent: recent.filter((id) => id !== current.id),
    query,
    onQuery: setQuery,
    onClose: () => setOpen(false),
  }
  return (
    <DeviceProvider device={DEVICE[frame]}>
      <HubScope
        bot={current}
        className={cn("relative flex overflow-hidden bg-background text-foreground", SIZES[frame])}
      >
        {frame === "phone" ? (
          <PhoneMenu
            bot={current}
            bots={bots}
            open={open}
            onCard={() => setOpen(!open)}
            roster={
              open &&
              (drop === "over" ? <OverPanel {...roster} /> : <InlineList {...roster} more={more} />)
            }
            inline={drop === "inline"}
          />
        ) : frame === "rail" ? (
          <RailFrame
            bot={current}
            open={open}
            onFace={() => setOpen(!open)}
            roster={
              open &&
              (drop === "coins" ? (
                <CoinColumn {...roster} peek={peek} />
              ) : (
                <OverPanel {...roster} className="top-0.5 left-1.5 w-80" />
              ))
            }
          />
        ) : (
          <SidebarFrameWith
            bot={current}
            bots={bots}
            open={open}
            onCard={() => setOpen(!open)}
            inline={drop === "inline" && open ? <InlineList {...roster} more={more} /> : undefined}
            over={drop === "over" && open ? <OverPanel {...roster} /> : undefined}
          />
        )}
        <ChatBehind bot={current} />
      </HubScope>
    </DeviceProvider>
  )
}

function ChatBehind({ bot }: { bot: Bot }) {
  return (
    <WideColumn dock={<Composer botName={bot.name} value="" />}>
      <ChatLog items={chatSeed("talk", bot.name).items} botName={bot.name} />
    </WideColumn>
  )
}

/** The bots other than this one that need you, as the card's badge counts them. */
const othersNeeding = (bots: Bot[], bot: Bot) => needYou(bots, bot.id).length

/**
 * The bot card, with no status of its own: the coin over the chat already shows it. The chevron
 * turns up while Roster is open, so the same card closes it.
 */
export function QuietCard({
  bot,
  others = 0,
  open,
  onClick,
}: {
  bot: Bot
  others?: number
  open?: boolean
  onClick?: () => void
}) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-expanded={!!open}
      aria-label={open ? `${bot.name}. Close the bot list` : `${bot.name}. Switch bots`}
      onClick={onClick}
      className={cn(
        "flex h-14 w-full items-center gap-3 rounded-2xl px-2 text-left hover:bg-accent",
        open && "bg-accent",
      )}
    >
      <span className="relative">
        <CoinFace coin={bot} size={44} />
        {!open && <CountBadge count={others} className="absolute -top-1 -right-1.5" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{bot.name}</span>
        <span className="block truncate text-xs text-muted-foreground">{bot.host}</span>
      </span>
      {open ? (
        <ChevronUpIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      ) : (
        <ChevronsUpDownIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      )}
    </button>
  )
}

function SidebarFrameWith({
  bot,
  bots,
  open,
  onCard,
  inline,
  over,
}: {
  bot: Bot
  bots: Bot[]
  open: boolean
  onCard: () => void
  inline?: ReactNode
  over?: ReactNode
}) {
  const [place, setPlace] = useState<HubPlaceId>("chat")
  const chrome = usePlacesChrome({
    current: place,
    lines: PLACE_LINES,
    onGo: setPlace,
    scope: bot.id,
  })
  return (
    <SidebarFrame>
      <QuietCard bot={bot} others={othersNeeding(bots, bot)} open={open} onClick={onCard} />
      {inline}
      <div className={cn("flex flex-col gap-3", over && "opacity-40")} inert={!!over}>
        <PlaceList {...chrome.list} />
        <ThreadGroups groups={TODAY} />
      </div>
      {over && (
        <>
          <button
            type="button"
            aria-label="Close the bot list"
            tabIndex={-1}
            onClick={onCard}
            className="absolute inset-0 z-20 cursor-default"
          />
          {over}
        </>
      )}
    </SidebarFrame>
  )
}

function RailFrame({
  bot,
  open,
  onFace,
  roster,
}: {
  bot: Bot
  open: boolean
  onFace: () => void
  roster: ReactNode
}) {
  const [place, setPlace] = useState<HubPlaceId>("chat")
  const chrome = usePlacesChrome({
    current: place,
    lines: PLACE_LINES,
    onGo: setPlace,
    scope: bot.id,
  })
  return (
    <div className="relative z-30 h-full shrink-0">
      <Rail
        bot={bot}
        {...chrome.list}
        face={<CoinFace coin={bot} size={44} label={bot.name} />}
        onFace={onFace}
        faceOpen={open}
      />
      {roster && (
        <>
          <button
            type="button"
            aria-label="Close the bot list"
            tabIndex={-1}
            onClick={onFace}
            className="fixed inset-0 z-20 cursor-default"
          />
          {roster}
        </>
      )}
    </div>
  )
}

/** The phone's menu, drawn still and open, as the drawer shows it over the chat. */
function PhoneMenu({
  bot,
  bots,
  open,
  onCard,
  roster,
  inline,
}: {
  bot: Bot
  bots: Bot[]
  open: boolean
  onCard: () => void
  roster: ReactNode
  inline: boolean
}) {
  return (
    <div className="absolute inset-0 z-30 flex">
      <div className="absolute inset-0 bg-black/32" />
      <aside
        aria-label="Menu"
        className="relative flex h-full w-[85%] max-w-80 flex-col bg-sidebar shadow-xl"
      >
        <div className="flex min-h-0 flex-1 [scrollbar-gutter:stable] flex-col gap-3 overflow-y-auto overscroll-contain p-3">
          <QuietCard bot={bot} others={othersNeeding(bots, bot)} open={open} onClick={onCard} />
          {inline && roster}
          <div className={cn(!inline && roster && "opacity-40")} inert={!inline && !!roster}>
            <ThreadGroups groups={TODAY} />
          </div>
        </div>
        <SidebarFoot />
        {!inline && roster && (
          <>
            <button
              type="button"
              aria-label="Close the bot list"
              tabIndex={-1}
              onClick={onCard}
              className="absolute inset-0 z-20 cursor-default"
            />
            {roster}
          </>
        )}
      </aside>
    </div>
  )
}

interface ListProps {
  bots: Bot[]
  current: Bot
  recent: string[]
  query: string
  onQuery: (q: string) => void
  onClose: () => void
}

/** Roster's groups as rows, 2px apart, each bot with its own status. */
function Groups({ groups, flat }: { groups: RosterGroup[]; flat: boolean }) {
  return groups.map((g, i) => (
    <section key={g.title ?? i} aria-label={g.title}>
      {g.title && (
        <h3
          className={cn(
            "px-2 pt-3 pb-1 text-xs font-semibold",
            g.urgent ? "text-info" : "text-muted-foreground",
          )}
        >
          {g.title}
        </h3>
      )}
      <ul className="flex flex-col gap-0.5">
        {g.bots.map((b, j) => (
          <li
            key={b.id}
            className="m-roster-row"
            style={{ "--i": Math.min(i * 3 + j, 10) } as CSSProperties}
          >
            <RosterRow bot={b} withHost={flat} />
          </li>
        ))}
      </ul>
    </section>
  ))
}

function NewBot({ query, missed }: { query: string; missed: boolean }) {
  return (
    <button
      type="button"
      className="flex h-11 w-full items-center gap-3 rounded-2xl px-3 text-left text-sm font-medium hover:bg-accent"
    >
      <PlusIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <span className="truncate">{missed ? `New bot called ${query}` : "New bot"}</span>
    </button>
  )
}

/**
 * The card grown down into a panel: the card stays where it was, at the panel's top, and the bots
 * hang under it over the places, as far down as the sidebar's foot. Past seven bots search sits
 * under the card and the list scrolls inside the panel.
 */
function OverPanel({
  bots,
  current,
  recent,
  query,
  onQuery,
  onClose,
  className,
}: ListProps & { className?: string }) {
  const groups = rosterGroups(bots, current.id, recent, query)
  const flat = bots.length <= FLAT_MOST
  const missed = !!query.trim() && groups.length === 0
  return (
    <div
      role="dialog"
      aria-label="Switch bots"
      className={cn(
        "m-roster absolute inset-x-2 top-2 z-30 flex max-h-[calc(100%-80px)] flex-col overflow-hidden rounded-3xl bg-popover text-popover-foreground shadow-xl ring-1 ring-border",
        className,
      )}
    >
      <div className="shrink-0 p-1">
        <QuietCard bot={current} open onClick={onClose} />
      </div>
      {!flat && (
        <div className="shrink-0 px-2 pb-1">
          <SearchField value={query} onChange={onQuery} label="Search bots or hosts" />
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-border px-1 pb-1">
        {bots.length === 1 ? (
          <p className="px-3 pt-3 pb-2 text-[15px] leading-[1.45] text-muted-foreground">
            {current.name} is your only bot. New ones show up here.
          </p>
        ) : missed ? (
          <p className="px-3 pt-3 pb-2 text-[15px] leading-[1.4] text-muted-foreground">
            No bots or hosts match “{query}”
          </p>
        ) : (
          <Groups groups={groups} flat={flat} />
        )}
      </div>
      <div className="shrink-0 border-t border-border p-1">
        <NewBot query={query} missed={missed} />
      </div>
    </div>
  )
}

/**
 * The bots open under the card in the sidebar's own flow, and the places move down. Past seven bots
 * the list starts with Recent and Needs you, and Show more brings search and every host.
 */
function InlineList({
  bots,
  current,
  recent,
  query,
  onQuery,
  more: startMore,
}: ListProps & { more?: boolean }) {
  const [more, setMore] = useState(!!startMore)
  const flat = bots.length <= FLAT_MOST
  const all = rosterGroups(bots, current.id, recent, query)
  const groups = flat || more ? all : all.filter((g) => g.title === "Recent" || g.urgent)
  const missed = !!query.trim() && all.length === 0
  return (
    <div
      role="group"
      aria-label="Switch bots"
      className="m-roster -mt-1 flex flex-col border-b border-border pb-2"
    >
      {!flat && more && (
        <div className="px-1 pt-1">
          <SearchField value={query} onChange={onQuery} label="Search bots or hosts" />
        </div>
      )}
      {missed ? (
        <p className="px-3 pt-3 pb-2 text-[15px] leading-[1.4] text-muted-foreground">
          No bots or hosts match “{query}”
        </p>
      ) : (
        <Groups groups={groups} flat={flat} />
      )}
      {!flat && (
        <button
          type="button"
          onClick={() => setMore(!more)}
          className="flex h-11 w-full items-center rounded-2xl px-3 text-left text-sm font-medium text-(--hub-fg) hover:bg-accent"
        >
          {more ? "Show less" : "Show more"}
        </button>
      )}
      <NewBot query={query} missed={missed} />
    </div>
  )
}

/**
 * The collapsed rail's own Roster: a column of faces under the coin, over the rail's places, each
 * with its status ring. A face's name peeks beside it on hover or a held finger, as the rail's
 * places do, outside the column so its grow clip doesn't cut it. Past seven bots search on top
 * opens the full panel.
 */
function CoinColumn({ bots, current, recent, peek }: ListProps & { peek?: string }) {
  const groups = rosterGroups(bots, current.id, recent, "")
  const long = bots.length > FLAT_MOST
  const column = useRef<HTMLDivElement>(null)
  const [peekTop, setPeekTop] = useState<number | null>(null)
  const peeked = bots.find((b) => b.id === peek)
  useLayoutEffect(() => {
    const el = column.current?.querySelector<HTMLElement>(`[data-bot-id="${peek}"]`)
    if (!el || !column.current) {
      setPeekTop(null)
      return
    }
    const box = column.current.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    setPeekTop(r.top - box.top + r.height / 2)
  }, [peek])
  return (
    <>
      <div
        ref={column}
        role="dialog"
        aria-label="Switch bots"
        className="m-roster absolute top-0 left-0 z-30 flex max-h-[calc(100%-8px)] w-20 flex-col items-center gap-1 rounded-br-3xl border-r border-b border-border bg-sidebar pt-3 pb-2 shadow-xl"
      >
        <span className="mb-1 rounded-full ring-2 ring-(--hub)">
          <CoinFace coin={current} size={44} label={current.name} />
        </span>
        {long && (
          <button
            type="button"
            aria-label="Search bots or hosts"
            className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-accent"
          >
            <SearchIcon aria-hidden className="size-5" />
          </button>
        )}
        <div className="flex min-h-0 w-full [scrollbar-width:none] flex-col items-center gap-0.5 overflow-y-auto overscroll-contain border-t border-border pt-1">
          {groups.map((g, i) => (
            <div key={g.title ?? i} className="flex w-full flex-col items-center gap-0.5">
              {i > 0 && <span aria-hidden className="my-1 h-px w-8 bg-border" />}
              {g.bots.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  data-bot-id={b.id}
                  aria-label={b.name}
                  className={cn(
                    "relative grid size-14 shrink-0 place-items-center rounded-2xl hover:bg-accent",
                    b.id === peek && "bg-accent",
                  )}
                >
                  <span className={cn(b.presence === "offline" && "opacity-60")}>
                    <CoinFace coin={b} state={faceState(b)} size={40} />
                  </span>
                </button>
              ))}
            </div>
          ))}
        </div>
        <button
          type="button"
          aria-label="New bot"
          className="mt-1 grid size-11 shrink-0 place-items-center rounded-full bg-muted text-foreground hover:bg-accent"
        >
          <PlusIcon aria-hidden className="size-5" />
        </button>
      </div>
      {peeked && peekTop !== null && <Peek bot={peeked} top={peekTop} />}
    </>
  )
}

/** A face's name and status, beside the rail, 12px off its edge as the rail's other peeks are. */
function Peek({ bot, top }: { bot: Bot; top: number }) {
  return (
    <span
      style={{ top }}
      className="pointer-events-none absolute left-[92px] z-40 w-60 -translate-y-1/2 rounded-2xl bg-popover p-1 text-left shadow-xl ring-1 ring-border"
    >
      <RosterRow bot={bot} withHost />
    </span>
  )
}
