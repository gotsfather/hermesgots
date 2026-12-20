/**
 * The stack of open overlays and the history entry each one takes.
 *
 * Every overlay that opens through `useOverlayOpen` registers here while it is open. The stack
 * lets one rule close the frontmost layer: the browser's back (the entry makes back close the
 * sheet instead of leaving its page), Android's back button, and the web's Escape path all end
 * in the same dismissal. A layer leaves the stack when its own effect cleans up; the history
 * entry it pushed is stepped off once, unless the browser's pop already took it.
 */

const ENTRY = "gotsOverlay"

interface Layer {
  token: string
  close: () => void
  popped: boolean
}

/** A detached layer's entry, waiting one task to see whether the overlay replacing it takes it. */
interface Released {
  token: string
}

const layers: Layer[] = []
let next = 0
let listening = false
let released: Released | null = null

function tokenNow(): string | undefined {
  if (typeof window === "undefined") return undefined
  const state = window.history.state as Record<string, unknown> | null
  const token = state?.[ENTRY]
  return typeof token === "string" ? token : undefined
}

function stepOff(one: Released) {
  if (released !== one) return
  released = null
  if (tokenNow() === one.token) window.history.back()
}

function onPop() {
  const top = layers[layers.length - 1]
  if (!top || tokenNow() === top.token) return
  top.popped = true
  layers.pop()
  top.close()
}

function listen() {
  if (listening || typeof window === "undefined" || typeof window.addEventListener !== "function")
    return
  listening = true
  window.addEventListener("popstate", onPop)
}

export interface OverlayLayer {
  /** Removes this layer when its component leaves and steps off the history entry it took. */
  detach: () => void
}

/** Registers an open overlay and gives it a history entry; `close` is called when back pops it. */
export function registerOverlay(close: () => void): OverlayLayer {
  const token = String(++next)
  const layer: Layer = { token, close, popped: false }
  layers.push(layer)
  listen()
  if (typeof window !== "undefined") {
    const state = (window.history.state as Record<string, unknown> | null) ?? {}
    // A menu that closes to open a page hands its entry over: the page replaces the entry instead
    // of pushing a second one that the closing layer's queued back would then pop.
    const handed = released
    released = null
    if (handed && tokenNow() === handed.token)
      window.history.replaceState({ ...state, [ENTRY]: token }, "")
    else window.history.pushState({ ...state, [ENTRY]: token }, "")
  }
  return {
    detach: () => {
      const at = layers.indexOf(layer)
      if (at >= 0) layers.splice(at, 1)
      if (layer.popped || typeof window === "undefined" || tokenNow() !== token) return
      // Wait for the effects this commit mounts: an overlay opened in the same turn takes this
      // entry over; otherwise the entry is stepped off once the turn ends.
      const one: Released = { token }
      released = one
      queueMicrotask(() => stepOff(one))
    },
  }
}

/** Closes the frontmost registered overlay, as a system back press does. Returns whether one was open. */
export function closeTopOverlay(): boolean {
  const top = layers.pop()
  if (!top) return false
  top.close()
  return true
}

/** How many registered overlays are open, for the tests that need the stack's order. */
export function openOverlayCount(): number {
  return layers.length
}

/** A navigation leaves the overlay entries before it adds the destination's entry. */
export function leaveOverlays(): Promise<void> | undefined {
  const top = layers[layers.length - 1]
  if (!top || tokenNow() !== top.token) return
  const leaving = layers.splice(0)
  for (const layer of leaving) layer.popped = true
  return new Promise((resolve) => {
    window.addEventListener("popstate", () => resolve(), { once: true })
    for (const layer of leaving.toReversed()) layer.close()
    window.history.go(-leaving.length)
  })
}
