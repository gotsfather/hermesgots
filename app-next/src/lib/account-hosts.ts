/**
 * Handing a signed-in account's scoped host credential to linked bots, and taking it back.
 *
 * Each linked bot profile's plugin holds its own credential (`plugin/host_account.py`). Signing in
 * reads the credential first, mints or rotates the token through the site's account route, and
 * stores it through the bot's own plugin route. Signing out revokes every host credential of the
 * account first, then deletes this device's push record and each linked bot's stored credential.
 */
import { callFunction, failure, functionUrl } from "@/lib/account"
import { db, type Profile } from "@/lib/db"
import { getSettings } from "@/lib/device-settings"
import { siteUrl } from "@/lib/native"
import { PluginRefused, forgetPluginInfo, pluginCall, type HostConnection } from "@/lib/plugin-info"

/** What a bot's plugin answers at `/account`: whether this profile holds a credential, and its id. */
export interface PluginAccount {
  linked?: boolean
  hostId?: string
}

/** This device's linked bot profiles: a profile row with a host address and key. */
export async function linkedBotProfiles(): Promise<Profile[]> {
  const profiles = await db.profiles.toArray()
  return profiles.filter((profile) => profile.baseUrl.trim() && profile.apiKey.trim())
}

/** The connection a bot profile's plugin is reached through. */
export function hostOf(profile: Profile): HostConnection {
  return { baseUrl: profile.baseUrl, apiKey: profile.apiKey }
}

/** Mints a new host credential, or rotates the token of one this profile already owns. */
async function mintHostCredential(hostId?: string): Promise<{ hostId: string; token: string }> {
  const response = await callFunction(
    "POST",
    functionUrl("registry", { route: "host" }),
    hostId ? { hostId } : {},
  )
  // A rotation whose host record the account no longer holds mints a fresh one instead.
  if (hostId && response.status === 404) return mintHostCredential()
  if (!response.ok) throw await failure(response)
  const body = (await response.json()) as { hostId?: unknown; token?: unknown }
  if (typeof body.hostId !== "string" || !body.hostId || typeof body.token !== "string" || !body.token) {
    throw new Error("The site's host credential answer couldn't be read.")
  }
  return { hostId: body.hostId, token: body.token }
}

/**
 * Gives one linked bot profile a host credential. A plugin from before the account route answers
 * 404 and is left alone: there is nothing on it that knows how to hold one.
 */
export async function giveHostCredential(host: HostConnection): Promise<void> {
  let read: PluginAccount
  try {
    read = await pluginCall<PluginAccount>(host, "/account")
  } catch (error) {
    if (error instanceof PluginRefused && error.status === 404) return
    throw error
  }
  const held = read.linked && typeof read.hostId === "string" && read.hostId ? read.hostId : undefined
  const { hostId, token } = await mintHostCredential(held)
  await pluginCall(host, "/account", {
    body: { site: siteUrl(), hostId, token },
    signal: AbortSignal.timeout(15_000),
  })
  // The host's advertised features now include registry_push: forget a cached answer from before.
  forgetPluginInfo()
}

/** Deletes one linked bot profile's stored credential. An older plugin has none to delete. */
export async function clearHostCredential(host: HostConnection): Promise<void> {
  try {
    await pluginCall(host, "/account", { method: "DELETE", signal: AbortSignal.timeout(15_000) })
    forgetPluginInfo()
  } catch (error) {
    if (error instanceof PluginRefused && error.status === 404) return
    throw error
  }
}

/** Gives every linked bot profile its own host credential; one failure does not stop another. */
export async function giveLinkedHostCredentials(): Promise<void> {
  const profiles = await linkedBotProfiles()
  await Promise.all(
    profiles.map((profile) =>
      giveHostCredential(hostOf(profile)).catch((error: unknown) => {
        console.debug("[gots] host credential handoff failed", error)
      }),
    ),
  )
}

/** Deletes every linked bot profile's stored credential, best effort. */
export async function clearLinkedHostCredentials(): Promise<void> {
  const profiles = await linkedBotProfiles()
  await Promise.allSettled(profiles.map((profile) => clearHostCredential(hostOf(profile))))
}

/** Revokes every host credential of the signed-in account, refusing when the site does not answer. */
export async function revokeAccountHosts(): Promise<void> {
  const response = await callFunction(
    "POST",
    functionUrl("registry", { route: "hosts/revoke" }),
    {},
  )
  if (!response.ok) throw await failure(response)
}

/** Deletes this device's registered Android push record, where it has one. */
export async function deleteDeviceRecord(): Promise<void> {
  const { fcm } = await getSettings()
  if (!fcm?.device) return
  try {
    await callFunction(
      "DELETE",
      functionUrl("registry", { route: "devices", id: fcm.device }),
    )
  } catch {
    // The account's hosts are already revoked; a device record the site can't be told about is
    // harmless and its token is dropped by the next push Firebase refuses.
  }
}
