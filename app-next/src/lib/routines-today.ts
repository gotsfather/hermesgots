/**
 * A bot's routines still to run today: its host's cron jobs (`GET /api/jobs`) whose next run falls
 * before midnight, read once a minute while Threads or the profile shows.
 */
import { useEffect, useState } from "react"

import type { LaterRow } from "@/components/threads-data"
import type { Profile } from "@/lib/db"
import { READ_TIMEOUT_MS, ROUTINES_MS } from "@/lib/freshness"
import { serverRoot } from "@/lib/host-url"
import { ask } from "@/lib/net-watch"
import { timeOf } from "@/lib/routine-plan"
import { timeWords } from "./format.ts"

/** The jobs whose next run is between now and midnight, soonest first. */
export function laterToday(jobs: unknown[], now = Date.now()): LaterRow[] {
  const midnight = new Date(now)
  midnight.setHours(24, 0, 0, 0)
  return jobs
    .flatMap((raw) => {
      const job = (raw ?? {}) as Record<string, unknown>
      const at = timeOf(job.next_run_at)
      if (typeof job.id !== "string" || job.enabled === false || !at) return []
      if (at < now || at >= midnight.getTime()) return []
      const spec = (job.schedule && typeof job.schedule === "object" ? job.schedule : {}) as Record<
        string,
        unknown
      >
      const display = job.schedule_display ?? spec.display ?? spec.expr
      return [
        {
          id: job.id,
          title: (typeof job.name === "string" && job.name) || job.id,
          line: typeof display === "string" ? display : "",
          at,
        },
      ]
    })
    .sort((a, b) => a.at - b.at)
    .map(({ at, ...row }) => ({
      ...row,
      time: timeWords(at, undefined, { hour: "numeric", minute: "2-digit" }),
    }))
}

/** Each bot's jobs as its host last answered, whoever asked, so the host is asked once. */
const answered = new Map<string, { at: number; jobs: unknown[] }>()
const told = new Set<(owner: string) => void>()

/** Whose jobs these are: a bot on a host. Another bot's answer is never this one's. */
export const jobsOwner = (bot: Pick<Profile, "id" | "baseUrl">) => `${bot.id}\n${bot.baseUrl}`

/** Keeps a host's answer for every page that reads the same bot's jobs. */
export function shareJobs(owner: string, jobs: unknown[]) {
  answered.set(owner, { at: Date.now(), jobs })
  for (const tell of told) tell(owner)
}

/**
 * The bot's cron jobs as its host last answered (`GET /api/jobs`, paused ones too), read once a
 * minute while the page that asks is on screen: undefined until the first answer. A read Routines
 * made in that minute stands in for this one.
 */
export function useHostJobs(bot: Profile | undefined): unknown[] | undefined {
  const [jobs, setJobs] = useState<{ owner: string; jobs: unknown[] }>()
  const server = bot?.baseUrl
  const key = bot?.apiKey
  const owner = `${bot?.id}\n${server}`
  useEffect(() => {
    if (!server) return
    let gone = false
    const take = (whose: string) => {
      const kept = answered.get(whose)
      if (whose === owner && kept && !gone) setJobs({ owner, jobs: kept.jobs })
    }
    told.add(take)
    take(owner)
    const read = async () => {
      if (document.visibilityState !== "visible") return
      const kept = answered.get(owner)
      if (kept && Date.now() - kept.at < ROUTINES_MS / 2) return
      try {
        const response = await ask(`${serverRoot(server)}/api/jobs?include_disabled=true`, {
          headers: key ? { Authorization: `Bearer ${key}` } : {},
          signal: AbortSignal.timeout(READ_TIMEOUT_MS),
        })
        if (!response.ok) return
        const body = (await response.json()) as { jobs?: unknown }
        if (!gone) shareJobs(owner, Array.isArray(body.jobs) ? body.jobs : [])
      } catch {
        // This bot's last answer stands while its host is away.
      }
    }
    void read()
    const timer = setInterval(() => void read(), ROUTINES_MS)
    return () => {
      gone = true
      told.delete(take)
      clearInterval(timer)
    }
  }, [owner, server, key])
  // Another bot's answer is never this one's, even on the same host.
  return jobs?.owner === owner ? jobs.jobs : undefined
}
