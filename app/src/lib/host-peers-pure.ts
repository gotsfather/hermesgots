/**
 * Pure host-deduplication and URL-normalization helpers for the Hermes peer mesh.
 * Import-free (except pure siblings) so `node --test` can unit-test them directly.
 */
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

export type HostGroupInput = HostProfileInput & { id: string }

/** A hand-added host's key: its `host[:port]`, which reads in an address where a URL would not. */
function hostKeyOf(root: string): string {
  try {
    return new URL(root).host.toLowerCase() || root.toLowerCase()
  } catch {
    return root.toLowerCase()
  }
}

/** One host as Settings lists it: every bot it serves on this device, on or off. */
export interface HostGroup<P extends HostGroupInput = HostGroupInput> {
  /** The address segment that opens its page: the registry's `hostId`, or `host[:port]` for bots added by hand. */
  key: string
  /** The host's name: its address's hostname. */
  label: string
  /** Whether the host linked itself (its bots carry a `hostId`), so Sync now has a plugin to ask. */
  linked: boolean
  bots: P[]
}

/**
 * Every host this device's bots stand on, disabled bots included (a host's page is where one is
 * switched back on), ordered by name. A bot with no address belongs to no host.
 */
export function hostGroups<P extends HostGroupInput>(profiles: readonly P[]): HostGroup<P>[] {
  const byKey = new Map<string, HostGroup<P>>()
  for (const profile of profiles) {
    if (!profile.baseUrl.trim()) continue
    const root = hostOriginUrl(profile.baseUrl)
    if (!root) continue
    const hostId = profile.hostId?.trim()
    const key = hostId || hostKeyOf(root)
    const group = byKey.get(key)
    if (group) {
      group.bots.push(profile)
      continue
    }
    byKey.set(key, {
      key,
      label: hostLabelOf(root, profile.name || key),
      linked: Boolean(hostId),
      bots: [profile],
    })
  }
  for (const group of byKey.values()) group.bots.sort((a, b) => byName(a.name, b.name))
  return [...byKey.values()].sort((a, b) => byName(a.label, b.label))
}

/** How many of a host's bots are on, in the words its Settings row carries. */
export function botsLine(bots: readonly Pick<Profile, "disabled">[]): string {
  const on = bots.filter((bot) => !bot.disabled).length
  if (on === bots.length) return bots.length === 1 ? "1 bot" : `${bots.length} bots`
  return `${on} of ${bots.length} bots on`
}
