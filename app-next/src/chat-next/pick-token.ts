/**
 * The `/` or `@` word being typed at the end of a message, which opens the composer's menu: the
 * skills the bot can run, or the threads and bots it can be pointed at. Only a sign that begins a
 * word counts, so `and/or`, `https://…` and an email address never open it.
 */
export interface PickToken {
  sign: "/" | "@"
  query: string
  /** Where the sign is. */
  start: number
}

export function pickToken(text: string): PickToken | null {
  const match = /(^|\s)([/@])([^\s/@]*)$/.exec(text)
  if (!match) return null
  return {
    sign: match[2] as "/" | "@",
    query: match[3],
    start: match.index + match[1].length,
  }
}

/** The message with the token swapped for what was picked, and a space after it to go on typing. */
export const withPick = (text: string, token: PickToken, word: string) =>
  `${text.slice(0, token.start)}${token.sign}${word} `

/** The items whose name or words hold the query, those that start with it first. */
export function ranked<T extends { name: string; sub?: string }>(items: T[], query: string): T[] {
  const q = query.toLowerCase()
  if (!q) return items
  const starts = items.filter((item) => item.name.toLowerCase().startsWith(q))
  const holds = items.filter(
    (item) =>
      !starts.includes(item) &&
      (item.name.toLowerCase().includes(q) || item.sub?.toLowerCase().includes(q)),
  )
  return [...starts, ...holds]
}
