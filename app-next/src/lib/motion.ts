/**
 * What the app's comings and goings share: how long a layer takes to leave, how long the brief
 * reduced-motion fade takes, whether the reader asked for less motion, whether the layer something
 * sits in is leaving (`Presence` in `src/components/presence.tsx`), changing the page with an
 * M3 pattern, and swapping tabs or bots laterally. The motion itself is in `src/index.css`, under
 * "Things that come and go".
 */
import { createContext, useContext, type MouseEvent } from "react"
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

/** The M3 pattern a page change runs: top fades through, forward and back slide, morph grows a card. */
export type PagePattern = "top" | "forward" | "back" | "morph"

/** The page transition under way; an earlier one ending late leaves the flag to the newer one. */
let paging = 0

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

/** The face morph under way; an earlier one that ends late leaves the flag to the newer one. */
let morphing = 0

/**
 * Opens or leaves the bot's profile with Material's container transform: the face grows between the
 * chat header and its place on the profile while the rest of the page fades through behind it
 * (`data-morph="face"` in `src/index.css`). Where the browser can't, or reduced motion is on, the
 * page just changes.
 */
export function morphFace(change: () => void | Promise<void>) {
  const root = document.documentElement
  let mine: number | undefined
  const t = transition(change, () => {
    mine = ++morphing
    root.dataset.morph = "face"
  })
  void t?.finished.finally(() => {
    if (mine !== undefined && morphing === mine) delete root.dataset.morph
  })
}

/**
 * Leaves the shared card name on the tapped card only, so a list's other cards don't cancel the
 * morph. Called as a card opens, before the view transition takes its snapshots.
 */
export function markMorphCard(el: Element) {
  const scope = el.closest(".m-page") ?? document
  for (const one of scope.querySelectorAll(".m-morph"))
    if (one !== el) one.classList.remove("m-morph")
  el.classList.add("m-morph")
}

/** A card's click: names its morph root and opens it. */
export function morphOnClick(onOpen?: () => void) {
  return (event: MouseEvent<HTMLElement>) => {
    markMorphCard(event.currentTarget.closest(".m-morph") ?? event.currentTarget)
    onOpen?.()
  }
}

/** The lateral swap under way; an earlier one that ends late leaves the flag to the newer one. */
let swapping = 0

/** The tab body named for the swap in progress, so a second body never shares its name. */
let swappingBody: HTMLElement | null = null

/** The first solid surface behind a tab body, so its snapshots never let the old content show through. */
function surfaceOf(el: HTMLElement | null): string | undefined {
  let at: HTMLElement | null = el
  while (at) {
    const bg = getComputedStyle(at).backgroundColor
    if (bg && bg !== "transparent" && bg !== "rgba(0, 0, 0, 0)") return bg
    at = at.parentElement
  }
  return undefined
}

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
    const surface = kind === "tabs" ? surfaceOf(body ?? null) : undefined
    if (surface) root.style.setProperty("--swap-bg", surface)
    else root.style.removeProperty("--swap-bg")
    swappingBody?.classList.remove("m-tab")
    swappingBody = body ?? null
    swappingBody?.classList.add("m-tab")
  })
  void t?.finished.finally(() => {
    if (swapping !== mine) return
    delete root.dataset.swap
    root.style.removeProperty("--swap-dir")
    root.style.removeProperty("--swap-bg")
    swappingBody?.classList.remove("m-tab")
    swappingBody = null
  })
}

/**
 * Switches tabs with the body sliding laterally, out and in on one direction (`m-tab` in
 * `src/index.css`). Where the browser can't, the body just changes.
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
