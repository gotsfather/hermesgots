/**
 * How Roster orders the bots. At seven or fewer it is one list, the bot you used before first so two
 * bots flip in one move. Above that the list is grouped as the app's bot lists head them today:
 * Recent, then every bot that needs you, then each computer A to Z. A search matches bot names and
 * computer names, so "laptop" lists every bot on that computer.
 */
import { byName as byWord } from "@/lib/compare"
import { needYou, type Bot } from "./bots"

export interface RosterGroup {
  title?: string
  /** The one group drawn in colour: the bots that need you. */
  urgent?: boolean
  bots: Bot[]
}

/** The most bots Roster lists flat, with the computer on each row instead of as a heading. */
export const FLAT_MOST = 7

const byName = (a: Bot, b: Bot) => byWord(a.name, b.name)

export function rosterGroups(
  bots: Bot[],
  current: string,
  recent: string[],
  query = "",
): RosterGroup[] {
  const others = bots.filter((b) => b.id !== current)
  const q = query.trim().toLowerCase()
  if (q) {
    const hits = others.filter(
      (b) => b.name.toLowerCase().includes(q) || b.host.toLowerCase().includes(q),
    )
    return hits.length ? [{ bots: hits.sort(byName) }] : []
  }
  const recentBots = recent
    .filter((id) => id !== current)
    .map((id) => others.find((b) => b.id === id))
    .filter((b): b is Bot => !!b)
  if (bots.length <= FLAT_MOST) {
    const first = recentBots.slice(0, 1)
    return [{ bots: [...first, ...others.filter((b) => !first.includes(b)).sort(byName)] }]
  }
  const top = recentBots.slice(0, 3)
  const urgent = needYou(bots, current).filter((b) => !top.includes(b))
  const rest = others.filter((b) => !top.includes(b) && !urgent.includes(b))
  const hosts = [...new Set(rest.map((b) => b.host))].sort(byWord)
  return [
    { title: "Recent", bots: top },
    { title: "Needs you", urgent: true, bots: urgent.sort(byName) },
    ...hosts.map((host) => ({
      title: host,
      bots: rest.filter((b) => b.host === host).sort(byName),
    })),
  ].filter((g) => g.bots.length > 0)
}
