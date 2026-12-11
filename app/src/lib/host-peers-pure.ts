/**
 * Pure host-deduplication and URL-normalization helpers for the Hermes peer mesh.
 * Import-free (except pure siblings) so `node --test` can unit-test them directly.
 */
import { hostOf } from "./bot-name.ts"
import { byName } from "./compare.ts"
import type { Profile } from "./db.ts"
import type { HermesConfig } from "./hermes.ts"
import { multiplexedProfile, serverRoot } from "./host-url.ts"

export type HostProfileInput = Pick<Profile, "baseUrl" | "apiKey" | "name" | "disabled" | "hostId">

export interface LinkedHost {
  /** Stable key identifying this physical Hermes host (`hostId` or normalized root URL). */
  id: string
  /** Peer slug registered on other hosts (lowercase `[a-z0-9._-]`). */
  slug: string
  /** Human-friendly host label (hostname or primary bot name). */
  label: string
  /** Root gateway URL (`https://host:port`, without `/p/<profile>`, `/v1`, query or fragment). */
  url: string
  /** Representative API server connection used to configure this host's `bot_peers`. */
  config: HermesConfig
}

/** What a bot's host is read from. */
export type HostBot = Pick<Profile, "id" | "baseUrl" | "hostId">

/**
 * The key of the host each bot answers at, by bot id: its registry `hostId`, else its address's
 * `host[:port]` as a list reads it (`bot-name.ts`), so a hand-typed `hermes.local:8642` has a host
 * too. A hand-added bot at the address of a linked one joins that host rather than making a second.
 * Empty for a bot with neither, which belongs to no host.
 */
export function hostKeys(bots: readonly HostBot[]): Map<string, string> {
  const addressOf = (bot: HostBot) => hostOf(bot.baseUrl).toLowerCase()
  const linked = new Map<string, string>()
  for (const bot of bots) {
    const id = bot.hostId?.trim()
    if (id && addressOf(bot) && !linked.has(addressOf(bot))) linked.set(addressOf(bot), id)
  }
  return new Map(
    bots.map((bot) => {
      const address = addressOf(bot)
      return [bot.id, bot.hostId?.trim() || (address && (linked.get(address) ?? address)) || ""]
    }),
  )
}

/** Root gateway URL for a bot's host (strips `/p/<profile>`, `/v1`, query and fragment). */
export function hostOriginUrl(baseUrl: string): string {
  const root = serverRoot(baseUrl)
  const profile = multiplexedProfile(baseUrl)
  if (!profile) return root
  return root.slice(0, -`/p/${profile}`.length).replace(/\/+$/, "")
}

export function slugifyPeer(raw: string, maxLen = 48): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, "-")
      .replace(/^[^a-z0-9]+|-+$/g, "")
      .slice(0, maxLen) || "host"
  )
}

function hostLabelOf(url: string, fallback: string): string {
  try {
    const parsed = new URL(url)
    return parsed.hostname || fallback
  } catch {
    return fallback
  }
}

/**
 * Distinct enabled Hermes hosts added to this app. Prefers a host's launch/default profile (no
 * `/p/<profile>` suffix) as the representative connection for host-level peer writes.
 */
export function distinctHosts(profiles: HostProfileInput[]): LinkedHost[] {
  const byHost = new Map<string, HostProfileInput[]>()
  for (const profile of profiles) {
    if (profile.disabled || !profile.baseUrl.trim()) continue
    const root = hostOriginUrl(profile.baseUrl)
    if (!root) continue
    const key = profile.hostId?.trim() || root.toLowerCase()
    const list = byHost.get(key)
    if (list) list.push(profile)
    else byHost.set(key, [profile])
  }

  const usedSlugs = new Set<string>()
  const hosts: LinkedHost[] = []

  for (const [key, group] of byHost.entries()) {
    const primary = group.find((p) => !multiplexedProfile(p.baseUrl)) ?? group[0]
    const url = hostOriginUrl(primary.baseUrl)
    const label = hostLabelOf(url, primary.name || key)
    let slug = slugifyPeer(label)
    if (usedSlugs.has(slug)) {
      let n = 2
      while (usedSlugs.has(`${slug}-${n}`)) n += 1
      slug = `${slug}-${n}`
    }
    usedSlugs.add(slug)
    hosts.push({
      id: key,
      slug,
      label,
      url,
      config: { baseUrl: primary.baseUrl, apiKey: primary.apiKey },
    })
  }

  return hosts.sort((a, b) => byName(a.label, b.label))
}
