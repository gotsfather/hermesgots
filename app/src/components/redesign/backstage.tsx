/**
 * The frame every Behind the scenes screen is drawn in: Projects, Code and Routines. A desktop keeps
 * the 320 px sidebar with Behind the scenes open and the screen's own row marked; a tablet keeps the
 * 80 px rail with the four as icons under the places; a phone has the menu and search buttons on top
 * and no row of places, since these screens sit one step off the bot's hub. Each screen asks for more
 * in a box at its foot, and raises its sheets over the whole frame.
 */
import {
  ArrowLeftIcon,
  ArrowUpIcon,
  CodeXmlIcon,
  FolderIcon,
  HistoryIcon,
  MenuIcon,
  SearchIcon,
  UsersIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"
import { BOTS, THREE, type Bot } from "./bots"
import { CoinFace } from "./coin-face"
import type { Device } from "./device-frame"
import { FloatButton } from "./float-button"
import { HubScope } from "./hub-scope"
import { PLACE_LINES, TONE_CLASS, type LineTone } from "./menu-data"
import { BotCard, PlaceList, Rail, SearchAnywhere, YouRow } from "./sidebar"
import { GREEN_TEXT } from "./work-marks"

export type Backstage = "projects" | "code" | "routines" | "rooms"

export interface BackstageLine {
  line: string
  tone?: LineTone | "green"
}

const ICON: Record<Backstage, LucideIcon> = {
  projects: FolderIcon,
  code: CodeXmlIcon,
  routines: HistoryIcon,
  rooms: UsersIcon,
}

const NAME: Record<Backstage, string> = {
  projects: "Projects",
  code: "Code",
  routines: "Routines",
  rooms: "Rooms",
}

/** Each row's live line, as the boards write it. A screen passes its own row's line over these. */
export const BACKSTAGE_LINES: Record<Backstage, BackstageLine> = {
  projects: { line: "2 need you", tone: "info" },
  code: { line: "1 needs you", tone: "info" },
  routines: { line: "1 failing", tone: "danger" },
  rooms: { line: "1" },
}

const toneClass = (tone?: BackstageLine["tone"]) =>
  tone === "green" ? GREEN_TEXT : TONE_CLASS[tone ?? "muted"]

/** Behind the scenes, open, with the screen you are on marked. */
export function BackstageNav({
  current,
  lines = BACKSTAGE_LINES,
}: {
  current?: Backstage
  lines?: Record<Backstage, BackstageLine>
}) {
  return (
    <nav aria-label="Behind the scenes" className="flex flex-col">
      <h3 className="px-3 pt-2 pb-1 text-[13px] font-semibold text-muted-foreground">
        Behind the scenes
      </h3>
      {(Object.keys(ICON) as Backstage[]).map((id) => {
        const Icon = ICON[id]
        const on = id === current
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
            <span className="flex-1">{NAME[id]}</span>
            {lines[id].line && (
              <span className={cn("text-xs font-medium", toneClass(lines[id].tone))}>
                {lines[id].line}
              </span>
            )}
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
      {(Object.keys(ICON) as Backstage[]).map((id) => {
        const Icon = ICON[id]
        const on = id === current
        return (
          <button
            key={id}
            type="button"
            aria-label={NAME[id]}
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
  current: Backstage
  /** The bot whose screen this is. A super agent draws every bot's work in one. */
  bot?: Bot
  superAgent?: boolean
  lines?: Record<Backstage, BackstageLine>
  /** The box at the screen's foot, under its scrolling content. */
  foot?: ReactNode
  /** Sheets, menus and toasts, drawn over the whole frame. */
  over?: ReactNode
  children: ReactNode
}

export function BackstageShell({
  device,
  current,
  bot = BOTS[0],
  superAgent,
  lines,
  foot,
  over,
  children,
}: ShellProps) {
  const column = (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      {foot}
    </div>
  )
  return (
    <HubScope bot={bot} className="relative flex size-full bg-background text-foreground">
      {device === "desktop" && (
        <aside
          aria-label="Sidebar"
          className="flex h-full w-80 shrink-0 flex-col gap-3 overflow-y-auto border-r border-border bg-sidebar p-3"
        >
          <BotCard bot={bot} superAgent={superAgent} />
          <SearchAnywhere bot={bot} />
          <PlaceList lines={PLACE_LINES} />
          <BackstageNav current={current} lines={lines} />
          <div className="mt-auto">
            <YouRow collapse />
          </div>
        </aside>
      )}
      {device === "tablet" && (
        <Rail
          bot={bot}
          lines={PLACE_LINES}
          face={
            superAgent ? (
              <CoinFace coin={bot} members={THREE} size={44} label="Everyone" />
            ) : undefined
          }
        >
          <RailBackstage current={current} />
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
  const typed = value.trim().length > 0
  return (
    <div className={cn("pt-2", device === "phone" ? "px-3 pb-6" : "px-7 pb-5", className)}>
      <form
        className="mx-auto flex h-14 max-w-[720px] items-center gap-1.5 rounded-[28px] bg-muted pr-2 pl-2 shadow-sm ring-1 ring-border"
        onSubmit={(e) => {
          e.preventDefault()
          if (typed) onSend?.()
        }}
      >
        {before}
        <input
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          placeholder={label}
          aria-label={label}
          className="min-w-0 flex-1 bg-transparent px-2 text-base outline-none placeholder:text-muted-foreground"
        />
        {after}
        {send ?? (
          <button
            type="submit"
            aria-label="Send"
            disabled={!typed}
            className={cn(
              "inline-flex size-10 shrink-0 items-center justify-center rounded-full text-background",
              typed ? "bg-foreground" : "bg-muted-foreground/40",
            )}
          >
            <ArrowUpIcon aria-hidden className="size-5" />
          </button>
        )}
      </form>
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
  const phone = device === "phone"
  return (
    <div
      className={cn("absolute inset-0 z-30 flex", phone ? "items-end" : "items-start justify-center pt-14")}
      onKeyDown={(e) => e.key === "Escape" && onClose?.()}
    >
      <div aria-hidden className="absolute inset-0 bg-foreground/25" onClick={onClose} />
      <section
        role="dialog"
        aria-label={title}
        className={cn(
          "relative flex max-h-[88%] flex-col overflow-hidden bg-popover shadow-xl",
          phone ? "w-full rounded-t-[28px]" : "w-[520px] rounded-3xl ring-1 ring-border",
        )}
      >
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
      </section>
    </div>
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

/** The pill buttons on cards and sheets: ink for the move you'd make, grey for the rest. */
export function PillButton({
  dark,
  danger,
  size = 34,
  className,
  children,
  onClick,
  label,
}: {
  dark?: boolean
  danger?: boolean
  size?: 34 | 38 | 44
  className?: string
  children: ReactNode
  onClick?: () => void
  label?: string
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold",
        dark
          ? "bg-foreground text-background hover:bg-foreground/90"
          : danger
            ? "bg-destructive/12 text-destructive-ink hover:bg-destructive/20"
            : "bg-muted text-foreground hover:bg-accent",
        className,
      )}
      style={{ height: size }}
    >
      {children}
    </button>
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
  tone?: string
  className?: string
}) {
  return (
    <h2 className={cn("flex items-center gap-2 text-[15px] font-semibold", tone, className)}>
      <span aria-hidden className={cn("size-2 rounded-full", dot)} />
      {name}
      {count !== undefined && (
        <span className="font-medium text-muted-foreground tabular-nums">{count}</span>
      )}
    </h2>
  )
}
