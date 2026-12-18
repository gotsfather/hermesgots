/**
 * The Dune transcript's word bookkeeping, kept apart from the canvas so a rule about which words
 * animate can be checked without a browser.
 */

/** One recognised word in the transcript, in the order it was said. */
export interface DuneWordItem {
  id: number
  text: string
  /** Whether the word flies out of the mound into its place (words already there at mount do not). */
  fly: boolean
  /** Its place among the words that arrived in the same batch, for staggering their flight. */
  order: number
}

/** What the transcript remembers between renders. */
export interface DuneWords {
  text: string | null
  items: DuneWordItem[]
  /** Words a cleared transcript is still wiping out. */
  leaving: DuneWordItem[] | null
  nextId: number
  mounted: boolean
}

/** A fresh, empty transcript. */
export function emptyWords(): DuneWords {
  return { text: null, items: [], leaving: null, nextId: 1, mounted: false }
}

/**
 * Brings the transcript to `text`: unchanged leading words keep their ids, new trailing words get
 * fresh ones, and clearing the transcript hands the old words to the leaving wipe.
 */
export function reconcileWords(state: DuneWords, text: string): void {
  if (state.text === text) return
  const toks = text.split(/\s+/).filter(Boolean)
  const prev = state.items
  let k = 0
  while (k < prev.length && k < toks.length && prev[k].text === toks[k]) k++
  const items = prev.slice(0, k)
  for (let i = k; i < toks.length; i++)
    items.push({
      id: state.nextId++,
      text: toks[i],
      fly: state.mounted,
      order: i - k,
    })
  state.leaving = !toks.length && prev.length && state.mounted ? prev : null
  state.items = items
  state.text = text
}
