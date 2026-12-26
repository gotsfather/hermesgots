import { randomBytes } from "node:crypto"
import { Hono, type Context } from "hono"
import { profileBaseUrl } from "../link/link.ts"
import { InvalidIdError, validateSessionId } from "../model/ids.ts"
import {
  InvalidChatsError,
  InvalidReadsError,
  filterReadsSince,
  isPlainObject,
} from "../model/merge.ts"
import {
  DEFAULT_KEEPALIVE_MS,
  InvalidRunInputError,
  UnsupportedAttachmentError,
  isTerminalEventName,
  parseRunInput,
} from "../model/runs.ts"
import { CLI_VERSION, MAX_SYNC_DOC_BYTES, PLUGIN_PREFIX } from "../model/types.ts"
import { ProjectError, type ProjectStore } from "../projects/store.ts"
import type { AccessLog } from "./access-log.ts"
import { RoutineError, ScheduleError, type RoutineScheduler } from "../routines/scheduler.ts"
import { RunError, type RunSupervisor } from "../runs/supervisor.ts"
import { claudeConfigDir, listSkills, SkillError, viewSkill } from "../skills/catalog.ts"
import { checkSyncDocName, HostStore, SyncError } from "../store/host-store.ts"
import {
  applyCorsHeaders,
  bearerTokenOf,
  constantTimeEqual,
  errorJson,
  isAllowedHost,
  isAllowedOrigin,
} from "./security.ts"

// `sessions` is the plugin's name for a session's workspace and mode routes, which the app's Code
// needs beside `projects` before it draws the composer that starts a session.
const DEFAULT_FEATURES = [
  "sync_host",
  "profiles_list",
  "chats",
  "read_sync",
  "draft_text",
  "projects",
  "sessions",
  "closes",
  "cron_runs",
  "routine_edit",
]
const SECONDARY_FEATURES = [
  "chats",
  "read_sync",
  "draft_text",
  "projects",
  "sessions",
  "closes",
  "cron_runs",
  "routine_edit",
]
// Claude Code's skills, read-only: the list and one skill's sheet (the plugin's `skills` and
// `skills_view`). Advertised only where the profile runs Claude Code, which is whose skills they are.
const CLAUDE_SKILL_FEATURES = ["skills", "skills_view"]

export interface CreateAppOptions {
  store: HostStore
  supervisor?: RunSupervisor
  projectStore?: ProjectStore
  scheduler?: RoutineScheduler
  keepaliveMs?: number
  /** Where each request's method, path, status and time are written for `gots logs`. */
  accessLog?: AccessLog
  /** Claude Code's config folder, whose skills a Claude profile lists; `~/.claude` by default. */
  claudeConfigDir?: string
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

  // Outermost, so refused and failed requests are logged too. The path alone: query strings,
  // headers and bodies can carry keys, so they never reach the log.
  if (options.accessLog) {
    const accessLog = options.accessLog
    app.use("*", async (c, next) => {
      const started = performance.now()
      await next()
      accessLog.record({
        at: new Date().toISOString(),
        method: c.req.method,
        path: c.req.path,
        status: c.res.status,
        ms: Math.round(performance.now() - started),
      })
    })
  }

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
  app.onError((err, c) => {
    console.error("[gots] unhandled error:", err)
    return errorJson(c, "Internal server error", 500, { code: "internal_error" })
  })

  const requireProfileKey = async (
    c: Context,
    profileName: string,
  ): Promise<{ ok: true; profileName: string } | { ok: false; response: Response }> => {
    const config = await store.readConfig()
    const profile = config?.profiles.find((p) => p.name === profileName)
    const token = bearerTokenOf(c.req.header("authorization"))
    const keysFile = await store.readKeys()
    const expected = profile ? keysFile.keys[profileName] : undefined
    if (!profile || !token || !expected || !constantTimeEqual(token, expected)) {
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
      features: [
        ...(isDefault ? DEFAULT_FEATURES : SECONDARY_FEATURES),
        ...(profile.agent === "claude" ? CLAUDE_SKILL_FEATURES : []),
      ],
    })
  }
  app.get(`${PLUGIN_PREFIX}/info`, (c) => handleInfo(c, "default"))
  app.get(`${PLUGIN_PREFIX}/p/:profile/info`, (c) => handleInfo(c, c.req.param("profile")))

  // Skills: Claude Code's, in the plugin's envelope (`object` names the kind, `data` holds it).
  const skillsDir = options.claudeConfigDir ?? claudeConfigDir()
  const requireClaudeProfile = async (c: Context, profileName: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const profile = await store.getProfile(profileName)
    if (!profile) return errorJson(c, "Profile not found", 404, { code: "not_found" })
    if (profile.agent !== "claude") {
      return errorJson(c, "This bot's agent has no skills to list.", 501, {
        code: "unsupported",
      })
    }
    return undefined
  }
  const handleListSkills = async (c: Context, profileName: string) => {
    const denied = await requireClaudeProfile(c, profileName)
    if (denied) return denied
    return c.json({ object: "list", data: await listSkills(skillsDir) })
  }
  const handleViewSkill = async (c: Context, profileName: string, name: string) => {
    const denied = await requireClaudeProfile(c, profileName)
    if (denied) return denied
    try {
      return c.json({ object: "skill", data: await viewSkill(skillsDir, name) })
    } catch (err) {
      if (err instanceof SkillError) {
        return errorJson(c, err.message, err.status, { code: err.code })
      }
      throw err
    }
  }
  app.get(`${PLUGIN_PREFIX}/skills`, (c) => handleListSkills(c, "default"))
  app.get(`${PLUGIN_PREFIX}/p/:profile/skills`, (c) => handleListSkills(c, c.req.param("profile")))
  app.get(`${PLUGIN_PREFIX}/skills/:name`, (c) =>
    handleViewSkill(c, "default", c.req.param("name")),
  )
  app.get(`${PLUGIN_PREFIX}/p/:profile/skills/:name`, (c) =>
    handleViewSkill(c, c.req.param("profile"), c.req.param("name")),
  )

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
      runtime: p.agent,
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

  const supervisor = options.supervisor
  const projectStore = options.projectStore
  const scheduler = options.scheduler
  const keepaliveMs = options.keepaliveMs ?? DEFAULT_KEEPALIVE_MS

  const handleRunError = (c: Context, err: unknown): Response => {
    if (err instanceof RunError) {
      return errorJson(c, err.message, err.status, { code: err.code })
    }
    if (err instanceof ProjectError) {
      return errorJson(c, err.message, err.status, { code: err.code })
    }
    if (err instanceof RoutineError || err instanceof ScheduleError) {
      return errorJson(c, err.message, err.status, { code: err.code })
    }
    if (err instanceof UnsupportedAttachmentError) {
      return errorJson(c, err.message, 400, { code: "unsupported_attachments" })
    }
    if (err instanceof InvalidRunInputError || err instanceof InvalidIdError) {
      return errorJson(c, err.message, 400, { code: "invalid_request" })
    }
    if (err instanceof SyncError) {
      return errorJson(c, err.message, err.status, { code: err.code })
    }
    throw err
  }

  const requireSupervisor = (c: Context): RunSupervisor | Response => {
    if (!supervisor) {
      return errorJson(c, "Runs are not enabled on this server.", 503, {
        code: "runs_unavailable",
      })
    }
    return supervisor
  }

  const requireProjectStore = (c: Context): ProjectStore | Response => {
    if (!projectStore) {
      return errorJson(c, "Projects are not enabled on this server.", 503, {
        code: "projects_unavailable",
      })
    }
    return projectStore
  }

  const requireScheduler = (c: Context): RoutineScheduler | Response => {
    if (!scheduler) {
      return errorJson(c, "Routines are not enabled on this server.", 503, {
        code: "routines_unavailable",
      })
    }
    return scheduler
  }

  // Capabilities
  const handleCapabilities = async (c: Context, profileName: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    return c.json({
      object: "hermes.capabilities",
      features: {
        run_submission: Boolean(supervisor),
        run_events_sse: Boolean(supervisor),
        run_stop: Boolean(supervisor),
        run_steer: Boolean(supervisor),
        model_options: false,
        chat_completions: false,
        chat_completions_streaming: false,
      },
    })
  }
  app.get("/v1/capabilities", (c) => handleCapabilities(c, "default"))
  app.get("/p/:profile/v1/capabilities", (c) => handleCapabilities(c, c.req.param("profile")))

  // Runs
  const handleStartRun = async (c: Context, profileName: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const sup = requireSupervisor(c)
    if (sup instanceof Response) return sup
    try {
      const body = await readBoundedJson(c, MAX_SYNC_DOC_BYTES)
      const prompt = parseRunInput(body)
      const sessionId =
        body.session_id !== undefined && body.session_id !== null && body.session_id !== ""
          ? validateSessionId(body.session_id)
          : `gots-${randomBytes(8).toString("hex")}`
      const idempotencyKey = c.req.header("idempotency-key")?.trim() || undefined
      const model =
        typeof body.model === "string" && body.model.trim() ? body.model.trim() : undefined
      const result = await sup.startRun({
        profile: profileName,
        sessionId,
        prompt,
        idempotencyKey,
        model,
      })
      return c.json(result)
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  app.post("/v1/runs", (c) => handleStartRun(c, "default"))
  app.post("/p/:profile/v1/runs", (c) => handleStartRun(c, c.req.param("profile")))

  const handleGetRun = async (c: Context, profileName: string, runId: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const sup = requireSupervisor(c)
    if (sup instanceof Response) return sup
    try {
      validateSessionId(runId)
      return c.json(await sup.getRunState(profileName, runId))
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  app.get("/v1/runs/:id", (c) => handleGetRun(c, "default", c.req.param("id")))
  app.get("/p/:profile/v1/runs/:id", (c) =>
    handleGetRun(c, c.req.param("profile"), c.req.param("id")),
  )

  const handleRunEvents = async (c: Context, profileName: string, runId: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const sup = requireSupervisor(c)
    if (sup instanceof Response) return sup
    const lastSeqRaw = c.req.query("last_seq")
    let lastSeq = -1
    if (lastSeqRaw !== undefined && lastSeqRaw !== "") {
      if (!/^-?\d+$/.test(lastSeqRaw)) {
        return errorJson(c, "last_seq must be an integer", 400, { code: "invalid_request" })
      }
      lastSeq = Number(lastSeqRaw)
    }
    let opened: Awaited<ReturnType<RunSupervisor["openEventStream"]>>
    try {
      validateSessionId(runId)
      opened = await sup.openEventStream(profileName, runId, lastSeq)
    } catch (err) {
      return handleRunError(c, err)
    }

    const encoder = new TextEncoder()
    const pendingReplay = [...opened.replay]
    let closed = false
    let keepaliveTimer: ReturnType<typeof setInterval> | undefined
    let streamController: ReadableStreamDefaultController<Uint8Array> | undefined

    const cleanup = () => {
      if (closed) return
      closed = true
      if (keepaliveTimer) {
        clearInterval(keepaliveTimer)
        keepaliveTimer = undefined
      }
      opened.close()
      try {
        streamController?.close()
      } catch {
        // Already closed or cancelled.
      }
    }

    const formatEvent = (ev: (typeof pendingReplay)[number]) =>
      `id: ${ev.seq}\nevent: ${ev.event}\ndata: ${JSON.stringify(ev)}\n\n`

    const streamBody = new ReadableStream<Uint8Array>(
      {
        start(controller) {
          streamController = controller
          c.req.raw.signal.addEventListener("abort", cleanup, { once: true })
          if (!opened.alreadyDone) {
            keepaliveTimer = setInterval(() => {
              if (closed || (controller.desiredSize ?? 0) <= 0) return
              try {
                controller.enqueue(encoder.encode(": keepalive\n\n"))
              } catch {
                cleanup()
              }
            }, keepaliveMs)
            keepaliveTimer.unref?.()
          }
        },
        async pull(controller) {
          if (closed) return
          if (pendingReplay.length > 0) {
            const ev = pendingReplay.shift()!
            try {
              controller.enqueue(encoder.encode(formatEvent(ev)))
            } catch {
              cleanup()
              return
            }
            if (pendingReplay.length === 0 && opened.alreadyDone) {
              cleanup()
            }
            return
          }
          if (opened.alreadyDone) {
            cleanup()
            return
          }
          const ev = await opened.next()
          if (closed) return
          if (!ev) {
            cleanup()
            return
          }
          try {
            controller.enqueue(encoder.encode(formatEvent(ev)))
          } catch {
            cleanup()
            return
          }
          if (isTerminalEventName(ev.event)) {
            cleanup()
          }
        },
        cancel() {
          cleanup()
        },
      },
      new CountQueuingStrategy({ highWaterMark: 1 }),
    )

    const headers = new Headers({
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
      Connection: "keep-alive",
    })
    return new Response(streamBody, { status: 200, headers })
  }
  app.get("/v1/runs/:id/events", (c) => handleRunEvents(c, "default", c.req.param("id")))
  app.get("/p/:profile/v1/runs/:id/events", (c) =>
    handleRunEvents(c, c.req.param("profile"), c.req.param("id")),
  )

  const handleStopRun = async (c: Context, profileName: string, runId: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const sup = requireSupervisor(c)
    if (sup instanceof Response) return sup
    try {
      validateSessionId(runId)
      return c.json(await sup.stopRun(profileName, runId))
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  app.post("/v1/runs/:id/stop", (c) => handleStopRun(c, "default", c.req.param("id")))
  app.post("/p/:profile/v1/runs/:id/stop", (c) =>
    handleStopRun(c, c.req.param("profile"), c.req.param("id")),
  )

  const handleApproval = async (c: Context, profileName: string, runId: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const sup = requireSupervisor(c)
    if (sup instanceof Response) return sup
    try {
      validateSessionId(runId)
      const body = await readBoundedJson(c, MAX_SYNC_DOC_BYTES)
      await sup.answerApproval(profileName, runId, body)
      return c.json({ ok: true })
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  app.post("/v1/runs/:id/approval", (c) => handleApproval(c, "default", c.req.param("id")))
  app.post("/p/:profile/v1/runs/:id/approval", (c) =>
    handleApproval(c, c.req.param("profile"), c.req.param("id")),
  )

  const handleClarify = async (c: Context, profileName: string, runId: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const sup = requireSupervisor(c)
    if (sup instanceof Response) return sup
    try {
      validateSessionId(runId)
      const body = await readBoundedJson(c, MAX_SYNC_DOC_BYTES)
      await sup.answerClarify(profileName, runId, body)
      return c.json({ ok: true })
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  app.post("/v1/runs/:id/clarify", (c) => handleClarify(c, "default", c.req.param("id")))
  app.post("/p/:profile/v1/runs/:id/clarify", (c) =>
    handleClarify(c, c.req.param("profile"), c.req.param("id")),
  )

  // Sessions and transcripts
  const handleGetSession = async (c: Context, profileName: string, sessionId: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const sup = requireSupervisor(c)
    if (sup instanceof Response) return sup
    try {
      validateSessionId(sessionId)
      const meta = await sup.getSession(profileName, sessionId)
      return c.json({
        object: "hermes.session",
        session: {
          id: meta.sessionId,
          source: "api_server",
          title: meta.title ?? "",
        },
      })
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  app.get("/api/sessions/:id", (c) => handleGetSession(c, "default", c.req.param("id")))
  app.get("/p/:profile/api/sessions/:id", (c) =>
    handleGetSession(c, c.req.param("profile"), c.req.param("id")),
  )

  const handleGetSessionMessages = async (c: Context, profileName: string, sessionId: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const sup = requireSupervisor(c)
    if (sup instanceof Response) return sup
    const order = c.req.query("order")
    const limitRaw = c.req.query("limit")
    const offsetRaw = c.req.query("offset")
    const limit = limitRaw !== undefined ? Number(limitRaw) : 100
    const offset = offsetRaw !== undefined ? Number(offsetRaw) : 0
    if (!Number.isFinite(limit) || !Number.isFinite(offset)) {
      return errorJson(c, "limit and offset must be numbers", 400, { code: "invalid_request" })
    }
    try {
      validateSessionId(sessionId)
      const data = await sup.getSessionMessages(profileName, sessionId, order, limit, offset)
      return c.json({ object: "list", session_id: sessionId, data })
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  app.get("/api/sessions/:id/messages", (c) =>
    handleGetSessionMessages(c, "default", c.req.param("id")),
  )
  app.get("/p/:profile/api/sessions/:id/messages", (c) =>
    handleGetSessionMessages(c, c.req.param("profile"), c.req.param("id")),
  )

  // Live runs (plugin route)
  const handleLiveRuns = async (c: Context, profileName: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const sup = requireSupervisor(c)
    if (sup instanceof Response) return sup
    return c.json(sup.getLiveRuns(profileName))
  }
  app.get(`${PLUGIN_PREFIX}/runs/live`, (c) => handleLiveRuns(c, "default"))
  app.get(`${PLUGIN_PREFIX}/p/:profile/runs/live`, (c) => handleLiveRuns(c, c.req.param("profile")))

  // Attachments refusal (plugin upload route)
  const handleRefuseAttachment = async (c: Context, profileName: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    return errorJson(c, "Attachments are not supported by this host yet.", 400, {
      code: "unsupported_attachments",
    })
  }
  app.post(`${PLUGIN_PREFIX}/sessions/:id/attachments`, (c) => handleRefuseAttachment(c, "default"))
  app.post(`${PLUGIN_PREFIX}/p/:profile/sessions/:id/attachments`, (c) =>
    handleRefuseAttachment(c, c.req.param("profile")),
  )

  // Run steer
  const handleSteerRun = async (c: Context, profileName: string, runId: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const sup = requireSupervisor(c)
    if (sup instanceof Response) return sup
    try {
      validateSessionId(runId)
      const body = await readBoundedJson(c, MAX_SYNC_DOC_BYTES)
      const text =
        typeof body.input === "string" ? body.input : typeof body.text === "string" ? body.text : ""
      return c.json(await sup.steerRun(profileName, runId, text))
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  app.post("/v1/runs/:id/steer", (c) => handleSteerRun(c, "default", c.req.param("id")))
  app.post("/p/:profile/v1/runs/:id/steer", (c) =>
    handleSteerRun(c, c.req.param("profile"), c.req.param("id")),
  )

  // Model options
  const handleModelOptions = async (c: Context, profileName: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const sup = requireSupervisor(c)
    if (sup instanceof Response) return sup
    try {
      return c.json(await sup.listModels(profileName))
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  app.get("/api/model/options", (c) => handleModelOptions(c, "default"))
  app.get("/p/:profile/api/model/options", (c) => handleModelOptions(c, c.req.param("profile")))

  // Queue routes
  const handleGetQueue = async (c: Context, profileName: string, sessionId: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const sup = requireSupervisor(c)
    if (sup instanceof Response) return sup
    try {
      validateSessionId(sessionId)
      return c.json(await sup.getQueue(profileName, sessionId))
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  const handleAddQueue = async (c: Context, profileName: string, sessionId: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const sup = requireSupervisor(c)
    if (sup instanceof Response) return sup
    try {
      validateSessionId(sessionId)
      const body = await readBoundedJson(c, MAX_SYNC_DOC_BYTES)
      const attachments = body.attachments ?? []
      if (!Array.isArray(attachments)) {
        return errorJson(c, "attachments must be a list", 400, { code: "invalid_request" })
      }
      if (attachments.length > 0) {
        return errorJson(c, "Attachments are not supported by this host yet.", 400, {
          code: "unsupported_attachments",
        })
      }
      if (!isPlainObject(body.body)) {
        return errorJson(c, "body must be the run request", 400, { code: "invalid_request" })
      }
      const text = typeof body.text === "string" ? body.text : ""
      // Validate run body immediately so attachment markers are refused at queue time.
      parseRunInput(body.body)
      const item = await sup.enqueueMessage(profileName, sessionId, text, [], body.body)
      return c.json({ object: "gots.queued", item })
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  const handleRemoveQueue = async (
    c: Context,
    profileName: string,
    sessionId: string,
    itemId: string,
  ) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const sup = requireSupervisor(c)
    if (sup instanceof Response) return sup
    try {
      validateSessionId(sessionId)
      const removed = await sup.removeQueued(profileName, sessionId, itemId)
      return c.json({ object: "gots.queue.removed", removed })
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  const handleSendQueue = async (
    c: Context,
    profileName: string,
    sessionId: string,
    itemId: string,
  ) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const sup = requireSupervisor(c)
    if (sup instanceof Response) return sup
    try {
      validateSessionId(sessionId)
      const promoted = await sup.promoteQueued(profileName, sessionId, itemId)
      if (!promoted) {
        return errorJson(c, "That message isn't waiting any more.", 404, { code: "not_found" })
      }
      return c.json(await sup.getQueue(profileName, sessionId))
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  const handleSteerQueue = async (
    c: Context,
    profileName: string,
    sessionId: string,
    itemId: string,
  ) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const sup = requireSupervisor(c)
    if (sup instanceof Response) return sup
    try {
      validateSessionId(sessionId)
      return c.json(await sup.steerQueued(profileName, sessionId, itemId))
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  app.get(`${PLUGIN_PREFIX}/sessions/:id/queue`, (c) =>
    handleGetQueue(c, "default", c.req.param("id")),
  )
  app.post(`${PLUGIN_PREFIX}/sessions/:id/queue`, (c) =>
    handleAddQueue(c, "default", c.req.param("id")),
  )
  app.post(`${PLUGIN_PREFIX}/sessions/:id/queue/:itemId/remove`, (c) =>
    handleRemoveQueue(c, "default", c.req.param("id"), c.req.param("itemId")),
  )
  app.post(`${PLUGIN_PREFIX}/sessions/:id/queue/:itemId/send`, (c) =>
    handleSendQueue(c, "default", c.req.param("id"), c.req.param("itemId")),
  )
  app.post(`${PLUGIN_PREFIX}/sessions/:id/queue/:itemId/steer`, (c) =>
    handleSteerQueue(c, "default", c.req.param("id"), c.req.param("itemId")),
  )
  app.get(`${PLUGIN_PREFIX}/p/:profile/sessions/:id/queue`, (c) =>
    handleGetQueue(c, c.req.param("profile"), c.req.param("id")),
  )
  app.post(`${PLUGIN_PREFIX}/p/:profile/sessions/:id/queue`, (c) =>
    handleAddQueue(c, c.req.param("profile"), c.req.param("id")),
  )
  app.post(`${PLUGIN_PREFIX}/p/:profile/sessions/:id/queue/:itemId/remove`, (c) =>
    handleRemoveQueue(c, c.req.param("profile"), c.req.param("id"), c.req.param("itemId")),
  )
  app.post(`${PLUGIN_PREFIX}/p/:profile/sessions/:id/queue/:itemId/send`, (c) =>
    handleSendQueue(c, c.req.param("profile"), c.req.param("id"), c.req.param("itemId")),
  )
  app.post(`${PLUGIN_PREFIX}/p/:profile/sessions/:id/queue/:itemId/steer`, (c) =>
    handleSteerQueue(c, c.req.param("profile"), c.req.param("id"), c.req.param("itemId")),
  )

  // Session todos
  const handleGetTodos = async (c: Context, profileName: string, sessionId: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const sup = requireSupervisor(c)
    if (sup instanceof Response) return sup
    try {
      validateSessionId(sessionId)
      return c.json(await sup.getSessionTodos(profileName, sessionId))
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  app.get(`${PLUGIN_PREFIX}/sessions/:id/todos`, (c) =>
    handleGetTodos(c, "default", c.req.param("id")),
  )
  app.get(`${PLUGIN_PREFIX}/p/:profile/sessions/:id/todos`, (c) =>
    handleGetTodos(c, c.req.param("profile"), c.req.param("id")),
  )

  // Projects and workspaces
  const handleListProjects = async (c: Context, profileName: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const ps = requireProjectStore(c)
    if (ps instanceof Response) return ps
    try {
      return c.json(await ps.listProjects(profileName))
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  const handleCreateProject = async (c: Context, profileName: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const ps = requireProjectStore(c)
    if (ps instanceof Response) return ps
    try {
      const body = await readBoundedJson(c, MAX_SYNC_DOC_BYTES)
      const project = await ps.createProject({
        name: body.name,
        description: body.description,
        paths: body.paths ?? body.repos,
      })
      return c.json({ object: "gots.project", ...project }, 201)
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  const handleUpdateProject = async (c: Context, profileName: string, projectId: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const ps = requireProjectStore(c)
    if (ps instanceof Response) return ps
    try {
      const body = await readBoundedJson(c, MAX_SYNC_DOC_BYTES)
      const project = await ps.updateProject(profileName, projectId, body)
      return c.json({ object: "gots.project", project })
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  const handleEnsureWorkspace = async (c: Context, profileName: string, sessionId: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const ps = requireProjectStore(c)
    if (ps instanceof Response) return ps
    try {
      validateSessionId(sessionId)
      const body = await readBoundedJson(c, MAX_SYNC_DOC_BYTES)
      return c.json(
        await ps.ensureWorkspace(profileName, sessionId, {
          projectId: body.project_id,
          task: body.task,
          mode: body.mode,
          repos: body.repos,
        }),
      )
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  const handleGetWorkspace = async (c: Context, profileName: string, sessionId: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const ps = requireProjectStore(c)
    if (ps instanceof Response) return ps
    try {
      validateSessionId(sessionId)
      return c.json(await ps.getWorkspace(profileName, sessionId))
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  app.get(`${PLUGIN_PREFIX}/projects`, (c) => handleListProjects(c, "default"))
  app.get(`${PLUGIN_PREFIX}/p/:profile/projects`, (c) =>
    handleListProjects(c, c.req.param("profile")),
  )
  app.post(`${PLUGIN_PREFIX}/projects`, (c) => handleCreateProject(c, "default"))
  app.post(`${PLUGIN_PREFIX}/p/:profile/projects`, (c) =>
    handleCreateProject(c, c.req.param("profile")),
  )
  app.post(`${PLUGIN_PREFIX}/projects/:id`, (c) =>
    handleUpdateProject(c, "default", c.req.param("id")),
  )
  app.post(`${PLUGIN_PREFIX}/p/:profile/projects/:id`, (c) =>
    handleUpdateProject(c, c.req.param("profile"), c.req.param("id")),
  )
  app.post(`${PLUGIN_PREFIX}/sessions/:id/workspace`, (c) =>
    handleEnsureWorkspace(c, "default", c.req.param("id")),
  )
  app.post(`${PLUGIN_PREFIX}/p/:profile/sessions/:id/workspace`, (c) =>
    handleEnsureWorkspace(c, c.req.param("profile"), c.req.param("id")),
  )
  app.get(`${PLUGIN_PREFIX}/sessions/:id/workspace`, (c) =>
    handleGetWorkspace(c, "default", c.req.param("id")),
  )
  app.get(`${PLUGIN_PREFIX}/p/:profile/sessions/:id/workspace`, (c) =>
    handleGetWorkspace(c, c.req.param("profile"), c.req.param("id")),
  )

  // Worktree mode and safe session closing
  const handleSetMode = async (c: Context, profileName: string, sessionId: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const ps = requireProjectStore(c)
    if (ps instanceof Response) return ps
    try {
      validateSessionId(sessionId)
      const body = await readBoundedJson(c, MAX_SYNC_DOC_BYTES)
      const updated = await ps.setMode(profileName, sessionId, body.mode)
      if (!updated) {
        return errorJson(c, "No workspace exists for this session.", 404, { code: "not_found" })
      }
      return c.json(updated)
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  const handleStartClose = async (c: Context, profileName: string, sessionId: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const ps = requireProjectStore(c)
    if (ps instanceof Response) return ps
    try {
      validateSessionId(sessionId)
      return c.json(await ps.startClose(profileName, sessionId), 202)
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  const handleReadClose = async (c: Context, profileName: string, sessionId: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const ps = requireProjectStore(c)
    if (ps instanceof Response) return ps
    try {
      validateSessionId(sessionId)
      return c.json(await ps.readClose(profileName, sessionId))
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  const handleReadCloses = async (c: Context, profileName: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const ps = requireProjectStore(c)
    if (ps instanceof Response) return ps
    try {
      return c.json(await ps.readCloses(profileName))
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  app.post(`${PLUGIN_PREFIX}/sessions/:id/mode`, (c) =>
    handleSetMode(c, "default", c.req.param("id")),
  )
  app.post(`${PLUGIN_PREFIX}/p/:profile/sessions/:id/mode`, (c) =>
    handleSetMode(c, c.req.param("profile"), c.req.param("id")),
  )
  app.post(`${PLUGIN_PREFIX}/sessions/:id/closes`, (c) =>
    handleStartClose(c, "default", c.req.param("id")),
  )
  app.post(`${PLUGIN_PREFIX}/p/:profile/sessions/:id/closes`, (c) =>
    handleStartClose(c, c.req.param("profile"), c.req.param("id")),
  )
  app.get(`${PLUGIN_PREFIX}/sessions/:id/closes`, (c) =>
    handleReadClose(c, "default", c.req.param("id")),
  )
  app.get(`${PLUGIN_PREFIX}/p/:profile/sessions/:id/closes`, (c) =>
    handleReadClose(c, c.req.param("profile"), c.req.param("id")),
  )
  app.get(`${PLUGIN_PREFIX}/closes`, (c) => handleReadCloses(c, "default"))
  app.get(`${PLUGIN_PREFIX}/p/:profile/closes`, (c) => handleReadCloses(c, c.req.param("profile")))

  // Routines
  const handleListJobs = async (c: Context, profileName: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const sched = requireScheduler(c)
    if (sched instanceof Response) return sched
    try {
      const includeDisabled = c.req.query("include_disabled") === "true"
      return c.json({
        object: "hermes.jobs",
        jobs: await sched.listJobs(profileName, includeDisabled),
      })
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  const handleCreateJob = async (c: Context, profileName: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const sched = requireScheduler(c)
    if (sched instanceof Response) return sched
    try {
      const body = await readBoundedJson(c, MAX_SYNC_DOC_BYTES)
      return c.json({ object: "hermes.job", job: await sched.createJob(profileName, body) })
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  const handleDeleteJob = async (c: Context, profileName: string, jobId: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const sched = requireScheduler(c)
    if (sched instanceof Response) return sched
    try {
      const deleted = await sched.deleteJob(profileName, jobId)
      if (!deleted) return errorJson(c, "Routine not found.", 404, { code: "not_found" })
      return c.json({ ok: true, deleted: true })
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  const handleJobAction = async (
    c: Context,
    profileName: string,
    jobId: string,
    action: "pause" | "resume" | "run",
  ) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const sched = requireScheduler(c)
    if (sched instanceof Response) return sched
    try {
      const job =
        action === "pause"
          ? await sched.pauseJob(profileName, jobId)
          : action === "resume"
            ? await sched.resumeJob(profileName, jobId)
            : await sched.runJobNow(profileName, jobId)
      if (!job) return errorJson(c, "Routine not found.", 404, { code: "not_found" })
      return c.json({ object: "hermes.job", job })
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  const handleUpdateJob = async (c: Context, profileName: string, jobId: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const sched = requireScheduler(c)
    if (sched instanceof Response) return sched
    try {
      const body = await readBoundedJson(c, MAX_SYNC_DOC_BYTES)
      const job = await sched.updateJob(profileName, jobId, body)
      if (!job) return errorJson(c, "Routine not found.", 404, { code: "not_found" })
      return c.json({ object: "hermes.job", job })
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  const handleListCronRuns = async (c: Context, profileName: string) => {
    const auth = await requireProfileKey(c, profileName)
    if (!auth.ok) return auth.response
    const sched = requireScheduler(c)
    if (sched instanceof Response) return sched
    const perJobRaw = c.req.query("per_job")
    const perJob = perJobRaw !== undefined ? Number(perJobRaw) : 20
    if (!Number.isFinite(perJob) || perJob < 1) {
      return errorJson(c, "per_job must be a positive number.", 400, { code: "invalid_request" })
    }
    const jobId = c.req.query("job_id")?.trim() || undefined
    try {
      return c.json(await sched.listRuns(profileName, perJob, jobId))
    } catch (err) {
      return handleRunError(c, err)
    }
  }
  app.get("/api/jobs", (c) => handleListJobs(c, "default"))
  app.get("/p/:profile/api/jobs", (c) => handleListJobs(c, c.req.param("profile")))
  app.post("/api/jobs", (c) => handleCreateJob(c, "default"))
  app.post("/p/:profile/api/jobs", (c) => handleCreateJob(c, c.req.param("profile")))
  app.delete("/api/jobs/:id", (c) => handleDeleteJob(c, "default", c.req.param("id")))
  app.delete("/p/:profile/api/jobs/:id", (c) =>
    handleDeleteJob(c, c.req.param("profile"), c.req.param("id")),
  )
  app.post("/api/jobs/:id/pause", (c) => handleJobAction(c, "default", c.req.param("id"), "pause"))
  app.post("/p/:profile/api/jobs/:id/pause", (c) =>
    handleJobAction(c, c.req.param("profile"), c.req.param("id"), "pause"),
  )
  app.post("/api/jobs/:id/resume", (c) =>
    handleJobAction(c, "default", c.req.param("id"), "resume"),
  )
  app.post("/p/:profile/api/jobs/:id/resume", (c) =>
    handleJobAction(c, c.req.param("profile"), c.req.param("id"), "resume"),
  )
  app.post("/api/jobs/:id/run", (c) => handleJobAction(c, "default", c.req.param("id"), "run"))
  app.post("/p/:profile/api/jobs/:id/run", (c) =>
    handleJobAction(c, c.req.param("profile"), c.req.param("id"), "run"),
  )
  app.post(`${PLUGIN_PREFIX}/cron/jobs/:id`, (c) =>
    handleUpdateJob(c, "default", c.req.param("id")),
  )
  app.post(`${PLUGIN_PREFIX}/p/:profile/cron/jobs/:id`, (c) =>
    handleUpdateJob(c, c.req.param("profile"), c.req.param("id")),
  )
  app.get(`${PLUGIN_PREFIX}/cron/runs`, (c) => handleListCronRuns(c, "default"))
  app.get(`${PLUGIN_PREFIX}/p/:profile/cron/runs`, (c) =>
    handleListCronRuns(c, c.req.param("profile")),
  )

  return app
}
