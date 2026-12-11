/**
 * A linked host's Sync now (Settings, ADR 0248): the host's own check-in pass asked for at once, then
 * the registry read again while the pass lands, so a profile the host just adopted arrives as a bot.
 */
import { syncHostLink } from "@/lib/hermes"
import { multiplexedProfile } from "@/lib/host-url"
import type { HostGroup } from "@/lib/host-peers-pure"
import type { Profile } from "@/lib/db"
import { syncRegistry } from "@/lib/registry"

export { botsLine, hostGroups, type HostGroup } from "@/lib/host-peers-pure"

/** The waits between the registry reads that follow an ask: the pass publishes within seconds. */
export const SYNC_REREADS_MS = [3000, 5000] as const

/** The bot whose connection asks the host: its launch profile where this device holds it. */
export function hostContact(group: HostGroup<Profile>): Profile | undefined {
  const keyed = group.bots.filter((bot) => bot.apiKey)
  return keyed.find((bot) => !multiplexedProfile(bot.baseUrl)) ?? keyed[0]
}

/** Waits `ms`, or until `signal` aborts: a screen that is gone stops its reads. */
const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal.aborted) return resolve()
    const done = () => {
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", done)
      resolve()
    }, ms)
    signal.addEventListener("abort", done, { once: true })
  })

/**
 * Asks the host for its pass and reads the registry while it lands. The ask is the part that must
 * survive the app closing, so it goes first and kept alive; the reads only bring the answer to this
 * device, and stop with `signal`. A host that can't be asked — an older plugin, one away, no bot with
 * a key — is read from the registry once. Answers whether the host took the ask.
 */
export async function syncHostNow(
  group: HostGroup<Profile>,
  signal: AbortSignal,
): Promise<boolean> {
  const contact = group.linked ? hostContact(group) : undefined
  let asked = false
  if (contact) {
    try {
      asked = await syncHostLink(contact)
    } catch {
      // Away, or a plugin without the route: the registry still holds what the host last published.
    }
  }
  if (!asked) {
    await syncRegistry()
    return false
  }
  // The ask answers before the pass starts, so a read now would see nothing the host has published.
  for (const ms of SYNC_REREADS_MS) {
    await wait(ms, signal)
    if (signal.aborted) break
    await syncRegistry()
  }
  return true
}
