/**
 * The profiles a linked host serves, turned into this device's bot rows.
 *
 * A host link saves one bot, its default profile. The host itself knows the rest, so a sync pass
 * asks every linked host that advertises `profiles_list` and adds the bots this device lacks. A
 * profile renamed on the host keeps its row: Hermes records the names it held, and the row's id
 * stays as it was so its chats, face and settings keep pointing at the same bot.
 */
import { db, saveProfile, updateProfile, type Profile } from "@/lib/db"
import { isDefaultProfile } from "@/lib/hermes"
import { hostBotId } from "@/lib/link-host"
import { hostOriginUrl, serverRoot } from "@/lib/host-url"
import { pluginCall, pluginFeatures, type HostConnection } from "@/lib/plugin-info"

/** The feature the host advertises when it can list the profiles it serves. */
export const PROFILES_LIST_FEATURE = "profiles_list"

/** One row of a host's answer. */
interface ListedProfile {
  name: string
  displayName: string
  baseUrl: string
  apiKey: string
  previousNames: string[]
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : ""
}

function listed(value: unknown): ListedProfile[] {
  const rows = Array.isArray(value) ? value : []
  const profiles: ListedProfile[] = []
  for (const row of rows) {
    if (!row || typeof row !== "object") continue
    const held = row as Record<string, unknown>
    const name = text(held.name)
    const baseUrl = text(held.base_url)
    const apiKey = text(held.api_key)
    if (!name || !baseUrl || !apiKey) continue
    profiles.push({
      name,
      displayName: text(held.display_name),
      baseUrl,
      apiKey,
      previousNames: Array.isArray(held.previous_names)
        ? held.previous_names.map(text).filter(Boolean)
        : [],
    })
  }
  return profiles
}

function botName(one: ListedProfile): string {
  return one.displayName || (one.name.toLowerCase() === "default" ? "Hermes" : one.name)
}

function botRow(one: ListedProfile, hostId: string | undefined): Profile {
  const base = serverRoot(one.baseUrl)
  const now = Date.now()
  return {
    id: hostBotId(base),
    name: botName(one),
    baseUrl: `${base}/v1`,
    apiKey: one.apiKey,
    model: "hermes-agent",
    botId: "bubble",
    ...(hostId ? { hostId } : {}),
    hermesProfile: one.name,
    createdAt: now,
    updatedAt: now,
  }
}

/** The row a listed profile already is: its key survives renames, then its address, then a past one. */
function heldRow(
  one: ListedProfile,
  profiles: Profile[],
  host: string,
): Profile | undefined {
  const onHost = profiles
    .filter((profile) => hostOriginUrl(profile.baseUrl) === host)
    .sort((a, b) => a.createdAt - b.createdAt)
  const keyed = onHost.find((profile) => profile.apiKey === one.apiKey)
  if (keyed) return keyed
  const base = serverRoot(one.baseUrl)
  const byAddress = profiles.find((profile) => profile.id === hostBotId(base))
  if (byAddress) return byAddress
  for (const previous of one.previousNames) {
    const old = profiles.find(
      (profile) => profile.id === hostBotId(`${host}/p/${previous}`),
    )
    if (old) return old
  }
  return undefined
}

/** Writes one listed profile onto this device. Answers whether it wrote anything. */
async function apply(
  one: ListedProfile,
  host: string,
  hostId: string | undefined,
): Promise<boolean> {
  const profiles = await db.profiles.toArray()
  const held = heldRow(one, profiles, host)
  const base = serverRoot(one.baseUrl)
  if (held) {
    const changes: Partial<Profile> = {}
    if (held.name !== botName(one)) changes.name = botName(one)
    if (held.baseUrl !== `${base}/v1`) changes.baseUrl = `${base}/v1`
    if (held.apiKey !== one.apiKey) changes.apiKey = one.apiKey
    if (held.hermesProfile !== one.name) changes.hermesProfile = one.name
    if (!Object.keys(changes).length) return false
    await updateProfile(held.id, changes)
    return true
  }
  const row = botRow(one, hostId)
  if (await db.tombstones.get(`bot:${row.id}`)) return false
  await saveProfile(row)
  return true
}

/**
 * Adds or updates the bots of every linked host that lists its profiles. Answers whether it wrote
 * a row, so the caller can send the bots document once more.
 */
export async function discoverProfiles(): Promise<boolean> {
  const profiles = await db.profiles.toArray()
  const hosts = new Map<string, Profile>()
  for (const profile of profiles) {
    if (!profile.baseUrl.trim() || !profile.apiKey.trim()) continue
    if (!isDefaultProfile(profile)) continue
    const host = hostOriginUrl(profile.baseUrl)
    if (host && !hosts.has(host)) hosts.set(host, profile)
  }
  let wrote = false
  for (const [host, representative] of hosts) {
    const connection: HostConnection = {
      baseUrl: representative.baseUrl,
      apiKey: representative.apiKey,
    }
    const features = await pluginFeatures(connection).catch(() => undefined)
    if (!features?.includes(PROFILES_LIST_FEATURE)) continue
    const answer = await pluginCall<{ profiles?: unknown }>(connection, "/profiles").catch(
      () => undefined,
    )
    for (const one of listed(answer?.profiles)) {
      if (await apply(one, host, representative.hostId)) wrote = true
    }
  }
  return wrote
}
