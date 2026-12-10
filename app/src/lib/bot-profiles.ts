/**
 * Pure rules for managing Hermes profiles from Gots: which profile slug a bot represents, how its
 * URL moves on create or rename, and which bot stands for each host when creating a new profile.
 * Import-free but for `host-url.ts`, so `scripts/test-bot-profiles.mjs` runs it directly.
 */
import { multiplexedProfile, serverRoot } from "./host-url.ts"

/** Plugin feature names advertised by `plugin/profiles.py` in `/api/plugins/gots/info`. */
export const PROFILE_FEATURES = {
  create: "profiles_create",
  rename: "profiles_rename",
  delete: "profiles_delete",
} as const

export interface ProfileBotRef {
  id: string
  name: string
  baseUrl: string
  apiKey: string
  hostId?: string
  hermesProfile?: string
  disabled?: boolean
}

/** The canonical Hermes profile name a bot points at: its registry profile, its `/p/<name>` path, or `default`. */
export function profileSlugOf(bot: Pick<ProfileBotRef, "baseUrl" | "hermesProfile">): string {
  const fromRegistry = bot.hermesProfile?.trim()
  if (fromRegistry) return fromRegistry
  return multiplexedProfile(bot.baseUrl) ?? "default"
}

/** True when the bot is the host's built-in `default` profile (~/.hermes). */
export function isDefaultProfile(bot: Pick<ProfileBotRef, "baseUrl" | "hermesProfile">): boolean {
  return profileSlugOf(bot).toLowerCase() === "default"
}

/** The host's root URL with any `/p/<profile>` suffix and `/v1` stripped. */
export function hostOriginRoot(baseUrl: string): string {
  const root = serverRoot(baseUrl)
  const slug = multiplexedProfile(baseUrl)
  if (!slug) return root
  return root.slice(0, -`/p/${slug}`.length)
}

/** API base URL (`/v1`) for a named profile served on the same host as `hostBaseUrl`. */
export function profileBaseUrl(hostBaseUrl: string, slug: string): string {
  const root = hostOriginRoot(hostBaseUrl)
  const clean = slug.trim().toLowerCase()
  return clean === "default" ? `${root}/v1` : `${root}/p/${encodeURIComponent(clean)}/v1`
}

/** API base URL after renaming a profile from its current URL to `newSlug`. */
export function renamedBaseUrl(baseUrl: string, newSlug: string): string {
  return profileBaseUrl(baseUrl, newSlug)
}

/**
 * One representative bot per distinct Hermes host, preferring the host's `default` profile when
 * present so host-level actions (like creating a new profile) target the root listener first.
 */
export function hostRepresentatives<T extends ProfileBotRef>(bots: readonly T[]): T[] {
  const byHost = new Map<string, T>()
  for (const bot of bots) {
    if (bot.disabled || !bot.baseUrl.trim() || !bot.apiKey.trim()) continue
    const key = hostOriginRoot(bot.baseUrl).toLowerCase()
    const current = byHost.get(key)
    if (!current || (isDefaultProfile(bot) && !isDefaultProfile(current))) {
      byHost.set(key, bot)
    }
  }
  return [...byHost.values()]
}
