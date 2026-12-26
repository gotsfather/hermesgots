import { serve } from "@hono/node-server"
import type { Agent } from "../agents/types.ts"
import { SYSTEM_CLOCK, type Clock } from "../model/runs.ts"
import { ProjectStore } from "../projects/store.ts"
import { RoutineScheduler, type RoutineSchedulerOptions } from "../routines/scheduler.ts"
import { RunStore } from "../runs/store.ts"
import { RunSupervisor } from "../runs/supervisor.ts"
import { acquireServiceLock } from "../store/fs.ts"
import { HostStore } from "../store/host-store.ts"
import { accessLogPath, lockPath } from "../store/paths.ts"
import { AccessLog } from "./access-log.ts"
import { createApp } from "./app.ts"

export interface RunningServer {
  port: number
  hostname: "127.0.0.1"
  pruneOldEvents(): Promise<number>
  tickRoutines(): Promise<void>
  waitForRoutines(): Promise<void>
  close(): Promise<void>
}

export async function startServer(options: {
  store: HostStore
  port?: number
  agents?: Partial<Record<"claude" | "codex", Agent>>
  keepaliveMs?: number
  clock?: Clock
  maxRunningAgents?: number
  maxOpenStreams?: number
  maxClientQueue?: number
  routineTimezone?: string
  routineTickMs?: number
  routineApprovalTimeoutMs?: number
  afterRoutineClaim?: RoutineSchedulerOptions["afterClaimHook"]
  /** Set false to keep no request log. */
  accessLog?: boolean
  /** Claude Code's config folder, whose skills a Claude profile lists; `~/.claude` by default. */
  claudeConfigDir?: string
}): Promise<RunningServer> {
  const releaseLock = await acquireServiceLock(lockPath(options.store.home))
  const clock = options.clock ?? SYSTEM_CLOCK
  const runStore = new RunStore(options.store.home, clock)
  const projectStore = new ProjectStore(options.store.home, clock)
  const supervisor = new RunSupervisor({
    hostStore: options.store,
    runStore,
    projectStore,
    agents: options.agents ?? {},
    clock,
    maxRunningAgents: options.maxRunningAgents,
    maxOpenStreams: options.maxOpenStreams,
    maxClientQueue: options.maxClientQueue,
  })
  const scheduler = new RoutineScheduler({
    home: options.store.home,
    hostStore: options.store,
    supervisor,
    clock,
    timeZone: options.routineTimezone,
    tickMs: options.routineTickMs,
    approvalTimeoutMs: options.routineApprovalTimeoutMs,
    afterClaimHook: options.afterRoutineClaim,
  })
  projectStore.setBusyCheck((profile, sessionId) => supervisor.isSessionActive(profile, sessionId))

  try {
    await supervisor.recoverOnStartup()
    await scheduler.recoverOnStartup()
    const cfg = await options.store.readConfig()
    const profiles = cfg && cfg.profiles.length > 0 ? cfg.profiles.map((p) => p.name) : ["default"]
    await projectStore.resumeCloses(profiles)
  } catch (err) {
    await releaseLock()
    throw err
  }

  scheduler.start()

  const accessLog =
    options.accessLog === false ? undefined : new AccessLog(accessLogPath(options.store.home))
  const app = createApp({
    store: options.store,
    supervisor,
    projectStore,
    scheduler,
    keepaliveMs: options.keepaliveMs,
    accessLog,
    claudeConfigDir: options.claudeConfigDir,
  })
  const port = options.port ?? 8765

  let httpServer: ReturnType<typeof serve>
  try {
    httpServer = await new Promise<ReturnType<typeof serve>>((resolve, reject) => {
      const server = serve(
        {
          fetch: app.fetch,
          hostname: "127.0.0.1",
          port,
        },
        () => resolve(server),
      )
      server.once("error", reject)
    })
  } catch (err) {
    scheduler.stop()
    await supervisor.shutdown()
    await scheduler.waitForRoutines()
    await projectStore.waitForCloses()
    await releaseLock()
    throw err
  }

  const address = httpServer.address()
  const actualPort = typeof address === "object" && address ? address.port : port
  let closed = false

  return {
    port: actualPort,
    hostname: "127.0.0.1",
    pruneOldEvents: () => supervisor.pruneOldEvents(),
    tickRoutines: () => scheduler.tick(),
    waitForRoutines: () => scheduler.waitForRoutines(),
    async close() {
      if (closed) return
      closed = true
      scheduler.stop()
      await supervisor.shutdown()
      await scheduler.waitForRoutines()
      await projectStore.waitForCloses()
      await new Promise<void>((resolve) => {
        httpServer.close(() => resolve())
      })
      await accessLog?.flush()
      await releaseLock()
    },
  }
}
