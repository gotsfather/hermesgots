import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import { useEffect, useRef, useState, type ReactNode } from "react"

/** How long a pointer rests on a rail item before its peek opens. */
export const PEEK_HOVER_MS = 350
/** How long a finger holds a rail item before its peek opens. */
export const PEEK_HOLD_MS = 450
/** The grace a pointer has to cross the gap from the item to its peek. */
const PEEK_LEAVE_MS = 150
/** The room between the rail's edge and its peek. */
const PEEK_GAP_PX = 12
/** How far a held finger may drift before the hold is a scroll instead. */
const HOLD_SLOP_PX = 8

/**
 * When the last peek closed. A pointer running down the rail opens the next one at once rather than
 * waiting out the rest again, as a tooltip group does.
 */
let lastClosedAt = 0

/**
 * An icon rail item, shown as the row the open sidebar draws for it (`peek`), in a card beside it:
 * after a pointer rests on it, after a finger holds it, or while a keyboard's focus is on it. The
 * card's row is a link like the item, so a held item is opened by tapping its peek — the hold that
 * opened it never navigates. Only the collapsed docked sidebar wraps its items in one.
 */
export function RailPeek({ peek, children }: { peek: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLSpanElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const hold = useRef<{ x: number; y: number } | null>(null)
  // A hold opened the peek, so the press it ends in is no tap on the item.
  const held = useRef(false)
  // A keyboard's focus opened it, so focus leaving the item is what closes it.
  const focused = useRef(false)
  const popup = useRef<HTMLDivElement>(null)
  // The peek stands off the rail's own edge, level with its item, so it sits beside the sidebar
  // rather than over it.
  const [railEdge] = useState(() => ({
    getBoundingClientRect: () => {
      const item = anchor.current?.getBoundingClientRect() ?? new DOMRect()
      const rail = anchor.current?.closest("aside")?.getBoundingClientRect()
      return new DOMRect(rail?.right ?? item.right, item.top, 0, item.height)
    },
    get contextElement() {
      return anchor.current ?? undefined
    },
  }))

  const clear = () => window.clearTimeout(timer.current)
  useEffect(() => clear, [])

  const show = () => {
    clear()
    setOpen(true)
  }
  const hide = () => {
    clear()
    focused.current = false
    setOpen((was) => {
      if (was) lastClosedAt = Date.now()
      return false
    })
  }
  const later = (run: () => void, ms: number) => {
    clear()
    timer.current = window.setTimeout(run, ms)
  }

  return (
    <PopoverPrimitive.Root
      open={open}
      onOpenChange={(next) => (next ? show() : hide())}
      modal={false}
    >
      <span
        ref={anchor}
        className="flex w-fit select-none [-webkit-touch-callout:none]"
        data-rail-peek=""
        onPointerEnter={(event) => {
          if (event.pointerType !== "mouse") return
          if (Date.now() - lastClosedAt < PEEK_HOVER_MS) show()
          else later(show, PEEK_HOVER_MS)
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") later(hide, PEEK_LEAVE_MS)
        }}
        onPointerDown={(event) => {
          held.current = false
          if (event.pointerType === "mouse") return hide()
          hold.current = { x: event.clientX, y: event.clientY }
          later(() => {
            held.current = true
            show()
          }, PEEK_HOLD_MS)
        }}
        onPointerMove={(event) => {
          const start = hold.current
          if (!start || open) return
          if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > HOLD_SLOP_PX) {
            hold.current = null
            clear()
          }
        }}
        onPointerUp={() => {
          hold.current = null
          if (!held.current) clear()
        }}
        onPointerCancel={() => {
          hold.current = null
          if (!held.current) clear()
        }}
        // The phone's own long-press menu for a link would stand over the peek.
        onContextMenu={(event) => {
          if (hold.current || held.current) event.preventDefault()
        }}
        onClickCapture={(event) => {
          if (!held.current) return
          held.current = false
          event.preventDefault()
          event.stopPropagation()
        }}
        onFocus={(event) => {
          if (!event.target.matches(":focus-visible")) return
          focused.current = true
          show()
        }}
        // Only the peek a keyboard opened goes with the focus: a tap on a held peek's row moves the
        // focus too, and closing then would take the row away before its press lands.
        onBlur={(event) => {
          if (focused.current && !popup.current?.contains(event.relatedTarget as Node | null))
            hide()
        }}
      >
        {children}
      </span>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Positioner
          className="isolate z-50"
          anchor={railEdge}
          side="right"
          align="center"
          sideOffset={PEEK_GAP_PX}
        >
          <PopoverPrimitive.Popup
            ref={popup}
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
            className="w-64 max-w-(--available-width) origin-(--transform-origin) rounded-2xl bg-popover p-1 text-popover-foreground shadow-2xl ring-1 ring-foreground/5 duration-100 outline-none data-[side=right]:slide-in-from-left-2 dark:ring-foreground/10 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"
          >
            {peek}
          </PopoverPrimitive.Popup>
        </PopoverPrimitive.Positioner>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  )
}
