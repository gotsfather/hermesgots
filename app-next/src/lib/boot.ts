/**
 * The intro: `#boot` in `index.html` holds the Face mark over the page from the first paint, where
 * the Android splash left it, until the app has drawn its first real screen, then lifts away while
 * the app fades in under it. A screen with nothing to show yet draws `Mark`, which holds the intro
 * (`useBootHold`). It never waits on a screen that has drawn, a chat's skeleton included: the
 * intro only covers the stand-ins, so it costs nothing but its own crossfade.
 */
import { useLayoutEffect } from "react"

import { reducedMotion } from "./motion.ts"

/** How long the mark sits still before it starts breathing, so a slow start never looks frozen. */
const WAIT_MS = 700

/** `boot-out` in `index.html`, with a beat to spare. */
const LEAVE_MS = 300

/** On the web the mark scales in at the first paint (`boot-in`); the intro lets it land first. */
const ENTER_MS = 300

let holds = 0
let started = false
let check: (() => void) | undefined

/** Keeps the intro up while the calling screen is a stand-in. */
export function useBootHold() {
  useLayoutEffect(() => {
    holds++
    return () => {
      holds--
      if (holds === 0) check?.()
    }
  }, [])
}

/** Lifts the intro once the first real screen has drawn. Call once, after the first render. */
export function startBoot() {
  const boot = document.getElementById("boot")
  if (!boot || started) return
  started = true
  const t0 = performance.now()
  const waiting = window.setTimeout(() => boot.setAttribute("data-waiting", ""), WAIT_MS)
  let leaving = false

  const leave = () => {
    if (leaving) return
    leaving = true
    check = undefined
    window.clearTimeout(waiting)
    const root = document.getElementById("root")
    if (reducedMotion()) {
      boot.setAttribute("data-leaving", "")
    } else {
      // Starts the app's fade-in in the same frame as the intro's exit, so the two cross.
      root?.setAttribute("data-arriving", "")
      boot.setAttribute("data-leaving", "")
      root?.addEventListener("animationend", () => root.removeAttribute("data-arriving"), {
        once: true,
      })
    }
    window.setTimeout(() => boot.remove(), LEAVE_MS)
  }

  // A stand-in's release and the screen it gives way to land in one commit, so the next frame has the
  // screen. A redirect draws `Mark` beside its `Navigate`, since a bare one draws nothing until it
  // lands. On the web the mark finishes scaling in first.
  check = () =>
    requestAnimationFrame(() => {
      if (holds > 0 || leaving) return
      const entering = document.documentElement.hasAttribute("data-boot-native")
        ? 0
        : ENTER_MS - (performance.now() - t0)
      if (entering <= 0) leave()
      else window.setTimeout(() => holds === 0 && leave(), entering)
    })
  check()
}
