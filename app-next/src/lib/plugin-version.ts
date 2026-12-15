/**
 * The oldest Gots plugin the app works with, and whether a bot's plugin is older. Today's app keeps
 * the same floor (`app/src/lib/plugin-version.ts`), so a bot reads as out of date in both apps at
 * once; raise both together. Import-free but for its sibling, so a unit test reads it.
 */
import { versionParts } from "./version-compare.ts"

export const MIN_PLUGIN_VERSION = "0.141.0"

/** Whether a plugin version is older than the app needs; an unknown or unreadable one isn't. */
export function pluginOutdated(version: string | undefined) {
  const have = version ? versionParts(version) : null
  const need = versionParts(MIN_PLUGIN_VERSION)
  if (!have || !need) return false
  for (let i = 0; i < 3; i++) {
    if (have[i] !== need[i]) return have[i] < need[i]
  }
  return false
}
