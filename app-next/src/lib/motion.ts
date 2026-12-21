/**
 * What the app's comings and goings share: how long a layer takes to leave, how long the brief
 * reduced-motion fade takes, whether the reader asked for less motion, whether the layer something
 * sits in is leaving (`Presence` in `src/components/presence.tsx`), changing the page with an
 * M3 pattern, and swapping tabs or bots laterally. The motion itself is in `src/index.css`, under
 * "Things that come and go".
 */
import { createContext, useContext, useSyncExternalStore } from "react"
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

/** The M3 pattern a page change runs: top fades through, forward and back slide. */
export type PagePattern = "top" | "forward" | "back" | "settings"

/** The move a history pop runs: a page pattern or the bot face's container transform. */
export type PageMotion =
  { kind: "page"; pattern: PagePattern; dir: 1 | -1 } | { kind: "face"; dir: "forward" | "back" }

/** The page transition under way; an earlier one ending late leaves the flag to the newer one. */
let paging = 0

/**
 * Runs a history pop inside a view transition, setting the flag its CSS pattern reads before the old
 * snapshot. The update callback waits for the route's next commit. An explicit page, face or swap
 * transition already running owns the snapshot, so a pop under it starts none. Returns whether the
 * pop started a transition.
 */
export function runHistoryPop(motion: PageMotion, wait: () => void | Promise<void>): boolean {
  const doc = document as Document & {
    startViewTransition?: (update: () => void | Promise<void>) => Transition
  }
  const root = document.documentElement
  if (!doc.startViewTransition) return false
  if (root.dataset.page || root.dataset.morph || root.dataset.swap) return false
  if (motion.kind === "face") {
    const mine = ++morphing
    root.dataset.morph = "face"
    root.dataset.morphDir = motion.dir
    const t = doc.startViewTransition(() => wait())
    void t?.finished.finally(() => {
      if (morphing !== mine) return
      delete root.dataset.morph
      delete root.dataset.morphDir
    })
    return true
  }
  const mine = ++paging
  root.dataset.page = motion.pattern
  root.style.setProperty("--page-dir", String(motion.dir))
  const t = doc.startViewTransition(() => wait())
  void t?.finished.finally(() => {
    if (paging === mine) delete root.dataset.page
  })
  return true
}

/**
 * Changes the page with its M3 pattern, set as `data-page` on the root, and its slide direction in
 * `--page-dir`. Where the browser can't, the page just changes.
 */
export function changePage(
  change: () => void | Promise<void>,
  pattern: PagePattern,
  dir: 1 | -1 = pattern === "back" ? -1 : 1,
) {
  const root = document.documentElement
  const mine = ++paging
  const t = transition(change, () => {
    root.dataset.page = pattern
    root.style.setProperty("--page-dir", String(dir))
  })
  void t?.finished.finally(() => {
    if (paging === mine) delete root.dataset.page
  })
}

/** The container transform under way; an earlier one that ends late leaves the flag to the newer one. */
let morphing = 0

let coinFlying = false
const coinListeners = new Set<() => void>()

function rememberCoinFlying(on: boolean) {
  if (coinFlying === on) return
  coinFlying = on
  for (const listener of coinListeners) listener()
}

/**
 * Whether the start's coin is still flying into a thread header (`morphCoin`). While it flies, a
 * phone thread header keeps its pill the same element whatever state arrives: swapping the pill for
 * a button removes the named coin from the DOM, and a removed named element skips the transition.
 */
export function useCoinFlying(): boolean {
  return useSyncExternalStore(
    (listener) => {
      coinListeners.add(listener)
      return () => coinListeners.delete(listener)
    },
    () => coinFlying,
    () => false,
  )
}

/**
 * Runs a container transform: the shared element persists while the page behind fades through
 * (`data-morph` on the root, with `data-morph-dir` where the move has a direction). Where the
 * browser can't, the change just runs.
 */
function morph(
  kind: "face" | "coin",
  change: () => void | Promise<void>,
  dir?: "forward" | "back",
) {
  const root = document.documentElement
  let mine: number | undefined
  const t = transition(change, () => {
    mine = ++morphing
    root.dataset.morph = kind
    if (dir) root.dataset.morphDir = dir
    else delete root.dataset.morphDir
    if (kind === "coin") rememberCoinFlying(true)
  })
  void t?.finished.finally(() => {
    if (mine !== undefined && morphing === mine) {
      delete root.dataset.morph
      delete root.dataset.morphDir
      if (kind === "coin") rememberCoinFlying(false)
    }
  })
}

/**
 * Opens or leaves the bot's profile with Material's container transform: the face grows between the
 * page header and its place on the profile while the rest of the page fades through behind it
 * (`data-morph="face"` in `src/index.css`). Where the browser can't, the page just changes.
 */
export function morphFace(change: () => void | Promise<void>, dir: "forward" | "back" = "forward") {
  morph("face", change, dir)
}

/**
 * The first send of a new session: the start page's own coin flies into the thread header the send
 * creates, and the page behind fades through (`data-morph="coin"` in `src/index.css`). Where the
 * browser can't, the page just changes.
 */
export function morphCoin(change: () => void | Promise<void>) {
  morph("coin", change)
}

/** The lateral swap under way; an earlier one that ends late leaves the flag to the newer one. */
let swapping = 0

/** The tab body named for the swap in progress, so a second body never shares its name. */
let swappingBody: HTMLElement | null = null

function swap(
  change: () => void | Promise<void>,
  kind: "bot" | "tabs",
  dir?: 1 | -1,
  body?: HTMLElement | null,
) {
  const root = document.documentElement
  const mine = ++swapping
  const t = transition(change, () => {
    root.dataset.swap = kind
    if (dir) root.style.setProperty("--swap-dir", String(dir))
    else root.style.removeProperty("--swap-dir")
    swappingBody?.classList.remove("m-tab")
    swappingBody = body ?? null
    swappingBody?.classList.add("m-tab")
  })
  void t?.finished.finally(() => {
    if (swapping !== mine) return
    delete root.dataset.swap
    root.style.removeProperty("--swap-dir")
    swappingBody?.classList.remove("m-tab")
    swappingBody = null
  })
}

/**
 * Switches tabs with the body fading through while drifting laterally by their order
 * (`m-tab` in `src/index.css`). Where the browser can't, the body just changes.
 */
export function swapTabs(
  change: () => void | Promise<void>,
  dir: 1 | -1 = 1,
  body?: HTMLElement | null,
) {
  swap(change, "tabs", dir, body)
}

/** Switches tabs laterally in the direction from one tab to another in their shared order. */
export function swapTabsAcross<T extends string>(
  order: readonly T[],
  from: T,
  to: T,
  change: () => void | Promise<void>,
  body?: HTMLElement | null,
) {
  const dir: 1 | -1 = order.indexOf(to) > order.indexOf(from) ? 1 : -1
  swapTabs(change, dir, body)
}

/**
 * Switches bots with the sidebar's list and the page fading through, out then in
 * (`hub-side` and `hub-page` in `src/index.css`). Where the browser can't, the bot just changes.
 */
export function swapBot(change: () => void | Promise<void>) {
  swap(change, "bot")
}
