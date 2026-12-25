import { Hono, type Context } from "hono"
import { profileBaseUrl } from "../link/link.ts"
import {
  InvalidChatsError,
  InvalidReadsError,
  filterReadsSince,
  isPlainObject,
} from "../model/merge.ts"
import { CLI_VERSION, MAX_SYNC_DOC_BYTES, PLUGIN_PREFIX } from "../model/types.ts"
import { checkSyncDocName, HostStore, SyncError } from "../store/host-store.ts"
import {
  applyCorsHeaders,
  bearerTokenOf,
  constantTimeEqual,
  errorJson,
  isAllowedHost,
  isAllowedOrigin,
} from "./security.ts"

const DEFAULT_FEATURES = ["sync_host", "profiles_list", "chats", "read_sync", "draft_text"]
const SECONDARY_FEATURES = ["chats", "read_sync", "draft_text"]

export interface CreateAppOptions {
  store: HostStore
}

async function readBoundedJson(c: Context, maxBytes: number): Promise<Record<string, unknown>> {
  const declared = c.req.header("content-length")
  if (declared !== undefined) {
    const parsedLen = Number(declared)
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      throw new SyncError("Document too large", 413)
    }
  }
  const buf = await c.req.arrayBuffer()
  if (buf.byteLength > maxBytes) {
    throw new SyncError("Document too large", 413)
  }
  if (buf.byteLength === 0) return {}
  let parsed: unknown
  try {
    parsed = JSON.parse(Buffer.from(buf).toString("utf8"))
  } catch {
    throw new SyncError("Invalid JSON", 400)
  }
  if (!isPlainObject(parsed)) {
    throw new SyncError("Body must be a JSON object", 400)
  }
  return parsed
}

function handleSyncError(c: Context, err: unknown): Response {
  if (err instanceof SyncError) {
    return errorJson(c, err.message, err.status, {
      code: err.code,
      syncServer: err.syncServer,
    })
  }
  throw err
}

export function createApp(options: CreateAppOptions): Hono {
  const { store } = options
  const app = new Hono()

  // Enforce Host (DNS rebinding guard) and CORS on every response, including errors and 404s.
  app.use("*", async (c, next) => {
    const config = await store.readConfig()
    const hostHeader = c.req.header("host")
    if (!isAllowedHost(hostHeader, config?.url)) {
      return errorJson(c, "Host not allowed", 403, { code: "forbidden_host" })
    }

    const originHeader = c.req.header("origin")
    let matchedOrigin: string | undefined
    if (originHeader !== undefined) {
      matchedOrigin = isAllowedOrigin(originHeader, config?.origins ?? [])
      if (!matchedOrigin) {
        return errorJson(c, "Origin not allowed", 403, { code: "forbidden_origin" })
      }
      applyCorsHeaders(c.res.headers, matchedOrigin)
    }

    if (c.req.method === "OPTIONS") {
      const headers = new Headers()
      if (matchedOrigin) applyCorsHeaders(headers, matchedOrigin)
      return new Response(null, { status: 204, headers })
    }

    await next()
    if (matchedOrigin) {
      applyCorsHeaders(c.res.headers, matchedOrigin)
    }
  })

  app.notFound((c) => errorJson(c, "Not found", 404, { code: "not_found" }))
  app.onError((err, c) => errorJson(c, err.message || "Internal server error", 500))

  const requireProfileKey = async (
    c: Context,
    profileName: string,
  ): Promise<{ ok: true; profileName: string } | { ok: false; response: Response }> => {
    const config = await store.readConfig()
    const profile = config?.profiles.find((p) => p.name === profileName)
    if (!profile) {
      return { ok: false, response: errorJson(c, "Profile not found", 404, { code: "not_found" }) }
    }
    const token = bearerTokenOf(c.req.header("authorization"))
    const keysFile = await store.readKeys()
    const expected = keysFile.keys[profileName]
    if (!token || !expected || !constantTimeEqual(token, expected)) {
      return {
        ok: false,
        response: errorJson(c, "Invalid or missing API key", 401, { code: "unauthorized" }),
      }
    }
    return { ok: true, profileName }
  }

  // Health (keyless)
  app.get("/health", (c) => c.json({ ok: true, status: "ok", version: CLI_VERSION }))
  app.get("/p/:profile/health", (c) => c.json({ ok: true, status: "ok", version: CLI_VERSION }))

  // Info
  const handleInfo = async (c: Context, profileName: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const profile = await store.getProfile(profileName)
    if (!profile) return errorJson(c, "Profile not found", 404, { code: "not_found" })
    const isDefault = profileName === "default"
    return c.json({
      name: "gots",
      version: CLI_VERSION,
      profile: profile.name,
      display_name: profile.displayName,
      runtime: profile.agent,
      features: isDefault ? DEFAULT_FEATURES : SECONDARY_FEATURES,
    })
  }
  app.get(`${PLUGIN_PREFIX}/info`, (c) => handleInfo(c, "default"))
  app.get(`${PLUGIN_PREFIX}/p/:profile/info`, (c) => handleInfo(c, c.req.param("profile")))

  // Profiles listing (default profile only)
  app.get(`${PLUGIN_PREFIX}/profiles`, async (c) => {
    const auth = await requireProfileKey(c, "default")
    if (!auth.ok) return auth.response
    const config = await store.readConfig()
    if (!config) return c.json({ object: "gots.profiles", profiles: [] })
    const keysFile = await store.readKeys()
    const rows = config.profiles.map((p) => ({
      name: p.name,
      display_name: p.displayName,
      base_url: profileBaseUrl(config.url, p.name),
      api_key: keysFile.keys[p.name] ?? "",
      previous_names: p.previousNames,
    }))
    return c.json({ object: "gots.profiles", profiles: rows })
  })
  app.get(`${PLUGIN_PREFIX}/p/:profile/profiles`, async (c) => {
    const auth = await requireProfileKey(c, c.req.param("profile"))
    if (!auth.ok) return auth.response
    return errorJson(c, "Only the default profile lists this host's profiles.", 403, {
      code: "not_default_profile",
    })
  })

  // Named profiles may never access sync (including keyless /sync/members).
  const refuseNamedSync = (c: Context) =>
    errorJson(c, "Sync serves the default profile only.", 403, { code: "forbidden" })
  app.all(`${PLUGIN_PREFIX}/p/:profile/sync/*`, refuseNamedSync)
  app.all(`${PLUGIN_PREFIX}/p/:profile/sync`, refuseNamedSync)

  // Sync group
  app.get(`${PLUGIN_PREFIX}/sync/group`, async (c) => {
    const auth = await requireProfileKey(c, "default")
    if (!auth.ok) return auth.response
    return c.json(await store.getSyncGroup())
  })
  app.post(`${PLUGIN_PREFIX}/sync/group`, async (c) => {
    const auth = await requireProfileKey(c, "default")
    if (!auth.ok) return auth.response
    try {
      return c.json(await store.mintSyncGroup())
    } catch (err) {
      return handleSyncError(c, err)
    }
  })
  app.post(`${PLUGIN_PREFIX}/sync/group/join`, async (c) => {
    const auth = await requireProfileKey(c, "default")
    if (!auth.ok) return auth.response
    try {
      const body = await readBoundedJson(c, MAX_SYNC_DOC_BYTES)
      return c.json(await store.joinSyncGroup(body.group, body.syncServer, body.address))
    } catch (err) {
      return handleSyncError(c, err)
    }
  })
  // Keyless: the unguessable group id is the join credential.
  app.post(`${PLUGIN_PREFIX}/sync/members`, async (c) => {
    try {
      const body = await readBoundedJson(c, MAX_SYNC_DOC_BYTES)
      const members = await store.recordMember(body.group, body.hostId, body.name, body.address)
      return c.json({ members })
    } catch (err) {
      return handleSyncError(c, err)
    }
  })

  // Sync documents
  app.get(`${PLUGIN_PREFIX}/sync/docs/:name`, async (c) => {
    const auth = await requireProfileKey(c, "default")
    if (!auth.ok) return auth.response
    try {
      const found = await store.readSyncDoc(c.req.param("name"))
      if (!found) return errorJson(c, "Not found", 404)
      return c.json(found)
    } catch (err) {
      return handleSyncError(c, err)
    }
  })

  const handleWriteSyncDoc = async (c: Context) => {
    const auth = await requireProfileKey(c, "default")
    if (!auth.ok) return auth.response
    try {
      const name = checkSyncDocName(c.req.param("name") ?? "")
      const body = await readBoundedJson(c, MAX_SYNC_DOC_BYTES)
      if (
        "etag" in body &&
        body.etag !== undefined &&
        body.etag !== null &&
        typeof body.etag !== "string"
      ) {
        throw new SyncError("Invalid etag", 400)
      }
      const etag = typeof body.etag === "string" && body.etag ? body.etag : undefined
      return c.json(await store.writeSyncDoc(name, body.data, etag))
    } catch (err) {
      return handleSyncError(c, err)
    }
  }
  app.post(`${PLUGIN_PREFIX}/sync/docs/:name`, handleWriteSyncDoc)
  app.put(`${PLUGIN_PREFIX}/sync/docs/:name`, handleWriteSyncDoc)

  app.delete(`${PLUGIN_PREFIX}/sync/docs/:name`, async (c) => {
    const auth = await requireProfileKey(c, "default")
    if (!auth.ok) return auth.response
    try {
      await store.deleteSyncDoc(c.req.param("name"))
      return c.body(null, 204)
    } catch (err) {
      return handleSyncError(c, err)
    }
  })

  // Chats
  const handleGetChats = async (c: Context, profileName: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const chats = await store.readChats(profileName)
    return c.json({ object: "gots.chats", chats })
  }
  const handleMergeChats = async (c: Context, profileName: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    let body: Record<string, unknown>
    try {
      body = await readBoundedJson(c, 4 * MAX_SYNC_DOC_BYTES)
    } catch (err) {
      return handleSyncError(c, err)
    }
    try {
      const chats = await store.mergeProfileChats(profileName, body.chats)
      return c.json({ object: "gots.chats", chats })
    } catch (err) {
      if (err instanceof InvalidChatsError) {
        return errorJson(c, err.message, 400)
      }
      throw err
    }
  }
  app.get(`${PLUGIN_PREFIX}/chats`, (c) => handleGetChats(c, "default"))
  app.post(`${PLUGIN_PREFIX}/chats`, (c) => handleMergeChats(c, "default"))
  app.get(`${PLUGIN_PREFIX}/p/:profile/chats`, (c) => handleGetChats(c, c.req.param("profile")))
  app.post(`${PLUGIN_PREFIX}/p/:profile/chats`, (c) => handleMergeChats(c, c.req.param("profile")))

  // Reads
  const handleGetReads = async (c: Context, profileName: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const sinceRaw = c.req.query("since")
    let since: number | undefined
    if (sinceRaw !== undefined) {
      if (!/^-?\d+$/.test(sinceRaw)) {
        return errorJson(c, "since must be a moment", 400)
      }
      since = Number(sinceRaw)
    }
    const reads = filterReadsSince(await store.readReads(profileName), since)
    return c.json({ object: "gots.reads", reads })
  }
  const handleMergeReads = async (c: Context, profileName: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    let body: Record<string, unknown>
    try {
      body = await readBoundedJson(c, MAX_SYNC_DOC_BYTES)
    } catch (err) {
      return handleSyncError(c, err)
    }
    try {
      const reads = await store.mergeProfileReads(profileName, body.reads)
      return c.json({ object: "gots.reads", reads })
    } catch (err) {
      if (err instanceof InvalidReadsError) {
        return errorJson(c, err.message, 400)
      }
      throw err
    }
  }
  app.get(`${PLUGIN_PREFIX}/reads`, (c) => handleGetReads(c, "default"))
  app.post(`${PLUGIN_PREFIX}/reads`, (c) => handleMergeReads(c, "default"))
  app.get(`${PLUGIN_PREFIX}/p/:profile/reads`, (c) => handleGetReads(c, c.req.param("profile")))
  app.post(`${PLUGIN_PREFIX}/p/:profile/reads`, (c) => handleMergeReads(c, c.req.param("profile")))

  return app
}
