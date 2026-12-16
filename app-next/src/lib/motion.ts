/**
 * What the app's comings and goings share: how long a layer takes to leave, whether the reader asked
 * for less motion, whether the layer something sits in is leaving (`Presence` in
 * `src/components/presence.tsx`), and changing the page with a slide. The motion itself is in
 * `src/index.css`, under "Things that come and go".
 */
import { createContext, useContext } from "react"
import { flushSync } from "react-dom"

/** How long a layer takes to leave: `--leave` in `src/index.css`. */
export const EXIT_MS = 160

export const reducedMotion = () =>
  typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches

export const ClosingContext = createContext(false)

/** Whether the layer this sits in is on its way out. */
export const useClosing = () => useContext(ClosingContext)

/**
 * Changes the page with the page sliding: forwards (1) or back (-1). Where the browser can't, or
 * reduced motion is on, the page just changes.
 */
export function slidePage(change: () => void | Promise<void>, dir: 1 | -1 = 1) {
  const doc = document as Document & {
    startViewTransition?: (update: () => void | Promise<void>) => unknown
  }
  if (!doc.startViewTransition || reducedMotion()) {
    void change()
    return
  }
  document.documentElement.style.setProperty("--page-dir", String(dir))
  doc.startViewTransition(() => {
    let done: void | Promise<void> = undefined
    flushSync(() => {
      done = change()
    })
    return done
  })
}

/**
 * Switches bots with the sidebar's list sliding out and the new bot's sliding in (`hub-side` in
 * `src/index.css`). Where the browser can't, or reduced motion is on, the bot just changes.
 */
export function swapBot(change: () => void | Promise<void>) {
  const doc = document as Document & {
    startViewTransition?: (update: () => void | Promise<void>) => { finished: Promise<void> }
  }
  if (!doc.startViewTransition || reducedMotion()) {
    void change()
    return
  }
  const root = document.documentElement
  root.dataset.swap = "bot"
  const t = doc.startViewTransition(() => {
    let done: void | Promise<void> = undefined
    flushSync(() => {
      done = change()
    })
    return done
  })
  void t.finished.finally(() => delete root.dataset.swap)
}
