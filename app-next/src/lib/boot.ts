/**
 * The intro: `#boot` in `index.html` holds the Face mark over the page from the first paint, where
 * the Android splash left it, until the app has drawn its first real screen, then lifts away while
 * the app fades in under it. A screen with nothing to show yet draws `Mark`, which holds the intro
 * (`useBootHold`); a chat still reading its device copy holds it too (`useHoldPage`). Nothing here
 * delays a screen that has drawn: the intro only covers the stand-ins.
 */
import { useLayoutEffect } from "react"

import { pageDrawn, reducedMotion } from "./motion.ts"

/** How long the intro waits on a chat drawing its device copy once the stand-ins are gone. */
const DRAW_CAP_MS = 800

/** How long the mark sits still before it starts breathing, so a slow start never looks frozen. */
const WAIT_MS = 700

/** `boot-out` in `index.html`, with a beat to spare. */
const LEAVE_MS = 400

/** How long no stand-in must be up before the intro lifts, so a hand-over between two is no gap. */
const SETTLE_MS = 60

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

  // A stand-in's release and the screen it gives way to land in one commit, and that screen's own
  // hold (a chat reading its copy) registers in the same commit's layout effects: the next frame
  // sees both.
  check = () =>
    requestAnimationFrame(() => {
      if (holds > 0 || leaving) return
      void pageDrawn(DRAW_CAP_MS).then(() => {
        if (holds > 0) return
        const entering = document.documentElement.hasAttribute("data-boot-native")
          ? 0
          : ENTER_MS - (performance.now() - t0)
        // The screen has drawn; one more frame puts it on the glass before the intro lifts. A
        // stand-in that came up meanwhile keeps it, and lifts it when it goes.
        window.setTimeout(
          () => requestAnimationFrame(() => holds === 0 && leave()),
          Math.max(SETTLE_MS, entering),
        )
      })
    })
  check()
}
