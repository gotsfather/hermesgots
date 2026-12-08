/**
 * What a block's copy and play symbols act on, as rules: the words a press takes or speaks, and the one
 * sentence a press that produced no sound says. Both are here rather than in the player so the unit tier
 * pins them without a browser, an audio element or a host.
 *
 * The words are the block exactly as the reply holds them — markdown, lists and links included — since
 * that is what the reader sees, and Copy puts it on the clipboard as it stands; only the space around
 * them goes, because a press that takes a block should not also paste its blank lines, and a block of
 * pure whitespace is nothing to speak.
 *
 * A press that fails says the app's own words rather than the host's: the failure is read down to the
 * word it carries (`no_voice`, `too_much` and the rest), and the table has one sentence per word — the
 * one a reader needs, which for a host with nothing to speak with is that there is no voice set up yet
 * — plus one for a host that failed some other way and one for a press that never reached it.
 */

/** The words one press acts on: the block as it stands, with only the space around it gone. */
export function blockWords(text: string) {
  return text.trim()
}

/** Every way a press can produce no sound, in the app's words, keyed by the word the host sends. */
export const REFUSED = {
  no_voice: "This bot's host has no voice set up yet.",
  nothing_to_say: "There's nothing here to read aloud.",
  too_much: "This block is longer than one press reads aloud.",
  bad_text: "This block couldn't be read aloud.",
  host: "This bot's host couldn't read that aloud.",
  away: "Couldn't reach this bot's host.",
} as const

export type Refusal = keyof typeof REFUSED

/**
 * The word a press's failure is said by: the host's own code where it named one this app knows, the
 * host's otherwise, and `away` where the press never reached it — a request with no answer carries no
 * status, which is what tells the two apart.
 */
export function refusalOf(error: unknown): Refusal {
  if (!error || typeof error !== "object" || !("status" in error)) return "away"
  const code = (error as { code?: unknown }).code
  return typeof code === "string" && code in REFUSED ? (code as Refusal) : "host"
}
