/**
 * Workshop: the sidebar row's five places, by default Threads, Projects, Code, Routines and Rooms.
 * The name is the code's only: the screens show the five with no heading. It never folds away and
 * never scrolls with the threads. The sidebar and the phone's menu pin it at their foot, above you,
 * as five tiles with a dot each; the tablet's rail keeps one square button at its foot that opens
 * the same five as a menu. On a screen whose place is in the sidebar row the tile or button is
 * marked.
 */
import { LayoutGridIcon } from "lucide-react"
import { useState } from "react"

import { cn } from "@/lib/utils"
import { DEFAULT_PLACE_ORDER, placeRow, type HubPlaceId } from "@/lib/place-order"
import { PLACE_LINES, type WorkshopId } from "./menu-data"
import { hubPlace } from "./places"
import { GREEN_FILL, toneText, type Tone } from "./work-marks"

export type { WorkshopId }

export interface WorkshopLine {
  line: string
  tone?: Tone
}

/** A screen's own lines over the registry's; the tiles it doesn't name keep theirs. */
export type WorkshopLines = Partial<Record<HubPlaceId, WorkshopLine>>

/** Which place is open, the live lines, and the sidebar row's places in their order. */
export interface WorkshopProps {
  current?: HubPlaceId
  lines?: WorkshopLines
  /** Opens a place in the sidebar row. */
  onOpen?: (id: HubPlaceId) => void
  /** The sidebar row's five places, in their order; the table's last five when left out. */
  places?: readonly HubPlaceId[]
}

/** What a screen reader hears for the default five: the sidebar shows them with no heading. */
export const PANEL_LABEL = "Pinned: Threads, Projects, Code, Routines and Rooms"

const DEFAULT_SIDEBAR = placeRow(DEFAULT_PLACE_ORDER, 1)

function namesOf(ids: readonly HubPlaceId[]) {
  const names = ids.map((id) => hubPlace(id).name)
  return names.length <= 1
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`
}

function panelLabel(ids: readonly HubPlaceId[]) {
  return `Pinned: ${namesOf(ids)}`
}

function menuLabel(ids: readonly HubPlaceId[]) {
  const names = ids.map((id) => hubPlace(id).name)
  return names.length <= 1
    ? (names[0] ?? "")
    : `Open ${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`
}

/** Every tile quiet: no line and no dot, while nothing reads what the places hold yet. */
// oxlint-disable-next-line react/only-export-components
export const QUIET_WORKSHOP: WorkshopLines = {
  chat: { line: "" },
  canvas: { line: "" },
  research: { line: "" },
  meetings: { line: "" },
  shelf: { line: "" },
  threads: { line: "" },
  projects: { line: "" },
  code: { line: "" },
  routines: { line: "" },
  rooms: { line: "" },
}

const lineOf = (id: HubPlaceId, lines?: WorkshopLines): WorkshopLine => {
  const given = lines && id in lines ? lines[id] : undefined
  if (given) return given
  const demo = PLACE_LINES[id]
  return { line: demo?.line ?? "", tone: demo?.tone }
}

/** A tile's dot: blue needs you, green is running, red is failing, and a quiet tile has none. */
const DOT: Partial<Record<Tone, string>> = {
  info: "bg-info",
  green: GREEN_FILL,
  hub: "bg-(--hub)",
  danger: "bg-destructive",
}

/** The one dot the rail's square carries: red if anything fails, else blue if anything needs you. */
function loudest(ids: readonly HubPlaceId[], lines?: WorkshopLines): string | undefined {
  const tones = ids.map((id) => lineOf(id, lines).tone)
  if (tones.includes("danger")) return DOT.danger
  if (tones.includes("info")) return DOT.info
  return undefined
}

/** The five tiles, pinned at the foot of the sidebar and the phone's menu. */
export function WorkshopPanel({
  current,
  lines,
  onOpen,
  places = DEFAULT_SIDEBAR,
  className,
}: WorkshopProps & { className?: string }) {
  return (
    <div
      role="group"
      aria-label={panelLabel(places)}
      className={cn("shrink-0 rounded-[14px] bg-muted p-1", className)}
    >
      <div className="grid grid-cols-5 gap-1">
        {places.map((id) => {
          const { name, icon: Icon } = hubPlace(id)
          const on = id === current
          const { line, tone } = lineOf(id, lines)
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
  places = DEFAULT_SIDEBAR,
  defaultOpen,
}: WorkshopProps & { defaultOpen?: boolean }) {
  const [open, setOpen] = useState(!!defaultOpen)
  const dot = loudest(places, lines)
  const label = panelLabel(places)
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
          aria-label={menuLabel(places)}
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
            aria-label={label}
            className="absolute bottom-0 left-[72px] z-30 w-[260px] rounded-2xl bg-popover p-1.5 shadow-xl ring-1 ring-border"
          >
            {places.map((id) => {
              const { name, icon: Icon } = hubPlace(id)
              const on = id === current
              const { line, tone } = lineOf(id, lines)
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
