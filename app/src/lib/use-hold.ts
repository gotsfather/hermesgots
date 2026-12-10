/**
 * A held finger, wired: the rule `press-hold.ts` holds, the timer it needs, the pointer events it
 * reads, and the press a hold swallows. One hook, so the two surfaces that answer a hold — the
 * icon rail's peek and a list row that starts a selection — read the same rule and no second copy
 * of the timer drifts from it.
 *
 * The handlers go on whatever the row's own press stands on — a link, a button, a wrapper — since
 * the hold is a property of the press, not of the element. A hold never navigates: the click that
 * follows it is swallowed here, once, so every caller gets that for free.
 *
 * `enabled` turns the whole rule off for a row that answers a press some other way (a row already
 * in selection mode, whose press toggles rather than navigates), and `onPress` is told every press
 * the moment it goes down, for a caller that has its own reaction to a finger arriving.
 */
import { useEffect, useRef, type MouseEvent, type PointerEvent } from "react"

import { HOLD_MS, IDLE, holdsMenu, stepHold, type Hold, type HoldEvent } from "./press-hold"

export interface HoldHandlers {
  onPointerDown: (event: PointerEvent<HTMLElement>) => void
  onPointerMove: (event: PointerEvent<HTMLElement>) => void
  onPointerUp: () => void
  onPointerCancel: () => void
  onContextMenu: (event: MouseEvent<HTMLElement>) => void
  onClickCapture: (event: MouseEvent<HTMLElement>) => void
}

/**
 * The class a held surface keeps the platform's own menus off with: Android draws its menu over a
 * held link, and iOS keeps its callout off. Every caller of this hook wears it.
 */
export const HOLD_CALLOUT = "select-none [-webkit-touch-callout:none]"

export function useHold(
  fired: () => void,
  { onPress, enabled = true }: { onPress?: (touch: boolean) => void; enabled?: boolean } = {},
): HoldHandlers {
  const timer = useRef<number | undefined>(undefined)
  const hold = useRef<Hold>(IDLE)
  // The held callback's twin, so the timer runs the newest one rather than the render that armed it.
  const onHold = useRef(fired)
  useEffect(() => {
    onHold.current = fired
  }, [fired])
  // A timer outlives the render that armed it, so a surface that unmounts mid-hold — a row a write
  // takes away, a rail that closes — must take it: left armed, it fires into a screen with no row to
  // draw the pick on.
  // The page-wide guard a touch press stands up, so a surface that unmounts mid-press takes it too.
  const unguard = useRef<(() => void) | undefined>(undefined)
  useEffect(
    () => () => {
      window.clearTimeout(timer.current)
      unguard.current?.()
    },
    [],
  )

  const clear = () => window.clearTimeout(timer.current)
  /**
   * A held finger is the platform's own gesture for selecting text, and the class alone cannot stop
   * it: a hold that opens a selection redraws the row it was held on — a link becomes a pick — so the
   * phone's long press lands on an element the finger never went down on. So while a touch press is
   * under way no text on the page may start a selection, and whatever the platform managed to select
   * before the hold fired is dropped.
   */
  const guard = () => {
    unguard.current?.()
    const refuse = (event: Event) => event.preventDefault()
    // The finger's lift is heard by the page as well as the row: a row redrawn mid-press may never
    // see the lift that ends it, and a guard left standing would keep the page from selecting at all.
    const lifted = () => unguard.current?.()
    document.addEventListener("selectstart", refuse, true)
    document.addEventListener("pointerup", lifted, true)
    document.addEventListener("pointercancel", lifted, true)
    unguard.current = () => {
      document.removeEventListener("selectstart", refuse, true)
      document.removeEventListener("pointerup", lifted, true)
      document.removeEventListener("pointercancel", lifted, true)
      unguard.current = undefined
    }
  }
  const feed = (event: HoldEvent) => {
    const step = stepHold(hold.current, event)
    hold.current = step.hold
    if (step.arm) {
      clear()
      timer.current = window.setTimeout(() => feed({ type: "elapsed" }), HOLD_MS)
    }
    if (step.disarm) clear()
    if (step.fire) {
      window.getSelection()?.removeAllRanges()
      onHold.current()
    }
    return step
  }

  return {
    onPointerDown: (event) => {
      if (!enabled) return
      const touch = event.pointerType !== "mouse"
      onPress?.(touch)
      if (touch) guard()
      feed({ type: "down", touch, x: event.clientX, y: event.clientY })
    },
    onPointerMove: (event) => {
      if (!enabled) return
      feed({ type: "move", x: event.clientX, y: event.clientY })
    },
    onPointerUp: () => {
      if (!enabled) return
      feed({ type: "up" })
    },
    onPointerCancel: () => {
      if (!enabled) return
      feed({ type: "up" })
    },
    onContextMenu: (event) => {
      if (holdsMenu(hold.current)) event.preventDefault()
    },
    onClickCapture: (event) => {
      if (!enabled) return
      if (!feed({ type: "click" }).swallow) return
      event.preventDefault()
      event.stopPropagation()
    },
  }
}
