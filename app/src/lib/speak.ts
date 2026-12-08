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
 * A refusal is said in the host's own words where it made one (`no_voice`, `too_much` and the rest
 * carry a sentence a reader understands), and in ours where the press never reached it at all.
 */

/** The words one press acts on: the block as it stands, with only the space around it gone. */
export function blockWords(text: string) {
  return text.trim()
}

/** What a press that produced no sound says: the host's sentence, or ours where none was said. */
export function refusedSentence(error: unknown) {
  if (error && typeof error === "object" && "status" in error) {
    const said = (error as { message?: unknown }).message
    if (typeof said === "string" && said.trim()) return said.trim()
  }
  return "Couldn't reach this bot's host."
}
