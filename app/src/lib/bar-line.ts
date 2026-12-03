/**
 * What a chat's bar says under its title, decided once (ADR 0196, G3).
 *
 * The first of these that answers is the whole line: the host being away; else the words the
 * thread's own live row is showing; else what the screen says when nothing is live — a chat's bot's
 * presence, a session's repositories. Away says itself alone (G5), and a line that says only a count
 * of subagents has no words, so it falls through to the rest.
 *
 * One rule, so a screen cannot put a second wording under the title, and the bar and the reply's
 * foot cannot dress one state differently (`kind` comes from `busy-words.ts`'s one map).
 *
 * Import-free but for `away.ts`, `thinking.ts` (a type) and `busy-words.ts`, so
 * `scripts/test-bar-line.mjs` runs it as a pure rule.
 */

import { awayLine } from "./away.ts"
import { type BusyKind, kindOf } from "./busy-words.ts"
import type { FootLine } from "./thinking.ts"

/** A decided line: the words it says, and the work they are dressed in where they name one. */
export interface BarLine {
  words: string
  kind?: BusyKind
}

/**
 * What a thread hands the bar: the line it decided, and the seed its rotating word is drawn from —
 * the reply's own row id where the reply draws the line, else the chat's — so the bar draws the word
 * the foot draws rather than a second rotation that could say another word at the same moment.
 */
export interface ThreadLine {
  line: FootLine
  seed: string
}

export function barLine({
  away,
  online,
  thread,
  rest,
}: {
  /** This device could not reach the host. */
  away: boolean
  /** The device has a network, which is the only thing that tells a dead host from a dead device. */
  online: boolean
  /** The thread's own decided line, where it has one: its words are what the bar repeats. */
  thread?: ThreadLine
  /** What the screen says when nothing is live: a chat's presence, a session's repositories. */
  rest?: string
}): BarLine | undefined {
  const gone = awayLine(away, online)
  if (gone) return { words: gone }
  const said = thread?.line.text
  if (said) {
    const kind = kindOf(said)
    return kind ? { words: said, kind } : { words: said }
  }
  return rest ? { words: rest } : undefined
}
