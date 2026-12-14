/**
 * A list of bots under the hosts that serve them (ADR 0249's rule, for every list — ADR 0258).
 *
 * Home heads its agents by host once two hosts serve them, a picker asks the same question of the
 * same bots, and a settings page draws its per-bot cards the same way: one rule, so no two lists can
 * disagree about which host a bot answers at. One host is no heading at all: the list draws as it
 * always did, and a device with one host sees nothing new.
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
 *
 * `peers` is what decides whether to group and what a heading is measured against, where that is more
 * than the rows drawn: Home's tree groups by every bot the device holds, so a search that leaves one
 * host's agent still draws that host's heading (ADR 0249).
 */
export function botGroups<T extends HostBot & NamedBot>(
  bots: readonly T[],
  { peers = bots }: { peers?: readonly HostBot[] } = {},
): BotGroup<T>[] {
  const keys = hostKeys(peers)
  const addresses = new Map<string, string>()
  for (const bot of peers) {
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
