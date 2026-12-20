/**
 * Workshop: Threads, Projects, Code, Routines and Rooms, the five screens one step off the bot's
 * hub. The name is the code's only: the screens show the five with no heading. It never folds away
 * and never scrolls with the threads. The sidebar and the phone's menu pin it at their foot, above
 * you, as five tiles with a dot each; the tablet's rail keeps one square button at its foot that
 * opens the same five as a menu. On a Workshop screen the tile or button for it is marked.
 */
import { LayoutGridIcon } from "lucide-react"
import { useState } from "react"

import { cn } from "@/lib/utils"
import { WORKSHOP, type WorkshopId } from "./menu-data"
import { GREEN_FILL, toneText, type Tone } from "./work-marks"

export type { WorkshopId }

export interface WorkshopLine {
  line: string
  tone?: Tone
}

/** A screen's own tiles over the registry's lines; the tiles it doesn't name keep theirs. */
export type WorkshopLines = Partial<Record<WorkshopId, WorkshopLine>>

/** Which Workshop screen is open, and the live lines that screen knows better than the registry. */
export interface WorkshopProps {
  current?: WorkshopId
  lines?: WorkshopLines
  /** Opens a Workshop screen. */
  onOpen?: (id: WorkshopId) => void
}

/** What a screen reader hears for the five: the sidebar shows them with no heading. */
export const PANEL_LABEL = "Pinned: Threads, Projects, Code, Routines and Rooms"

/** Every tile quiet: no line and no dot, while nothing reads what Workshop holds yet. */
// oxlint-disable-next-line react/only-export-components
export const QUIET_WORKSHOP: WorkshopLines = {
  threads: { line: "" },
  projects: { line: "" },
  code: { line: "" },
  routines: { line: "" },
  rooms: { line: "" },
}

const workshopLine = (id: WorkshopId, lines: WorkshopLines = {}): WorkshopLine => {
  const w = WORKSHOP.find((x) => x.id === id)!
  return lines[id] ?? { line: w.line, tone: w.tone }
}

/** A tile's dot: blue needs you, green is running, red is failing, and a quiet tile has none. */
const DOT: Partial<Record<Tone, string>> = {
  info: "bg-info",
  green: GREEN_FILL,
  hub: "bg-(--hub)",
  danger: "bg-destructive",
}

/** The one dot the rail's square carries: red if anything fails, else blue if anything needs you. */
function loudest(lines?: WorkshopLines): string | undefined {
  const tones = WORKSHOP.map((w) => workshopLine(w.id, lines).tone)
  if (tones.includes("danger")) return DOT.danger
  if (tones.includes("info")) return DOT.info
  return undefined
}

/** The five tiles, pinned at the foot of the sidebar and the phone's menu. */
export function WorkshopPanel({
  current,
  lines,
  onOpen,
  className,
}: WorkshopProps & { className?: string }) {
  return (
    <div
      role="group"
      aria-label={PANEL_LABEL}
      className={cn("shrink-0 rounded-[14px] bg-muted p-1", className)}
    >
      <div className="grid grid-cols-5 gap-1">
        {WORKSHOP.map(({ id, name, icon: Icon }) => {
          const on = id === current
          const { line, tone } = workshopLine(id, lines)
          const dot = tone && DOT[tone]
          return (
            <button
              key={id}
              type="button"
              aria-label={line ? `${name}: ${line}` : name}
              aria-current={on ? "page" : undefined}
              onClick={() => onOpen?.(id)}
              className={cn(
                "flex h-[54px] min-w-0 flex-col items-center justify-center gap-1 rounded-[10px] text-xs whitespace-nowrap",
                on
                  ? "bg-(--hub-soft) font-semibold text-(--hub-fg)"
                  : "font-medium text-foreground hover:bg-accent",
              )}
            >
              <span className="relative">
                <Icon aria-hidden className="size-5" />
                {dot && (
                  <span
                    aria-hidden
                    className={cn(
                      "absolute -top-0.5 -right-1 size-2 rounded-full ring-2 ring-muted",
                      dot,
                    )}
                  />
                )}
              </span>
              <span className="max-w-full truncate px-0.5">{name}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/**
 * The rail's square at its foot. It carries one dot for the loudest tile and opens the five as a
 * menu beside the rail, each with its live line. A click anywhere else closes it.
 */
export function RailWorkshop({
  current,
  lines,
  onOpen,
  defaultOpen,
}: WorkshopProps & { defaultOpen?: boolean }) {
  const [open, setOpen] = useState(!!defaultOpen)
  const dot = loudest(lines)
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
          aria-label="Open Threads, Projects, Code, Routines or Rooms"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className={cn(
            "relative inline-flex size-12 items-center justify-center rounded-[14px]",
            current || open
              ? "bg-(--hub-soft) text-(--hub-fg)"
              : "text-muted-foreground hover:bg-accent",
          )}
        >
          <LayoutGridIcon aria-hidden className="size-5" />
          {dot && (
            <span
              aria-hidden
              className={cn(
                "absolute top-[9px] right-[9px] size-2 rounded-full ring-2 ring-sidebar",
                dot,
              )}
            />
          )}
        </button>
        {open && (
          <div
            role="menu"
            aria-label={PANEL_LABEL}
            className="absolute bottom-0 left-[72px] z-30 w-[260px] rounded-2xl bg-popover p-1.5 shadow-xl ring-1 ring-border"
          >
            {WORKSHOP.map(({ id, name, icon: Icon }) => {
              const on = id === current
              const { line, tone } = workshopLine(id, lines)
              return (
                <button
                  key={id}
                  type="button"
                  role="menuitem"
                  aria-current={on ? "page" : undefined}
                  onClick={() => {
                    setOpen(false)
                    onOpen?.(id)
                  }}
                  className={cn(
                    "flex h-11 w-full items-center gap-3 rounded-xl px-2.5 text-left text-sm whitespace-nowrap",
                    on
                      ? "bg-(--hub-soft) font-semibold text-(--hub-fg)"
                      : "font-medium hover:bg-accent",
                  )}
                >
                  <Icon aria-hidden className="size-[18px] shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{name}</span>
                  {line && (
                    <span className={cn("shrink-0 text-xs font-medium", toneText(tone))}>
                      {line}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        )}
      </div>
    </>
  )
}
