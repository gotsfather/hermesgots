/**
 * The app-side wiring of the host link layer: plugin requests through `pluginCall` and bot rows
 * through the device's profile store.
 */
import { db } from "@/lib/db"
import {
  HostLinkError,
  linkHost,
  parseHostLink,
  type HostLinkConnect,
  type LinkedHost,
} from "@/lib/link-host"
import { PluginRefused, pluginCall } from "@/lib/plugin-info"

const connect: HostLinkConnect = async (host, path, options) => {
  try {
    return await pluginCall(host, path, options)
  } catch (error) {
    if (error instanceof PluginRefused)
      throw new HostLinkError(error.message, {
        status: error.status,
        code: error.code,
        syncServer: error.syncServer,
      })
    throw error
  }
}

/** The one link flow both a QR deep link and a typed address and key run. */
export function linkHostFromInput(input: { url: string; key: string }): Promise<LinkedHost> {
  return linkHost(input, {
    connect,
    saveBot: async (bot) => {
      await db.profiles.put(bot)
    },
  })
}

/** Links a host from a typed address and API key. */
export function linkHostFromEntry(address: string, key: string): Promise<LinkedHost> {
  return linkHostFromInput({ url: address, key })
}

/** Links the host a `gots://link?url=…&key=…` address names. */
export function linkHostFromLink(link: string): Promise<LinkedHost> {
  const input = parseHostLink(link)
  if (!input)
    return Promise.reject(
      new HostLinkError("That link isn't a host link.", { code: "bad_link", status: 400 }),
    )
  return linkHostFromInput(input)
}
