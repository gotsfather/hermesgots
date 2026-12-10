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
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const clear = () => window.clearTimeout(timer.current)
  const feed = (event: HoldEvent) => {
    const step = stepHold(hold.current, event)
    hold.current = step.hold
    if (step.arm) {
      clear()
      timer.current = window.setTimeout(() => feed({ type: "elapsed" }), HOLD_MS)
    }
    if (step.disarm) clear()
    if (step.fire) onHold.current()
    return step
  }

  return {
    onPointerDown: (event) => {
      if (!enabled) return
      const touch = event.pointerType !== "mouse"
      onPress?.(touch)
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
