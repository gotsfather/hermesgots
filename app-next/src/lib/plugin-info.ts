/**
 * What a bot's Gots plugin says it can do (`GET /info`, its `features`), asked once a few minutes per
 * server. A control backed by a feature the host doesn't advertise stays hidden, so the new app works
 * against older plugins without asking a route that isn't there.
 */
import { useEffect, useState } from "react"

import { READ_TIMEOUT_MS } from "@/lib/freshness"
import { pluginRoot } from "@/lib/host-url"
import { ask } from "@/lib/net-watch"

export interface HostConnection {
  baseUrl: string
  apiKey: string
}

/** How long one answer stands before the next ask. */
const KEPT_MS = 5 * 60_000

/** What `/info` says: the features, and the host's own words for why it can't show a browser. */
export interface PluginInfo {
  features: string[]
  browserReason?: string
  /** Whether Research can run on the host, its words where it can't, and whether a mission can be
   *  written with another model than the bot's own. */
  /** Research's state; `models` and `providers` say whether a rewrite may pick each. */
  research?: { ready: boolean; reason: string; models: boolean; providers: boolean }
}

const answers = new Map<string, { at: number; info: Promise<PluginInfo | undefined> }>()

/** The plugin's answer, or undefined when the host didn't answer. */
export function pluginInfo(host: HostConnection): Promise<PluginInfo | undefined> {
  const key = `${host.baseUrl}\n${host.apiKey}`
  const kept = answers.get(key)
  if (kept && Date.now() - kept.at < KEPT_MS) return kept.info
  const info = ask(`${pluginRoot(host.baseUrl)}/info`, {
    headers: host.apiKey ? { Authorization: `Bearer ${host.apiKey}` } : {},
    signal: AbortSignal.timeout(READ_TIMEOUT_MS),
  })
    .then(async (response) => {
      // A host without `/info` (a 404) is an older plugin and has no features; any other failure is
      // asked again rather than kept.
      if (response.status === 404) return { features: [] }
      if (!response.ok) throw new Error(`The host answered ${response.status}.`)
      const body = (await response.json()) as {
        features?: unknown
        browser_reason?: unknown
        research?: {
          ready?: unknown
          reason?: unknown
          writers?: { model?: unknown; provider?: unknown }
        }
      }
      const reason = typeof body.browser_reason === "string" ? body.browser_reason.trim() : ""
      const research =
        body.research && typeof body.research === "object" ? body.research : undefined
      return {
        features: Array.isArray(body.features)
          ? body.features.filter((f): f is string => typeof f === "string")
          : [],
        ...(reason ? { browserReason: reason } : {}),
        ...(research
          ? {
              research: {
                ready: research.ready !== false,
                reason: typeof research.reason === "string" ? research.reason : "",
                models: research.writers?.model === true,
                providers: research.writers?.provider === true,
              },
            }
          : {}),
      }
    })
    .catch(() => {
      // A miss is asked again next time, rather than kept as a host with no features for minutes.
      if (answers.get(key)?.info === info) answers.delete(key)
      return undefined
    })
  answers.set(key, { at: Date.now(), info })
  return info
}

/** The plugin's features, or undefined when the host didn't answer. */
export async function pluginFeatures(host: HostConnection): Promise<string[] | undefined> {
  return (await pluginInfo(host))?.features
}

/**
 * The plugin's answer for a page that draws from it: undefined while it's asked, null when the
 * host didn't answer.
 */
export function usePluginInfo(host: HostConnection | undefined): PluginInfo | null | undefined {
  const baseUrl = host?.baseUrl
  const apiKey = host?.apiKey
  const [answer, setAnswer] = useState<{ key: string; info: PluginInfo | null }>()
  const key = `${baseUrl}\n${apiKey}`
  useEffect(() => {
    if (baseUrl === undefined || apiKey === undefined) return
    let gone = false
    void pluginInfo({ baseUrl, apiKey }).then((info) => {
      if (!gone) setAnswer({ key: `${baseUrl}\n${apiKey}`, info: info ?? null })
    })
    return () => {
      gone = true
    }
  }, [baseUrl, apiKey])
  return answer?.key === key ? answer.info : undefined
}

/** Whether the bot's plugin advertises one feature; false while it can't say. */
export async function hasFeature(host: HostConnection, feature: string): Promise<boolean> {
  return Boolean((await pluginFeatures(host))?.includes(feature))
}

/**
 * A request to a bot's plugin with the key and a timeout, its answer as it came. Throws
 * `PluginRefused`, with the plugin's own words where it gave some, on a status that isn't ok.
 */
export async function pluginFetch(
  host: HostConnection,
  path: string,
  {
    body,
    type,
    method,
    signal,
  }: { body?: BodyInit; type?: string; method?: string; signal?: AbortSignal } = {},
): Promise<Response> {
  const response = await fetch(`${pluginRoot(host.baseUrl)}${path}`, {
    method: method ?? (body === undefined ? "GET" : "POST"),
    headers: {
      ...(host.apiKey ? { Authorization: `Bearer ${host.apiKey}` } : {}),
      ...(type ? { "Content-Type": type } : {}),
    },
    ...(body === undefined ? {} : { body }),
    signal: signal ?? AbortSignal.timeout(READ_TIMEOUT_MS),
  })
  if (!response.ok) {
    let said: string | undefined
    let code: string | undefined
    let syncServer: string | undefined
    try {
      const answer = (await response.json()) as {
        error?: string | { message?: string; code?: unknown }
        syncServer?: unknown
      }
      said = typeof answer.error === "string" ? answer.error : answer.error?.message
      const named = typeof answer.error === "object" ? answer.error?.code : undefined
      code = typeof named === "string" && named ? named : undefined
      syncServer =
        typeof answer.syncServer === "string" && answer.syncServer ? answer.syncServer : undefined
    } catch {
      // Not JSON.
    }
    throw new PluginRefused(
      said ?? `The host answered ${response.status}.`,
      response.status,
      code,
      syncServer,
    )
  }
  return response
}

/** Plain JSON to and from a bot's plugin, with the key and a timeout. Throws on a status that isn't ok. */
export async function pluginCall<T = unknown>(
  host: HostConnection,
  path: string,
  { body, method, signal }: { body?: unknown; method?: string; signal?: AbortSignal } = {},
): Promise<T> {
  const response = await pluginFetch(host, path, {
    method,
    signal,
    ...(body === undefined ? {} : { body: JSON.stringify(body), type: "application/json" }),
  })
  return (await response.json().catch(() => ({}))) as T
}

/** A file's bytes from a bot's plugin, read with the key. */
export async function pluginBlob(host: HostConnection, path: string, signal?: AbortSignal) {
  return (await pluginFetch(host, path, { signal })).blob()
}

/** Bytes sent to a bot's plugin as they are, with the key; its JSON answer back. */
export async function pluginUpload<T = unknown>(
  host: HostConnection,
  path: string,
  file: Blob,
  signal?: AbortSignal,
): Promise<T> {
  const response = await pluginFetch(host, path, {
    body: file,
    type: file.type || "application/octet-stream",
    signal,
  })
  return (await response.json().catch(() => ({}))) as T
}

export class PluginRefused extends Error {
  readonly status: number
  /** The host's own name for the refusal, where it gives one: a canvas's consent hold is one. */
  readonly code?: string
  /** The sync server a `another_group` refusal names, where the host gives one. */
  readonly syncServer?: string
  constructor(message: string, status: number, code?: string, syncServer?: string) {
    super(message)
    this.name = "PluginRefused"
    this.status = status
    if (code) this.code = code
    if (syncServer) this.syncServer = syncServer
  }
}

/** The routes of one of the plugin's lists: `/meetings`, `/meetings/<id>`, `/meetings/<id>/retry`. */
export const listRoutes =
  (list: string) =>
  (id = "", route = "") =>
    `/${list}${id ? `/${encodeURIComponent(id)}` : ""}${route}`

/** The item a host's answer has to carry. */
export function mustBe<T>(item: T | undefined | null): T {
  if (!item) throw new PluginRefused("The host's answer couldn't be read.", 502)
  return item
}

/** A removal where an item the host no longer has counts as done. */
export async function goneIsDone(remove: () => Promise<unknown>) {
  try {
    await remove()
  } catch (error) {
    if (error instanceof PluginRefused && error.status === 404) return
    throw error
  }
}
