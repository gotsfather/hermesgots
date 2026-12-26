import { existsSync } from "node:fs"
import { readdir, readFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { detectInstalledAgents } from "../link/agents.ts"
import { isTerminalRunStatus, type RunMeta } from "../model/runs.ts"
import type { DetectedAgent } from "../model/types.ts"
import { HostStore } from "../store/host-store.ts"
import { jobsPath, runsRoot } from "../store/paths.ts"

export interface StatusAgent {
  kind: "claude" | "codex"
  version: string | null
  signedIn: string
}

export interface StatusReport {
  hostUrl: string | null
  serviceHealthy: boolean
  port: number
  agents: StatusAgent[]
  liveRuns: number
  nextRoutine: { name: string; at: string } | null
}

function detectSignIn(kind: "claude" | "codex", userHome: string): string {
  if (kind === "claude") {
    if (process.env.ANTHROPIC_API_KEY?.trim()) return "api key set"
    if (
      existsSync(path.join(userHome, ".claude", ".credentials.json")) ||
      existsSync(path.join(userHome, ".claude.json"))
    ) {
      return "credentials present"
    }
    return "unknown (run 'claude' to sign in)"
  }
  if (process.env.OPENAI_API_KEY?.trim()) return "api key set"
  if (existsSync(path.join(userHome, ".codex", "auth.json"))) return "credentials present"
  return "unknown"
}

async function countLiveRuns(home: string, profiles: string[]): Promise<number> {
  let count = 0
  for (const profile of profiles) {
    const dir = runsRoot(home, profile)
    if (!existsSync(dir)) continue
    const entries = await readdir(dir, { withFileTypes: true }).catch(() => [])
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      try {
        const raw = await readFile(path.join(dir, entry.name, "meta.json"), "utf8")
        const meta = JSON.parse(raw) as Partial<RunMeta>
        if (meta.status && !isTerminalRunStatus(meta.status)) {
          count += 1
        }
      } catch {
        // Ignore unreadable run metadata.
      }
    }
  }
  return count
}

async function findNextRoutine(
  home: string,
  profiles: string[],
): Promise<{ name: string; at: string } | null> {
  let soonest: { name: string; at: string; ms: number } | null = null
  for (const profile of profiles) {
    const target = jobsPath(home, profile)
    if (!existsSync(target)) continue
    try {
      const parsed = JSON.parse(await readFile(target, "utf8")) as {
        jobs?: Array<{ name?: unknown; enabled?: unknown; next_run_at?: unknown }>
      }
      for (const job of parsed.jobs ?? []) {
        if (job.enabled === false || typeof job.next_run_at !== "string") continue
        const ms = Date.parse(job.next_run_at)
        if (Number.isNaN(ms)) continue
        if (!soonest || ms < soonest.ms) {
          soonest = {
            name: typeof job.name === "string" && job.name ? job.name : "Routine",
            at: job.next_run_at,
            ms,
          }
        }
      }
    } catch {
      // Ignore unreadable jobs.json.
    }
  }
  return soonest ? { name: soonest.name, at: soonest.at } : null
}

export async function collectStatus(options: {
  home: string
  userHome?: string
  port: number
  store?: HostStore
  detectAgents?: () => Promise<DetectedAgent[]>
  fetchFn?: typeof fetch
}): Promise<StatusReport> {
  const userHome = options.userHome ?? os.homedir()
  const store = options.store ?? (await HostStore.open(options.home))
  const config = await store.readConfig()
  const profiles =
    config && config.profiles.length > 0 ? config.profiles.map((p) => p.name) : ["default"]

  const fetchFn = options.fetchFn ?? fetch
  let serviceHealthy = false
  try {
    const res = await fetchFn(`http://127.0.0.1:${options.port}/health`, {
      signal: AbortSignal.timeout(2000),
    })
    serviceHealthy = res.ok
  } catch {
    serviceHealthy = false
  }

  const detected = await (options.detectAgents ?? detectInstalledAgents)()
  const agents: StatusAgent[] = detected.map((a) => ({
    kind: a.kind,
    version: a.version,
    signedIn: detectSignIn(a.kind, userHome),
  }))

  const liveRuns = await countLiveRuns(options.home, profiles)
  const nextRoutine = await findNextRoutine(options.home, profiles)

  return {
    hostUrl: config?.url ?? null,
    serviceHealthy,
    port: options.port,
    agents,
    liveRuns,
    nextRoutine,
  }
}

export function formatStatus(report: StatusReport): string {
  const lines = [
    `Host URL: ${report.hostUrl ?? "not linked (run 'gots link')"}`,
    `Service: ${report.serviceHealthy ? "running (healthy)" : "stopped"} on 127.0.0.1:${report.port}`,
    `Agents:`,
  ]
  if (report.agents.length === 0) {
    lines.push("  none detected")
  } else {
    for (const agent of report.agents) {
      lines.push(`  ${agent.kind}: ${agent.version ?? "unknown version"} (${agent.signedIn})`)
    }
  }
  lines.push(`Live runs: ${report.liveRuns}`)
  lines.push(
    report.nextRoutine
      ? `Next routine: ${report.nextRoutine.name} at ${report.nextRoutine.at}`
      : "Next routine: none scheduled",
  )
  return `${lines.join("\n")}\n`
}
