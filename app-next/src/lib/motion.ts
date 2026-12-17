/**
 * What the app's comings and goings share: how long a layer takes to leave, how long the brief
 * reduced-motion fade takes, whether the reader asked for less motion, whether the layer something
 * sits in is leaving (`Presence` in `src/components/presence.tsx`), and changing the page with a
 * slide. The motion itself is in `src/index.css`, under "Things that come and go".
 */
import { createContext, useContext } from "react"
import { flushSync } from "react-dom"

/** How long a layer takes to leave: `--dur-short4` in `src/index.css`. */
export const EXIT_MS = 200

/** How long the reduced-motion fade takes: `--dur-short2` in `src/index.css`. */
export const REDUCED_FADE_MS = 100

export const reducedMotion = () =>
  typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches

export const ClosingContext = createContext(false)

/** Whether the layer this sits in is on its way out. */
export const useClosing = () => useContext(ClosingContext)

type Transition = { finished: Promise<void> }

/**
 * Runs `change` inside a view transition and hands back the transition, or runs it plainly and
 * hands back nothing where the browser can't. `before` runs only when a transition will, so the
 * flags it sets are there for both snapshots.
 */
function transition(change: () => void | Promise<void>, before?: () => void) {
  const doc = document as Document & {
    startViewTransition?: (update: () => void | Promise<void>) => Transition
  }
  if (!doc.startViewTransition) {
    void change()
    return undefined
  }
  before?.()
  return doc.startViewTransition(() => {
    let done: void | Promise<void> = undefined
    flushSync(() => {
      done = change()
    })
    return done
  })
}

/**
 * Changes the page with the page sliding: forwards (1) or back (-1). Where the browser can't, the
 * page just changes.
 */
export function slidePage(change: () => void | Promise<void>, dir: 1 | -1 = 1) {
  transition(change, () => document.documentElement.style.setProperty("--page-dir", String(dir)))
}

/** The bot switch under way; an earlier one that ends late leaves the flag to the newer one. */
let swapping = 0

/**
 * Switches bots with the sidebar's list sliding out and the new bot's sliding in (`hub-side` in
 * `src/index.css`). Where the browser can't, the bot just changes.
 */
export function swapBot(change: () => void | Promise<void>) {
  const root = document.documentElement
  const mine = ++swapping
  const t = transition(change, () => {
    root.dataset.swap = "bot"
  })
  void t?.finished.finally(() => {
    if (swapping === mine) delete root.dataset.swap
  })
}
