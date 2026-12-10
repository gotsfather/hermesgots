/**
 * A linked host's Sync now (Settings, ADR 0248): the host's own check-in pass asked for at once, then
 * the registry read again while the pass lands, so a profile the host just adopted arrives as a bot.
 */
import { hasPluginFeature, syncHostLink } from "@/lib/hermes"
import type { HostGroup } from "@/lib/host-peers-pure"
import { multiplexedProfile } from "@/lib/host-url"
import type { Profile } from "@/lib/db"
import { syncRegistry } from "@/lib/registry"

export { botsLine, hostGroups, type HostGroup } from "@/lib/host-peers-pure"

/** The plugin feature that runs a host's check-in pass on request. */
export const LINK_SYNC_FEATURE = "link_sync"

/** When the registry is read again after the host was asked: a pass publishes within seconds. */
export const SYNC_REREADS_MS = [3000, 8000] as const

/** The bot whose connection asks the host: its launch profile where this device holds it. */
export function hostContact(group: HostGroup<Profile>): Profile | undefined {
  const keyed = group.bots.filter((bot) => bot.apiKey)
  return keyed.find((bot) => !multiplexedProfile(bot.baseUrl)) ?? keyed[0]
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Asks the host for its pass and reads the registry until it lands. The ask is the part that must
 * survive the app closing, so it goes first and kept alive; the reads only bring the answer to this
 * device. A host that can't be asked — an older plugin, or one away — is still read from the registry.
 * Answers whether the host took the ask.
 */
export async function syncHostNow(group: HostGroup<Profile>): Promise<boolean> {
  const contact = hostContact(group)
  let asked = false
  if (contact && group.linked) {
    try {
      if (await hasPluginFeature(contact, LINK_SYNC_FEATURE)) asked = await syncHostLink(contact)
    } catch {
      // Away or refusing: the registry still holds what the host last published.
    }
  }
  await syncRegistry()
  if (asked) {
    let waited = 0
    for (const at of SYNC_REREADS_MS) {
      await wait(at - waited)
      waited = at
      await syncRegistry()
    }
  }
  return asked
}
