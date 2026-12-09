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

const PEEK_HOVER_MS = 350
const PEEK_CROSSING_MS = 150
const PEEK_GAP_PX = 12

interface Group {
  edge: () => number
  opened: () => void
  closed: () => void
  runningDown: () => boolean
}

const RailPeekContext = createContext<Group | null>(null)

/**
 * The rail every `RailPeek` inside it stands beside: its right edge, measured when its box changes,
 * is where a peek is placed, and its peeks are one group, as a tooltip group is.
 */
export function RailPeekGroup({
  rail,
  children,
}: {
  rail: RefObject<HTMLElement | null>
  children: ReactNode
}) {
  const edge = useRef(0)
  const state = useRef({ open: 0, lastClosedAt: 0 })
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
      opened: () => (state.current.open += 1),
      closed: () => {
        state.current.open = Math.max(0, state.current.open - 1)
        state.current.lastClosedAt = Date.now()
      },
      runningDown: () => opensAtOnce(state.current, Date.now(), PEEK_HOVER_MS),
    }),
    [],
  )
  return <RailPeekContext.Provider value={group}>{children}</RailPeekContext.Provider>
}

type OpenedBy = "hover" | "hold" | "focus"

/**
 * An icon rail item, shown as the row the open sidebar draws for it (`peek`), in a card beside the
 * rail: after a pointer rests on it, after a finger holds it, or while a keyboard's focus is on it.
 * The card's row is a link like the item, so a held item is opened by tapping its peek — the hold
 * that opened it never navigates (`lib/press-hold.ts`). Drawn inside a `RailPeekGroup`.
 *
 * A Popover rather than the app's `HoverCard`: a preview card opens on hover and focus alone, and a
 * tablet's rail has to answer a held finger with the same card, so the one surface takes all three
 * and the hover's dwell and grace are timed here. The popover is mounted on the item's first sign of
 * intent, so a rail of many rows holds one or two rather than one each.
 */
export function RailPeek({ peek, children }: { peek: () => ReactNode; children: ReactNode }) {
  const group = useContext(RailPeekContext)
  if (!group) throw new Error("RailPeek is drawn inside a RailPeekGroup")
  const [armed, setArmed] = useState(false)
  const [openedBy, setOpenedBy] = useState<OpenedBy | null>(null)
  const anchor = useRef<HTMLSpanElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const hold = useRef(IDLE)
  // The state's twin for the timers, which run the closures of the render that armed them.
  const shown = useRef<OpenedBy | null>(null)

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
  const later = (run: () => void, ms: number) => {
    clear()
    timer.current = window.setTimeout(run, ms)
  }
  useEffect(
    () => () => {
      window.clearTimeout(timer.current)
      if (shown.current !== null) group.closed()
    },
    [group],
  )

  const show = (by: OpenedBy) => {
    clear()
    if (shown.current === null) group.opened()
    shown.current = by
    setArmed(true)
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
    <>
      <span
        ref={anchor}
        className="flex w-fit select-none [-webkit-touch-callout:none]"
        data-rail-peek=""
        onPointerEnter={(event) => {
          if (event.pointerType !== "mouse") return
          setArmed(true)
          if (group.runningDown()) show("hover")
          else later(() => show("hover"), PEEK_HOVER_MS)
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") later(hide, PEEK_CROSSING_MS)
        }}
        onPointerDown={(event) => {
          const touch = event.pointerType !== "mouse"
          feed({ type: "down", touch, x: event.clientX, y: event.clientY })
          if (touch) setArmed(true)
          else hide()
        }}
        onPointerMove={(event) => feed({ type: "move", x: event.clientX, y: event.clientY })}
        onPointerUp={() => feed({ type: "up" })}
        onPointerCancel={() => feed({ type: "up" })}
        // Android draws its own menu over a held link; iOS's callout is kept off by the class above.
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
        // A tap on a held peek's row moves the focus too, and closing then would take the row away
        // before its press lands: only the peek the keyboard opened goes with the focus.
        onBlur={(event) => {
          const into = popup.current?.contains(event.relatedTarget as Node | null)
          if (shown.current === "focus" && !into) hide()
        }}
      >
        {children}
      </span>
      {armed && (
        <PopoverPrimitive.Root
          open={openedBy !== null}
          onOpenChange={(next) => (next ? show("hover") : hide())}
          modal={false}
        >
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
              if (event.pointerType === "mouse") later(hide, PEEK_CROSSING_MS)
            }}
            onClick={hide}
            className="w-64 p-1"
          >
            {peek()}
          </PopoverContent>
        </PopoverPrimitive.Root>
      )}
    </>
  )
}
