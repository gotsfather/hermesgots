import type { Profile } from "@/lib/db"
import { isDefaultProfile } from "@/lib/hermes"
import { hostOriginUrl } from "@/lib/host-url"

/**
 * One bot per linked host, to make a new bot through: its `default` profile where it has one, so
 * the host's root listener is asked first, as today's app does (`hostRepresentatives`).
 */
export function linkedHosts(profiles: readonly Profile[]): Profile[] {
  const byHost = new Map<string, Profile>()
  for (const one of profiles) {
    if (one.disabled || !one.baseUrl.trim() || !one.apiKey.trim()) continue
    const host = hostOriginUrl(one.baseUrl)
    const held = byHost.get(host)
    if (!held || (!isDefaultProfile(held) && isDefaultProfile(one))) byHost.set(host, one)
  }
  return [...byHost.values()]
}
