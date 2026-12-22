/**
 * The words being typed into a composer, kept outside React state so that a keystroke re-renders
 * the box and nothing above it. Chat's place hook runs inside the bot's hub, which draws every
 * place, so text held in its state re-ran the whole hub on every key. The hub holds the `Draft`,
 * reads it when it sends, and subscribes only to what changes how it draws: `useDraftWith` hands
 * back a value picked from the words, and the hub draws again only when that value changes.
 */
import { useSyncExternalStore } from "react"

export class Draft {
  #words: string
  #listeners = new Set<() => void>()

  constructor(words = "") {
    this.#words = words
  }

  /** The words now. Read in a handler; drawing reads them through a hook. */
  get = () => this.#words

  set = (next: string | ((words: string) => string)) => {
    const words = typeof next === "function" ? next(this.#words) : next
    if (words === this.#words) return
    this.#words = words
    for (const listener of this.#listeners) listener()
  }

  subscribe = (listener: () => void) => {
    this.#listeners.add(listener)
    return () => void this.#listeners.delete(listener)
  }
}

/** The words, for the box that shows them: it draws on every key. */
export function useDraftWords(draft: Draft) {
  return useSyncExternalStore(draft.subscribe, draft.get, draft.get)
}

/**
 * A value picked from the words, which draws again only when it changes. `pick` must answer a value
 * that compares equal by `Object.is` for equal words, such as a boolean or a string.
 */
export function useDraftWith<T extends string | number | boolean | null | undefined>(
  draft: Draft,
  pick: (words: string) => T,
) {
  const read = () => pick(draft.get())
  return useSyncExternalStore(draft.subscribe, read, read)
}
