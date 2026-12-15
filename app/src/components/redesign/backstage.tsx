/**
 * The frame every Behind the scenes screen is drawn in: Projects, Code and Routines. A desktop keeps
 * the 320 px sidebar with Behind the scenes open and the screen's own row marked; a tablet keeps the
 * 80 px rail with the four as icons under the places; a phone has the menu and search buttons on top
 * and no row of places, since these screens sit one step off the bot's hub. Each screen asks for more
 * in a box at its foot, and raises its sheets over the whole frame. Meetings and Research, two of the
 * places, use the same frame with their place marked instead: Behind the scenes folds to its one row
 * on a desktop, and the tablet rail drops its four icons.
 */
import { ArrowLeftIcon, ArrowUpIcon, MenuIcon, SearchIcon, XIcon } from "lucide-react"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"
import { BOTS, THREE, type Bot } from "./bots"
import { CoinFace } from "./coin-face"
import { PromptForm } from "./composer"
import type { Device } from "./device-frame"
import { FloatButton } from "./float-button"
import { HubScope } from "./hub-scope"
import { BACKSTAGE, PLACE_LINES, type Backstage, type PlaceLine } from "./menu-data"
import type { Place } from "./places"
import { SheetFrame } from "./sheets"
import { BehindTheScenes, BotCard, PlaceList, Rail, SearchAnywhere, SidebarFrame } from "./sidebar"
import { toneText, type Tone } from "./work-marks"

export type { Backstage }

export interface BackstageLine {
  line: string
  tone?: Tone
}

/** A screen's own rows over the registry's lines; the rows it doesn't name keep theirs. */
export type BackstageLines = Partial<Record<Backstage, BackstageLine>>

const lineOf = (id: Backstage, lines: BackstageLines = {}): BackstageLine => {
  const b = BACKSTAGE.find((x) => x.id === id)!
  return lines[id] ?? { line: b.line, tone: b.tone }
}

/** Behind the scenes, open, with the screen you are on marked. */
export function BackstageNav({ current, lines }: { current?: Backstage; lines?: BackstageLines }) {
  return (
    <nav aria-label="Behind the scenes" className="flex flex-col">
      <h3 className="px-3 pt-2 pb-1 text-[13px] font-semibold text-muted-foreground">
        Behind the scenes
      </h3>
      {BACKSTAGE.map(({ id, name, icon: Icon }) => {
        const on = id === current
        const { line, tone } = lineOf(id, lines)
        return (
          <button
            key={id}
            type="button"
            aria-current={on ? "page" : undefined}
            className={cn(
              "flex h-11 items-center gap-3 rounded-xl px-3 text-left text-sm",
              on ? "bg-(--hub-soft) font-semibold text-(--hub-fg)" : "font-medium hover:bg-accent",
            )}
          >
            <Icon aria-hidden className="size-[18px]" />
            <span className="flex-1">{name}</span>
            {line && <span className={cn("text-xs font-medium", toneText(tone))}>{line}</span>}
          </button>
        )
      })}
    </nav>
  )
}

/** The same four on the tablet's rail, as icons under a line. */
function RailBackstage({ current }: { current?: Backstage }) {
  return (
    <>
      <span aria-hidden className="my-1 h-px w-10 bg-border" />
      {BACKSTAGE.map(({ id, name, icon: Icon }) => {
        const on = id === current
        return (
          <button
            key={id}
            type="button"
            aria-label={name}
            aria-current={on ? "page" : undefined}
            className={cn(
              "inline-flex size-12 items-center justify-center rounded-2xl",
              on ? "bg-(--hub-soft) text-(--hub-fg)" : "text-muted-foreground hover:bg-accent",
            )}
          >
            <Icon aria-hidden className="size-5" />
          </button>
        )
      })}
    </>
  )
}

interface ShellProps {
  device: Device
  /** The Behind the scenes screen this is, or none on a place. */
  current?: Backstage
  /** The place this is, for Meetings and Research. */
  place?: Place
  /** A place's own live line over the sidebar's usual ones. */
  placeLines?: Partial<Record<Place, PlaceLine>>
  /** The bot whose screen this is. A super agent draws every bot's work in one. */
  bot?: Bot
  superAgent?: boolean
  /** This screen's own live lines, over the registry's. */
  lines?: BackstageLines
  /** The box at the screen's foot, under its scrolling content. */
  foot?: ReactNode
  /** Sheets, menus and toasts, drawn over the whole frame. */
  over?: ReactNode
  children: ReactNode
}

export function BackstageShell({
  device,
  current,
  place,
  placeLines,
  bot = BOTS[0],
  superAgent,
  lines,
  foot,
  over,
  children,
}: ShellProps) {
  const places = { ...PLACE_LINES, ...placeLines }
  const column = (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      {foot}
    </div>
  )
  return (
    <HubScope bot={bot} className="relative flex size-full bg-background text-foreground">
      {device === "desktop" && (
        <SidebarFrame>
          <BotCard bot={bot} superAgent={superAgent} />
          <SearchAnywhere bot={bot} />
          <PlaceList current={place} lines={places} />
          {place ? <BehindTheScenes /> : <BackstageNav current={current} lines={lines} />}
        </SidebarFrame>
      )}
      {device === "tablet" && (
        <Rail
          bot={bot}
          current={place}
          lines={places}
          face={
            superAgent ? (
              <CoinFace coin={bot} members={THREE} size={44} label="Everyone" />
            ) : undefined
          }
        >
          {!place && <RailBackstage current={current} />}
        </Rail>
      )}
      {column}
      {over}
    </HubScope>
  )
}

/** A phone's top row on these screens: the menu on the left, search on the right. */
export function PhoneTop({ search }: { search: string }) {
  return (
    <div className="flex items-center justify-between pt-2 pb-2">
      <FloatButton aria-label="Open the menu">
        <MenuIcon />
      </FloatButton>
      <FloatButton aria-label={search}>
        <SearchIcon />
      </FloatButton>
    </div>
  )
}

/** A home's title and the line under it, in the size each device gives them. */
export function HomeTitle({
  device,
  title,
  children,
}: {
  device: Device
  title: string
  children?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <h1
        className={cn(
          "font-semibold tracking-tight",
          device === "phone" ? "text-[32px]" : "text-[30px]",
        )}
      >
        {title}
      </h1>
      {children}
    </div>
  )
}

/** The way back from one project, session or routine to its home, named on a wide screen. */
export function BackButton({
  to,
  wide,
  onClick,
}: {
  to: string
  wide: boolean
  onClick?: () => void
}) {
  return (
    <button
      type="button"
      aria-label={`Back to ${to}`}
      onClick={onClick}
      className={cn(
        "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full text-sm font-medium hover:bg-accent",
        wide ? "pr-3.5 pl-2" : "w-11 justify-center",
      )}
    >
      <ArrowLeftIcon aria-hidden className="size-5" />
      {wide && to}
    </button>
  )
}

/**
 * The box at a screen's foot. It asks the bot for more in plain words: a change in a project, a new
 * session, a new routine. Things that set where or how it runs sit before the words; a second way in
 * (the routine form) after them.
 */
export function AskBox({
  device,
  label,
  value,
  onChange,
  onSend,
  before,
  after,
  send,
  className,
}: {
  device: Device
  label: string
  value: string
  onChange?: (v: string) => void
  onSend?: () => void
  before?: ReactNode
  after?: ReactNode
  /** Replaces the send button, as a working session's Stop does. */
  send?: ReactNode
  className?: string
}) {
  return (
    <FootSlot device={device} className={className}>
      <PromptForm
        className="flex h-14 items-center gap-1.5 rounded-[28px] bg-muted pr-2 pl-2 shadow-sm ring-1 ring-border"
        inputClassName="px-2"
        value={value}
        onChange={onChange}
        onSend={onSend}
        label={label}
        before={before}
        after={(typed) => (
          <>
            {after}
            {send ?? <SendButton typed={typed} />}
          </>
        )}
      />
    </FootSlot>
  )
}

/** The round send button at the end of a box: dark once something is typed, faded until then. */
export function SendButton({ typed, label = "Send" }: { typed: boolean; label?: string }) {
  return (
    <button
      type="submit"
      aria-label={label}
      disabled={!typed}
      className={cn(
        "inline-flex size-10 shrink-0 items-center justify-center rounded-full text-background",
        typed ? "bg-foreground" : "bg-muted-foreground/40",
      )}
    >
      <ArrowUpIcon aria-hidden className="size-5" />
    </button>
  )
}

/**
 * The foot of a Behind the scenes screen, under its scrolling content: the box, or the card that
 * waits in its place. Both keep the box's 720 px measure, so a card lines up with the box it stands
 * in for.
 */
export function FootSlot({
  device,
  className,
  children,
}: {
  device: Device
  className?: string
  children: ReactNode
}) {
  return (
    <div className={cn("pt-2", device === "phone" ? "px-3 pb-6" : "px-7 pb-5", className)}>
      <div className="mx-auto max-w-[720px]">{children}</div>
    </div>
  )
}

/**
 * A sheet over the whole frame: from the bottom edge on a phone, a 520 px card under the top edge on
 * anything wider. It holds a form, a menu or a run read back.
 */
export function BackstageSheet({
  device,
  title,
  sub,
  onClose,
  children,
}: {
  device: Device
  title: string
  sub?: string
  onClose?: () => void
  children: ReactNode
}) {
  return (
    <SheetFrame label={title} onClose={onClose} card={device !== "phone"} className="max-h-[88%] overflow-hidden">
      <header className="flex items-start gap-3 px-5 pt-5 pb-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold">{title}</h2>
          {sub && <p className="text-sm text-muted-foreground">{sub}</p>}
        </div>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-muted hover:bg-accent"
        >
          <XIcon aria-hidden className="size-5" />
        </button>
      </header>
      <div className="flex min-h-0 flex-col gap-4 overflow-y-auto px-5 pb-6">{children}</div>
    </SheetFrame>
  )
}

/** A sheet that asks before something goes: one line on what happens, then yes and no. */
export function ConfirmSheet({
  device,
  title,
  line,
  yes,
  no,
  danger,
  onYes,
  onClose,
}: {
  device: Device
  title: string
  line: string
  yes: string
  no: string
  danger?: boolean
  onYes: () => void
  onClose: () => void
}) {
  return (
    <BackstageSheet device={device} title={title} onClose={onClose}>
      <p className="text-muted-foreground">{line}</p>
      <div className="flex gap-2">
        <PillButton size={44} dark={!danger} danger={danger} className="flex-1" onClick={onYes}>
          {yes}
        </PillButton>
        <PillButton size={44} className="flex-1" onClick={onClose}>
          {no}
        </PillButton>
      </div>
    </BackstageSheet>
  )
}

/** A field in a sheet's form: its name over the control. */
export function SheetField({
  label,
  note,
  children,
}: {
  label: string
  note?: string
  children: ReactNode
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">
        {label} {note && <span className="font-normal text-muted-foreground">{note}</span>}
      </span>
      {children}
    </label>
  )
}

export const INPUT =
  "h-12 w-full rounded-2xl bg-muted px-4 text-base outline-none ring-1 ring-transparent focus:ring-ring"

/** The pill buttons on cards and sheets: ink for the move you'd make, grey for the rest. `wide`
 * fills its row at 48 px, as a sheet's one action does. */
export function PillButton({
  dark,
  danger,
  size = 34,
  wide,
  disabled,
  className,
  children,
  onClick,
  label,
}: {
  dark?: boolean
  danger?: boolean
  size?: 34 | 38 | 44 | 48
  wide?: boolean
  disabled?: boolean
  className?: string
  children: ReactNode
  onClick?: () => void
  label?: string
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold",
        wide && "w-full text-base",
        disabled
          ? "bg-muted-foreground/40 text-background"
          : dark
            ? "bg-foreground text-background hover:bg-foreground/90"
            : danger
              ? "bg-destructive/12 text-destructive-ink hover:bg-destructive/20"
              : "bg-muted text-foreground hover:bg-accent",
        className,
      )}
      style={{ height: wide ? 48 : size }}
    >
      {children}
    </button>
  )
}

/** One move a card offers: its words, ink if it's the one you'd make, and what it does. */
export interface Act {
  /** What the screen does with it, so a change of words changes nothing else. */
  id?: string
  t: string
  dark?: boolean
  label?: string
  go?: () => void
}

/** A card's moves, in a row that wraps. */
export function Acts({
  acts,
  size = 34,
  className,
}: {
  acts: Act[]
  size?: 34 | 38 | 44
  /** Applied to each pill, for a card that sets its pills larger. */
  className?: string
}) {
  return (
    <span className="flex flex-wrap gap-2">
      {acts.map((a) => (
        <PillButton
          key={a.id ?? a.t}
          size={size}
          dark={a.dark}
          label={a.label}
          onClick={a.go}
          className={className}
        >
          {a.t}
        </PillButton>
      ))}
    </span>
  )
}

/** A section's name with its coloured dot and count, as lanes, bands and lists all open. */
export function SectionHead({
  name,
  count,
  dot,
  tone,
  className,
}: {
  name: string
  count?: number
  dot: string
  tone?: Tone
  className?: string
}) {
  return (
    <h2 className={cn("flex items-center gap-2 text-[15px] font-semibold", tone && toneText(tone), className)}>
      <span aria-hidden className={cn("size-2 rounded-full", dot)} />
      {name}
      {count !== undefined && (
        <span className="font-medium text-muted-foreground tabular-nums">{count}</span>
      )}
    </h2>
  )
}
