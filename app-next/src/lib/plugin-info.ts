/**
 * What a bot's Gots plugin says it can do (`GET /info`, its `features`), asked once a few minutes per
 * server. A control backed by a feature the host doesn't advertise stays hidden, so the new app works
 * against older plugins without asking a route that isn't there.
 */
import { READ_TIMEOUT_MS } from "@/lib/freshness"
import { pluginRoot } from "@/lib/host-url"
import { ask } from "@/lib/net-watch"

export interface HostConnection {
  baseUrl: string
  apiKey: string
}

/** How long one answer stands before the next ask. */
const KEPT_MS = 5 * 60_000

const answers = new Map<string, { at: number; features: Promise<string[] | undefined> }>()

/**
 * The plugin's features, or undefined when the host didn't answer. Only an answer is kept: a host
 * without `/info` (a 404) is an older plugin and has none, and any other failure is asked again.
 */
export function pluginFeatures(host: HostConnection): Promise<string[] | undefined> {
  const key = `${host.baseUrl}\n${host.apiKey}`
  const kept = answers.get(key)
  if (kept && Date.now() - kept.at < KEPT_MS) return kept.features
  const features = ask(`${pluginRoot(host.baseUrl)}/info`, {
    headers: host.apiKey ? { Authorization: `Bearer ${host.apiKey}` } : {},
    signal: AbortSignal.timeout(READ_TIMEOUT_MS),
  })
    .then(async (response) => {
      if (response.status === 404) return []
      if (!response.ok) throw new Error(`The host answered ${response.status}.`)
      const body = (await response.json()) as { features?: unknown }
      return Array.isArray(body.features)
        ? body.features.filter((f): f is string => typeof f === "string")
        : []
    })
    .catch(() => {
      // A miss is asked again next time, rather than kept as a host with no features for minutes.
      if (answers.get(key)?.features === features) answers.delete(key)
      return undefined
    })
  answers.set(key, { at: Date.now(), features })
  return features
}

/** Whether the bot's plugin advertises one feature; false while it can't say. */
export async function hasFeature(host: HostConnection, feature: string): Promise<boolean> {
  return Boolean((await pluginFeatures(host))?.includes(feature))
}

/** Plain JSON to and from a bot's plugin, with the key and a timeout. Throws on a status that isn't ok. */
export async function pluginCall<T = unknown>(
  host: HostConnection,
  path: string,
  { body, method, signal }: { body?: unknown; method?: string; signal?: AbortSignal } = {},
): Promise<T> {
  const response = await ask(`${pluginRoot(host.baseUrl)}${path}`, {
    method: method ?? (body === undefined ? "GET" : "POST"),
    headers: {
      ...(host.apiKey ? { Authorization: `Bearer ${host.apiKey}` } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: signal ?? AbortSignal.timeout(READ_TIMEOUT_MS),
  })
  if (!response.ok) {
    let said: string | undefined
    try {
      const answer = (await response.json()) as { error?: string | { message?: string } }
      said = typeof answer.error === "string" ? answer.error : answer.error?.message
    } catch {
      // Not JSON.
    }
    throw new PluginRefused(said ?? `The host answered ${response.status}.`, response.status)
  }
  return (await response.json().catch(() => ({}))) as T
}

export class PluginRefused extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = "PluginRefused"
    this.status = status
  }
}
