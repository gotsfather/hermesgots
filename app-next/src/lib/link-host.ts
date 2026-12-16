/**
 * The host link layer: reads a `gots://link?url=&key=` deep link or a typed address and key,
 * checks the host's `/info`, makes the first host this device's sync server or joins later hosts
 * to that group, and builds the host's bot row.
 *
 * Its runtime imports are `./host-url.ts` and `./local.ts`, both import-free, so
 * `scripts/test-host-link.mjs` runs it under `node --experimental-strip-types`.
 */
import type { Profile } from "./db.ts"
import { schemeOf } from "./host-url.ts"
import { readLocal, writeLocal } from "./local.ts"
import type { SyncServerRecord } from "./setup-step.ts"

export interface HostLinkHost {
  baseUrl: string
  apiKey: string
}

export interface HostCallOptions {
  method?: string
  body?: unknown
}

/** One plugin request to the host; throws when the host refuses it. */
export type HostLinkConnect = (
  host: HostLinkHost,
  path: string,
  options?: HostCallOptions,
) => Promise<unknown>

export interface HostLinkOptions {
  connect: HostLinkConnect
  saveBot: (bot: Profile) => Promise<void> | void
}

export interface LinkedHost {
  bot: Profile
  server: SyncServerRecord
}

export class HostLinkError extends Error {
  readonly status?: number
  /** The host's own code for the refusal, such as `another_group`. */
  readonly code?: string
  /** The sync server address a 409 another-group answer carries. */
  readonly syncServer?: string

  constructor(
    message: string,
    { status, code, syncServer }: { status?: number; code?: string; syncServer?: string } = {},
  ) {
    super(message)
    this.name = "HostLinkError"
    this.status = status
    this.code = code
    this.syncServer = syncServer
  }
}

const SYNC_SERVER_KEY = "sync-server"

const serverListeners = new Set<() => void>()

let heldRaw: string | null | undefined
let heldServer: SyncServerRecord | null = null

function parseServer(raw: string | null): SyncServerRecord | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as Partial<SyncServerRecord> | null
    if (
      value &&
      typeof value.url === "string" &&
      typeof value.key === "string" &&
      typeof value.group === "string" &&
      value.url &&
      value.key &&
      value.group
    ) {
      return { url: value.url, key: value.key, group: value.group }
    }
  } catch {
    // A record this device can't read is no sync server.
  }
  return null
}

/** This device's sync server record, or null before a host links. */
export function readSyncServer(): SyncServerRecord | null {
  const raw = readLocal(SYNC_SERVER_KEY)
  if (raw === heldRaw) return heldServer
  heldRaw = raw
  heldServer = parseServer(raw)
  return heldServer
}

/** Listens for a change to the stored sync server record. */
export function subscribeSyncServer(listener: () => void) {
  serverListeners.add(listener)
  return () => {
    serverListeners.delete(listener)
  }
}

export function writeSyncServer(record: SyncServerRecord | null) {
  writeLocal(SYNC_SERVER_KEY, record ? JSON.stringify(record) : null)
  for (const listener of serverListeners) listener()
}

/**
 * A host's address as the app stores it: scheme (https where none is typed), host and port, any
 * path under it, no trailing slash and no `/v1` API suffix; or undefined where it isn't an http(s)
 * address the sync route accepts.
 */
export function normalizeHostAddress(input: string): string | undefined {
  const typed = input.trim()
  if (!typed) return undefined
  let url: URL
  try {
    url = new URL(schemeOf(typed) ? typed : `https://${typed}`)
  } catch {
    return undefined
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return undefined
  if (!url.hostname || url.search || url.hash || url.username || url.password) return undefined
  let path = url.pathname.replace(/\/+$/, "")
  if (/\/v1$/i.test(path)) path = path.slice(0, -3).replace(/\/+$/, "")
  return `${url.protocol}//${url.host}${path}`
}

/** The `gots://link?url=…&key=…` deep link's host address and key, or null for any other link. */
export function parseHostLink(link: string): { url: string; key: string } | null {
  let parsed: URL
  try {
    parsed = new URL(link.trim())
  } catch {
    return null
  }
  if (parsed.protocol !== "gots:" || parsed.hostname.toLowerCase() !== "link") return null
  if (parsed.pathname && parsed.pathname !== "/") return null
  const key = (parsed.searchParams.get("key") ?? "").trim()
  const url = normalizeHostAddress(parsed.searchParams.get("url") ?? "")
  if (!url || !key) return null
  return { url, key }
}

/** The bot id a host address gets, stable across the equivalent ways the same host is written. */
export function hostBotId(address: string): string {
  return `host:${normalizeHostAddress(address) ?? address.trim()}`
}

function objectOf(value: unknown, what: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new HostLinkError(`The host's ${what} couldn't be read.`, { code: "bad_answer" })
  return value as Record<string, unknown>
}

interface HostInfo {
  profile: string
  displayName: string
  features: string[]
}

function readHostInfo(value: unknown): HostInfo {
  const info = objectOf(value, "info")
  const features = Array.isArray(info.features)
    ? info.features.filter((item): item is string => typeof item === "string")
    : []
  return {
    profile: typeof info.profile === "string" ? info.profile : "",
    displayName: typeof info.display_name === "string" ? info.display_name.trim() : "",
    features,
  }
}

interface GroupAnswer {
  hostId: string | undefined
  group: string | undefined
}

function readGroupAnswer(value: unknown): GroupAnswer {
  const answer = objectOf(value, "sync group")
  const hostId = answer.hostId
  const group = answer.group
  if (hostId !== undefined && hostId !== null && typeof hostId !== "string")
    throw new HostLinkError("The host's sync group couldn't be read.", { code: "bad_answer" })
  if (group !== undefined && group !== null && typeof group !== "string")
    throw new HostLinkError("The host's sync group couldn't be read.", { code: "bad_answer" })
  return {
    hostId: typeof hostId === "string" && hostId ? hostId : undefined,
    group: typeof group === "string" && group ? group : undefined,
  }
}

async function checkHost(connect: HostLinkConnect, host: HostLinkHost): Promise<HostInfo> {
  const info = readHostInfo(await connect(host, "/info", { method: "GET" }))
  if (info.profile !== "default")
    throw new HostLinkError("Only the default Hermes profile can link.", {
      code: "not_default_profile",
    })
  if (!info.features.includes("sync_host"))
    throw new HostLinkError("This host can't hold sync. Update the Gots plugin.", {
      code: "not_sync_host",
    })
  return info
}

/** Makes the first linked host this device's sync server and stores its group. */
async function linkSyncServer(
  connect: HostLinkConnect,
  host: HostLinkHost,
  address: string,
  key: string,
): Promise<{ hostId: string | undefined; server: SyncServerRecord }> {
  readGroupAnswer(await connect(host, "/sync/group", { method: "GET" }))
  const minted = readGroupAnswer(await connect(host, "/sync/group", { method: "POST" }))
  if (!minted.group)
    throw new HostLinkError("The host answered no sync group.", { code: "bad_answer" })
  const server: SyncServerRecord = { url: address, key, group: minted.group }
  writeSyncServer(server)
  return { hostId: minted.hostId, server }
}

/** Joins a later host to this device's group, answering the host's id. */
async function joinSyncServer(
  connect: HostLinkConnect,
  host: HostLinkHost,
  server: SyncServerRecord,
  address: string,
): Promise<string | undefined> {
  const current = readGroupAnswer(await connect(host, "/sync/group", { method: "GET" }))
  if (current.group && current.group !== server.group)
    throw new HostLinkError("This host is in another sync group.", {
      status: 409,
      code: "another_group",
    })
  if (current.group) return current.hostId
  const joined = readGroupAnswer(
    await connect(host, "/sync/group/join", {
      method: "POST",
      body: { group: server.group, syncServer: server.url, address },
    }),
  )
  if (joined.group && joined.group !== server.group)
    throw new HostLinkError("This host is in another sync group.", {
      status: 409,
      code: "another_group",
    })
  return joined.hostId
}

function botRow(address: string, key: string, info: HostInfo, hostId: string | undefined): Profile {
  const at = Date.now()
  return {
    id: hostBotId(address),
    name: info.displayName || "Hermes",
    baseUrl: `${address}/v1`,
    apiKey: key,
    model: "hermes-agent",
    botId: "bubble",
    ...(hostId ? { hostId } : {}),
    hermesProfile: info.profile,
    createdAt: at,
    updatedAt: at,
  }
}

/**
 * Links one host by its address and key. The first host becomes this device's sync server; later
 * hosts join its group. A host in another group is refused before any bot row is saved.
 */
export async function linkHost(
  input: { url: string; key: string },
  { connect, saveBot }: HostLinkOptions,
): Promise<LinkedHost> {
  const address = normalizeHostAddress(input.url)
  if (!address)
    throw new HostLinkError("Enter a host address like https://hermes.example.", {
      code: "invalid_address",
    })
  const key = input.key.trim()
  if (!key) throw new HostLinkError("Enter the API key.", { code: "invalid_key" })
  const host: HostLinkHost = { baseUrl: `${address}/v1`, apiKey: key }
  const info = await checkHost(connect, host)
  const held = readSyncServer()
  const { hostId, server } = held
    ? { hostId: await joinSyncServer(connect, host, held, address), server: held }
    : await linkSyncServer(connect, host, address, key)
  const bot = botRow(address, key, info, hostId)
  await saveBot(bot)
  return { bot, server }
}
