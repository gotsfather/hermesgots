import { versionParts } from "./version-compare.ts"

/** This build: `<package version> · <short commit>`. */
export const APP_VERSION = __APP_VERSION__

/** The oldest Gots plugin this app works with. Raise it when the app starts relying on a route,
 * field or behaviour that only a newer plugin has. 0.97.0 is the first whose dictation is a take's
 * three verbs — a blind Piece, the one Confirm that answers a take's words, and a Cancel that
 * deletes it (ADR 0074) — and whose dictation mirror carries what tidied each take. There is no
 * second wire: a plugin from before it cannot hear a take at all. 0.109.0 is the first that is the
 * `gots` plugin, served under `/api/plugins/gots`; the `memento` plugin's routes are not read.
 * 0.113.0 is the first that holds canvases (`canvases`, `canvas_write`), which the Canvas screen and
 * a canvas's chat both need (ADR 0113). 0.115.0 is the first whose routine delivery is a row of its
 * own — one per run, whose session is the run's — rather than a message written into a chat, and the
 * first whose `gots` channel takes no target. 0.116.0 is the first a canvas is started on the chat
 * the app names, with the files it saved for it (ADR 0131). 0.128.0 is the first that holds takes:
 * a charm's presses heard into a day note, with the bot's reading of each and the acts it did or
 * proposes, on the `takes` routes the Charm screen reads — a plugin from before it says its host
 * can't take takes, which is true of it. 0.131.0 is the first release that carries those takes
 * routes beside the to-dos a reading names and the tap a bot's to-do waits on, which is the pair
 * this build is tested against, so the app asks nothing of a host older than its own plugin.
 */
export const MIN_PLUGIN_VERSION = "0.131.0"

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
