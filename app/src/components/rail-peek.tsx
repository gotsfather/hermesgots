import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react"

import { PopoverContent } from "@/components/ui/popover"
import { HOLD_MS, IDLE, holdsMenu, opensAtOnce, stepHold, type HoldEvent } from "@/lib/press-hold"

/** How long a pointer rests on a rail item before its peek opens. */
export const PEEK_HOVER_MS = 350
/** The grace a pointer has to cross the gap from the item to its peek. */
const PEEK_LEAVE_MS = 150
/** The room between the rail's edge and its peek. */
const PEEK_GAP_PX = 12

interface Group {
  /** The rail's right edge, measured when the rail's box changes rather than on every placement. */
  edge: () => number
  /** A peek of this rail closed. */
  closed: () => void
  /** Whether a pointer arriving now is running down the rail, so its peek opens at once. */
  runningDown: () => boolean
}

const RailPeekContext = createContext<Group | null>(null)

/**
 * The rail every `RailPeek` inside it stands beside: its edge is where a peek is placed, and its
 * peeks are one group, as a tooltip group is. `rail` is the element whose right edge the peeks clear.
 */
export function RailPeekGroup({
  rail,
  children,
}: {
  rail: RefObject<HTMLElement | null>
  children: ReactNode
}) {
  const edge = useRef(0)
  const lastClosedAt = useRef(0)
  useEffect(() => {
    const element = rail.current
    if (!element) return
    const measure = () => (edge.current = element.getBoundingClientRect().right)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [rail])
  const group = useMemo<Group>(
    () => ({
      edge: () => edge.current,
      closed: () => (lastClosedAt.current = Date.now()),
      runningDown: () => opensAtOnce(lastClosedAt.current, Date.now(), PEEK_HOVER_MS),
    }),
    [],
  )
  return <RailPeekContext.Provider value={group}>{children}</RailPeekContext.Provider>
}

/** How the peek was opened, which decides what closes it. */
type OpenedBy = "hover" | "hold" | "focus"

/**
 * An icon rail item, shown as the row the open sidebar draws for it (`peek`), in a card beside the
 * rail: after a pointer rests on it, after a finger holds it, or while a keyboard's focus is on it.
 * The card's row is a link like the item, so a held item is opened by tapping its peek — the hold
 * that opened it never navigates (`lib/press-hold.ts`). Only the collapsed docked sidebar wraps its
 * items in one, inside a `RailPeekGroup`.
 *
 * A Popover rather than the app's `HoverCard`: a preview card opens on hover and focus alone, and a
 * tablet's rail has to answer a held finger with the same card, so the one surface takes all three
 * and the hover's dwell and grace are timed here.
 */
export function RailPeek({ peek, children }: { peek: ReactNode; children: ReactNode }) {
  const group = useContext(RailPeekContext)
  if (!group) throw new Error("RailPeek is drawn inside a RailPeekGroup")
  const [openedBy, setOpenedBy] = useState<OpenedBy | null>(null)
  const anchor = useRef<HTMLSpanElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const hold = useRef(IDLE)
  // The state's twin for the timers, which run the closures of the render that armed them.
  const shown = useRef<OpenedBy | null>(null)

  // Off the rail's edge, level with the item: the item's own rect for the height, the group's
  // measured edge for the side.
  const railEdge = useMemo(
    () => ({
      getBoundingClientRect: () => {
        const item = anchor.current!.getBoundingClientRect()
        return new DOMRect(group.edge(), item.top, 0, item.height)
      },
      get contextElement() {
        return anchor.current ?? undefined
      },
    }),
    [group],
  )

  const clear = () => window.clearTimeout(timer.current)
  useEffect(() => clear, [])
  const later = (run: () => void, ms: number) => {
    clear()
    timer.current = window.setTimeout(run, ms)
  }

  const show = (by: OpenedBy) => {
    clear()
    shown.current = by
    setOpenedBy(by)
  }
  const hide = () => {
    clear()
    if (shown.current === null) return
    shown.current = null
    group.closed()
    setOpenedBy(null)
  }

  const feed = (event: HoldEvent) => {
    const step = stepHold(hold.current, event)
    hold.current = step.hold
    if (step.arm) later(() => feed({ type: "elapsed" }), HOLD_MS)
    if (step.disarm) clear()
    if (step.fire) show("hold")
    return step
  }

  return (
    <PopoverPrimitive.Root
      open={openedBy !== null}
      onOpenChange={(next) => (next ? show("hover") : hide())}
      modal={false}
    >
      <span
        ref={anchor}
        className="flex w-fit select-none [-webkit-touch-callout:none]"
        data-rail-peek=""
        onPointerEnter={(event) => {
          if (event.pointerType !== "mouse") return
          if (group.runningDown()) show("hover")
          else later(() => show("hover"), PEEK_HOVER_MS)
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") later(hide, PEEK_LEAVE_MS)
        }}
        onPointerDown={(event) => {
          const touch = event.pointerType !== "mouse"
          feed({ type: "down", touch, x: event.clientX, y: event.clientY })
          // A mouse press is a press on the item: the peek it was reading goes.
          if (!touch) hide()
        }}
        onPointerMove={(event) => feed({ type: "move", x: event.clientX, y: event.clientY })}
        onPointerUp={() => feed({ type: "up" })}
        onPointerCancel={() => feed({ type: "up" })}
        // The phone's own long-press menu for a link would stand over the peek.
        onContextMenu={(event) => {
          if (holdsMenu(hold.current)) event.preventDefault()
        }}
        onClickCapture={(event) => {
          if (!feed({ type: "click" }).swallow) return
          event.preventDefault()
          event.stopPropagation()
        }}
        onFocus={(event) => {
          if (event.target.matches(":focus-visible")) show("focus")
        }}
        // Only the peek a keyboard opened goes with the focus: a tap on a held peek's row moves the
        // focus too, and closing then would take the row away before its press lands.
        onBlur={(event) => {
          if (
            shown.current === "focus" &&
            !popup.current?.contains(event.relatedTarget as Node | null)
          )
            hide()
        }}
      >
        {children}
      </span>
      <PopoverContent
        ref={popup}
        anchor={railEdge}
        side="right"
        sideOffset={PEEK_GAP_PX}
        data-slot="rail-peek"
        initialFocus={false}
        finalFocus={false}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") clear()
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") later(hide, PEEK_LEAVE_MS)
        }}
        // The peek's row is a way onto its item, so pressing it is done with the peek.
        onClick={hide}
        className="w-64 p-1"
      >
        {peek}
      </PopoverContent>
    </PopoverPrimitive.Root>
  )
}
