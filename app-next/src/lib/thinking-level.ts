/**
 * How hard a bot thinks about a message, as the composer's chip offers it: Hermes's own ladder of
 * reasoning efforts, the word each one wears, and the part of a run's body that carries it.
 *
 * The level belongs to the message, so it rides `POST /v1/runs` as `model_options.reasoning_effort`
 * for that turn and the host writes nothing about it: a pick made for one hard question does not
 * follow the reader into every other chat. `default` names no level at all, so a device that never
 * picked one sends the body it always sent.
 *
 * Import-free, so `scripts/test-thinking-level.mjs` runs it as a pure rule.
 */

/** Hermes's ladder, weakest first. `none` is off, which is a level rather than an absence. */
export const THINKING_LADDER = [
  "none",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
  "ultra",
] as const

/** What a reader may pick: the ladder, and the bot's own level above them all. */
export const THINKING_LEVELS = ["default", ...THINKING_LADDER] as const

export type Thinking = (typeof THINKING_LEVELS)[number]

/** Where a device starts: nothing is named, so every run is the bot's own level. */
export const DEFAULT_THINKING: Thinking = "default"

/** The word each level wears on the chip and its sheet. Hermes's own names, short enough for a phone. */
export const THINKING_WORDS: Record<Thinking, string> = {
  default: "Thinking",
  none: "No thinking",
  minimal: "Minimal",
  low: "Low",
  medium: "Medium",
  high: "High",
  xhigh: "Extra high",
  max: "Max",
  ultra: "Ultra",
}

/** What each level does, one line, for the sheet that offers it. */
export const THINKING_NOTES: Record<Thinking, string> = {
  default: "The level this bot is set to",
  none: "Answers without working it out first",
  minimal: "The least thinking worth the name",
  low: "Quick answers to easy questions",
  medium: "Hermes's own middle",
  high: "Works the problem through",
  xhigh: "More of it, for the hard ones",
  max: "All of it, however long it takes",
  ultra: "Past what a model usually spends",
}

/** A level read back from storage: anything not on the ladder is the bot's own. */
export function thinkingOf(stored: unknown): Thinking {
  return typeof stored === "string" && (THINKING_LEVELS as readonly string[]).includes(stored)
    ? (stored as Thinking)
    : DEFAULT_THINKING
}

/** The effort a level names, and nothing for the bot's own — which is the point of that level. */
export function effortOf(level: Thinking): string | undefined {
  return level === DEFAULT_THINKING ? undefined : level
}

/**
 * The part of a run's body a level adds. An empty object for the bot's own, so a run that names no
 * level is the body it was before this existed.
 */
export function thinkingBody(level: Thinking | undefined): {
  model_options?: { reasoning_effort: string }
} {
  const effort = effortOf(thinkingOf(level ?? DEFAULT_THINKING))
  return effort ? { model_options: { reasoning_effort: effort } } : {}
}
