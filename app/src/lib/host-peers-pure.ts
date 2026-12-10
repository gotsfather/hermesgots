/**
 * Pure host-deduplication and URL-normalization helpers for the Hermes peer mesh.
 * Kept free of browser/alias runtime imports so `node --test` can unit-test them directly.
 */
import type { Profile } from "./db.ts"
import type { HermesConfig } from "./hermes.ts"

export interface LinkedHost {
  /** Stable key identifying this physical Hermes host (`hostId` or normalized root URL). */
  id: string
  /** Peer slug registered on other hosts (lowercase `[a-z0-9._-]`). */
  slug: string
  /** Human-friendly host label (hostname or primary bot name). */
  label: string
  /** Root gateway URL (`https://host:port`, without `/p/<profile>` or `/v1`). */
  url: string
  /** Representative API server connection used to configure this host's `bot_peers`. */
  config: HermesConfig
  /** Number of enabled bots living on this host. */
  botCount: number
}

/** Root gateway URL for a bot's host (strips `/p/<profile>` and `/v1`). */
export function hostOriginUrl(baseUrl: string): string {
  const cleaned = baseUrl.trim().replace(/\/+$/, "")
  return cleaned
    .replace(/\/v1$/i, "")
    .replace(/\/p\/[^/]+$/i, "")
    .replace(/\/+$/, "")
}

function slugifyHost(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, "-")
      .replace(/^[^a-z0-9]+|-+$/g, "")
      .slice(0, 48) || "host"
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
export function distinctHosts(
  profiles: Pick<Profile, "baseUrl" | "apiKey" | "name" | "disabled" | "hostId">[],
): LinkedHost[] {
  const byHost = new Map<
    string,
    Pick<Profile, "baseUrl" | "apiKey" | "name" | "disabled" | "hostId">[]
  >()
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
    const primary = group.find((p) => !/\/p\/[^/]+/i.test(p.baseUrl)) ?? group[0]
    const url = hostOriginUrl(primary.baseUrl)
    const label = hostLabelOf(url, primary.name || key)
    let slug = slugifyHost(label)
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
      botCount: group.length,
    })
  }

  return hosts.sort((a, b) => a.label.localeCompare(b.label))
}
