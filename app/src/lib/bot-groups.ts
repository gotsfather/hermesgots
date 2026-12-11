/**
 * The headings a list of bots stands under: one per host, in place of a host suffixed to every name
 * (ADR 0251, ADR 0249).
 *
 * Home draws its tree this way, and every picker that offers more than one bot draws the same list
 * this way, so a bot is named once — by its own name — and the heading says where it lives. A device
 * with one host is not grouped at all: the list reads as it always did, under one "Agents" heading on
 * Home and no heading in a picker, since a heading that never changes says nothing.
 *
 * A host is its registry `hostId`, else its address's `host[:port]` (`hostKeys`); a hand-added bot at
 * a linked host's address is that host. A bot with no address belongs to no host and, where the list
 * is grouped, stands under a trailing "Agents". The heading names the host through ADR 0148's ladder
 * (`hostAgainst`), measured against every other host, so it always names its host.
 */
import { hostAgainst, hostOf } from "./bot-name.ts"
import { byName } from "./compare.ts"
import { hostKeys, type HostBot } from "./host-peers-pure.ts"

/** The words over bots no host is known for, and over an ungrouped list on Home. */
export const AGENTS = "Agents"

/** One heading of a list, and the items standing under it. */
export interface HostGroup<T> {
  /** The host's key (`hostKeys`); empty for an ungrouped list and for bots with no address. */
  key: string
  /** The host as a list names it (ADR 0148's ladder); "Agents" where no host is known. */
  label: string
  items: T[]
}

/** One heading of a list of bots, and whether it is drawn at all. */
export interface BotGroup<T> extends HostGroup<T> {
  /** Whether the group is drawn under its heading: false when one host serves the whole list. */
  headed: boolean
  bots: T[]
}

/**
 * Whether two or more hosts serve these bots. Counted over all the bots, never over what a search
 * left of them, so narrowing to one host's bots never changes how a list is drawn.
 */
export function servesTwoHosts(bots: readonly HostBot[]): boolean {
  return new Set([...hostKeys(bots).values()].filter(Boolean)).size > 1
}

/**
 * `items` under their headings, always as a list of groups so a screen draws one way: a single
 * "Agents" group where one host serves every bot, else a group per host, ordered by name, with items
 * keeping their own order and any bot with no host in a trailing "Agents". `bots` decides whether to
 * group and `items` is what is drawn (ADR 0249).
 */
export function hostGroups<T>(
  bots: readonly HostBot[],
  items: readonly T[],
  botOf: (item: T) => HostBot,
): HostGroup<T>[] {
  if (!items.length) return []
  if (!servesTwoHosts(bots)) return [{ key: "", label: AGENTS, items: [...items] }]
  const keys = hostKeys(bots)
  const addresses = new Map<string, string>()
  for (const bot of bots) {
    const key = keys.get(bot.id)
    const address = hostOf(bot.baseUrl)
    if (key && address && !addresses.has(key)) addresses.set(key, address)
  }
  const labels = headingsOf([...addresses.values()])
  const groups = new Map<string, HostGroup<T>>()
  for (const item of items) {
    const key = keys.get(botOf(item).id) ?? ""
    let group = groups.get(key)
    if (!group) {
      const address = addresses.get(key)
      group = { key, label: address ? (labels.get(address) ?? address) : AGENTS, items: [] }
      groups.set(key, group)
    }
    group.items.push(item)
  }
  // The hosts by name, and the items no host is known for after them.
  return [...groups.values()].sort(
    (a, b) => Number(a.label === AGENTS) - Number(b.label === AGENTS) || byName(a.label, b.label),
  )
}

/**
 * The heading each address goes by, measured against every other one: ADR 0148's ladder, and the
 * whole address where even that still collides — `alpha.one.com` and `one.alpha.com` both answer
 * `one` beside a third host, so the second falls back to its address rather than wearing a heading
 * another group already wears.
 */
function headingsOf(addresses: readonly string[]): Map<string, string> {
  const labels = new Map(
    addresses.map((address) => [
      address,
      hostAgainst(
        address,
        addresses.filter((other) => other !== address),
      ),
    ]),
  )
  const worn = new Map<string, number>()
  for (const label of labels.values()) worn.set(label, (worn.get(label) ?? 0) + 1)
  for (const [address, label] of labels) {
    if ((worn.get(label) ?? 0) > 1) labels.set(address, address)
  }
  return labels
}

/**
 * The name each bot's host goes by, by bot id: what a picker of *hosts* draws for the bot standing in
 * for one, measured against every other host as a heading is (ADR 0251). A bot with no address reads
 * empty, since no host is known for it.
 */
export function hostNames(bots: readonly HostBot[]): Map<string, string> {
  const keys = hostKeys(bots)
  const addresses = new Map<string, string>()
  for (const bot of bots) {
    const key = keys.get(bot.id)
    const address = hostOf(bot.baseUrl)
    if (key && address && !addresses.has(key)) addresses.set(key, address)
  }
  const labels = headingsOf([...addresses.values()])
  return new Map(
    bots.map((bot) => {
      const address = addresses.get(keys.get(bot.id) ?? "") ?? ""
      return [bot.id, labels.get(address) ?? ""]
    }),
  )
}

/**
 * A list of bots under its headings: what a picker draws its rows from. `headed` says whether the
 * headings are drawn, so a picker can keep its own words for an ungrouped list.
 */
export function botGroups<T extends HostBot>(bots: readonly T[]): BotGroup<T>[] {
  const headed = servesTwoHosts(bots)
  return hostGroups(bots, bots, (bot) => bot).map((group) => ({ ...group, headed, bots: group.items }))
}
