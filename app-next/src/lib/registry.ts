import { callFunction, failure, functionUrl } from "@/lib/account"
import { serverRoot } from "@/lib/host-url"
import { db, DEFAULT_BOT_ID, DEFAULT_PROFILE, deleteProfile, updateProfile } from "@/lib/db"
import { siteUrl } from "@/lib/native"
import { localFields } from "@/lib/registry-fields"
import { inboxKey, inboxPublic } from "@/lib/sync"
import { inboxFingerprint, openFromInbox, toBase32, type SealedToInbox } from "@/lib/vault"

/**
 * The bot registry (`netlify/lib/registry.ts`): Gots plugins register their Hermes profiles there,
 * sealed to the account's inbox, and every device turns the records into bots. The same records
 * today's app reads, turned into bots the same way.
 */

interface RegistryBot {
  hostId: string
  keyId: string
  sealed: SealedToInbox
  enabled: boolean
  adopts?: string
}

/** What a plugin seals for the app (`record` in `plugin/link.py`). */
interface BotRecord {
  name: string
  profile?: string
  baseUrl: string
  apiKey: string
  pluginVersion?: string
}

export const PLUGIN_REPO = "gotsfather/hermesgots/plugin"

function registryUrl(route: string, id?: string) {
  return functionUrl("registry", id ? { route, id } : { route })
}

async function send(method: string, route: string, id?: string, body?: unknown) {
  const response = await callFunction(method, registryUrl(route, id), body)
  if (!response.ok) throw await failure(response)
  return response
}

async function sha256Hex(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("")
}

export interface LinkCode {
  code: string
  expiresAt: number
}

/**
 * A new link code. Only the code's id and the secret's hash reach the registry, and the code carries
 * the inbox key's fingerprint, so the plugin can tell the key it's handed is this account's.
 */
export async function mintLinkCode(): Promise<LinkCode> {
  const publicKey = inboxPublic()
  if (!publicKey) throw new Error("Turn on sync first.")
  const codeId = toBase32(crypto.getRandomValues(new Uint8Array(5)))
  const secret = toBase32(crypto.getRandomValues(new Uint8Array(10)))
  const fingerprint = toBase32(await inboxFingerprint(publicKey))
  const response = await send("POST", "codes", undefined, {
    codeId,
    secretHash: await sha256Hex(secret),
  })
  const { expiresAt } = (await response.json()) as { expiresAt: number }
  return { code: `mk_${codeId}-${secret}-${fingerprint}`, expiresAt }
}

/** The two commands that install the plugin and link the host's default profile with `code`. */
export function linkCommands(code: string, site = siteUrl()) {
  return [
    `hermes plugins install ${PLUGIN_REPO} --enable`,
    `hermes gots link ${code} --site ${site}`,
  ]
}

/** Points a renamed profile's new registry record at the bot it already is, so it keeps its chats. */
export async function adoptRegistryBot(botId: string, existingId: string) {
  await send("PATCH", "bots", botId, { adopts: existingId })
}

/** Unlinks the host that registered a bot, with every bot it registered, on every device. */
export async function removeHost(hostId: string) {
  await send("DELETE", "hosts", hostId)
  for (const profile of await db.profiles.filter((p) => p.hostId === hostId).toArray()) {
    await deleteProfile(profile.id)
  }
}

/** The plugin hands over the server's URL; bots point at its `/v1`. */
function apiUrl(baseUrl: string) {
  return `${serverRoot(baseUrl)}/v1`
}

let running: Promise<void> | undefined
/** Bumped by sign-out, so a read still on its way when the account left writes nothing. */
let generation = 0

/** Stops every registry read under way from writing; sign-out calls it before clearing the device. */
export function stopRegistryReads() {
  generation++
}

/**
 * Brings the bots in line with the registry: records become bots (taking over a bot added by hand
 * in today's app for the same server, so its chats stay), changes land in place, and bots whose host
 * left go. A failed read changes nothing, so an outage never empties the list.
 */
export function syncRegistry(): Promise<void> {
  running ??= pull().finally(() => {
    running = undefined
  })
  return running
}

async function pull() {
  const started = generation
  const gone = () => generation !== started
  const inbox = await inboxKey()
  if (!inbox || gone()) return
  const response = await send("GET", "bots")
  const { bots } = (await response.json()) as { bots: Record<string, RegistryBot> }
  if (gone()) return
  const profiles = new Map((await db.profiles.toArray()).map((p) => [p.id, p]))
  const present = new Set<string>()
  for (const [botId, record] of Object.entries(bots)) {
    let id = record.adopts ?? botId
    present.add(id)
    if (record.keyId !== inbox.keyId) continue
    let value: BotRecord
    try {
      value = await openFromInbox<BotRecord>(
        inbox.key,
        record.sealed,
        `gots:${inbox.userId}:bot:${botId}`,
      )
    } catch {
      // Sealed to a key this device doesn't hold yet; the host re-seals on its next check-in.
      continue
    }
    if (gone()) return
    const local = localFields(record, value)
    if (!record.adopts && !profiles.has(botId)) {
      const manual = [...profiles.values()].find(
        (p) =>
          !p.hostId &&
          p.apiKey === value.apiKey &&
          serverRoot(p.baseUrl) === serverRoot(value.baseUrl),
      )
      if (manual) {
        await send("PATCH", "bots", botId, { adopts: manual.id })
        if (gone()) return
        present.delete(id)
        id = manual.id
        present.add(id)
      }
    }
    const existing = profiles.get(id)
    const baseUrl = apiUrl(value.baseUrl)
    if (gone()) return
    if (existing) {
      const nextName = value.name.trim() || existing.name
      if (
        existing.name !== nextName ||
        existing.baseUrl !== baseUrl ||
        existing.apiKey !== value.apiKey ||
        existing.hostId !== record.hostId
      ) {
        const fields = { name: nextName, baseUrl, apiKey: value.apiKey, hostId: record.hostId }
        await updateProfile(id, fields)
        // Taken over now, so a later record in this read can't take it over again.
        profiles.set(id, { ...existing, ...fields })
      }
      // Every write wakes every list of bots, so only what changed is written.
      const changed = Object.entries(local).some(
        ([field, v]) => existing[field as keyof typeof existing] !== v,
      )
      if (changed) await db.profiles.update(id, local)
      continue
    }
    // Removed in this app, and its host's removal still on its way.
    if (await db.tombstones.get(`bot:${id}`)) continue
    if (gone()) return
    const now = Date.now()
    await db.profiles.add({
      ...DEFAULT_PROFILE,
      id,
      name: value.name,
      baseUrl,
      apiKey: value.apiKey,
      hostId: record.hostId,
      botId: DEFAULT_BOT_ID,
      createdAt: now,
      updatedAt: now,
      ...local,
    })
  }
  for (const profile of await db.profiles.toArray()) {
    if (gone()) return
    if (profile.hostId && !present.has(profile.id)) await deleteProfile(profile.id)
  }
}
