/**
 * A list of bots under the hosts that serve them (ADR 0249's rule, for a list that picks one).
 *
 * Home heads its agents by host once two hosts serve them, so its rows read bare; a picker asks the
 * same question of the same bots, and answers it the same way. One host is no heading at all: the
 * list draws as it always did, and a device with one host sees nothing new (ADR 0253).
 */
import { hostAgainst, hostOf, type NamedBot } from "./bot-name.ts"
import { byName } from "./compare.ts"
import { hostKeys, type HostBot } from "./host-peers-pure.ts"

export interface BotGroup<T> {
  /** The host's key (`hostKeys`), or `""` for the bots no host is known for. */
  key: string
  /** What the group is headed by; `undefined` where the list draws one host and says nothing. */
  label?: string
  bots: T[]
}

/**
 * `bots` under their hosts: one group with no heading where one host serves them all, else one group
 * per host, ordered by the host's name, and the bots no host is known for in a trailing group. Each
 * group keeps the order its bots came in.
 */
export function botGroups<T extends HostBot & NamedBot>(bots: readonly T[]): BotGroup<T>[] {
  const keys = hostKeys(bots)
  const addresses = new Map<string, string>()
  for (const bot of bots) {
    const key = keys.get(bot.id)
    const address = hostOf(bot.baseUrl)
    if (key && address && !addresses.has(key)) addresses.set(key, address)
  }
  const hosts = new Set([...keys.values()].filter(Boolean)).size
  if (hosts <= 1) return bots.length ? [{ key: "", bots: [...bots] }] : []
  const groups = new Map<string, BotGroup<T>>()
  for (const bot of bots) {
    const key = keys.get(bot.id) ?? ""
    let group = groups.get(key)
    if (!group) {
      const address = addresses.get(key)
      const rivals = [...addresses].filter(([other]) => other !== key).map(([, host]) => host)
      group = { key, ...(address ? { label: hostAgainst(address, rivals) } : {}), bots: [] }
      groups.set(key, group)
    }
    group.bots.push(bot)
  }
  // The hosts by name, and the bots no host is known for after them.
  return [...groups.values()].sort(
    (one, other) =>
      Number(!one.label) - Number(!other.label) || byName(one.label ?? "", other.label ?? ""),
  )
}
