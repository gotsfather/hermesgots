/**
 * A bot's routines still to run today: its host's cron jobs (`GET /api/jobs`) whose next run falls
 * before midnight, read once a minute while Threads shows.
 */
import { useEffect, useState } from "react"

import type { LaterRow } from "@/components/threads-data"
import type { Profile } from "@/lib/db"
import { READ_TIMEOUT_MS, ROUTINES_MS } from "@/lib/freshness"
import { serverRoot } from "@/lib/host-url"
import { ask } from "@/lib/net-watch"

/** A next run as the host writes it: an ISO time, or seconds or milliseconds since 1970. */
export function runTime(value: unknown): number | undefined {
  if (typeof value === "number") return value < 1e12 ? value * 1000 : value
  if (typeof value === "string") {
    const at = Date.parse(value)
    return Number.isNaN(at) ? undefined : at
  }
  return undefined
}

/** The jobs whose next run is between now and midnight, soonest first. */
export function laterToday(jobs: unknown[], now = Date.now()): LaterRow[] {
  const midnight = new Date(now)
  midnight.setHours(24, 0, 0, 0)
  return jobs
    .flatMap((raw) => {
      const job = (raw ?? {}) as Record<string, unknown>
      const at = runTime(job.next_run_at)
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
      time: new Date(at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }),
    }))
}

const NO_ROWS: LaterRow[] = []

/** The bot's routines still to run today; only ever this bot's, so a switch never shows the last one's. */
export function useLaterToday(bot: Profile | undefined): LaterRow[] {
  const [answer, setAnswer] = useState<{ owner: string; rows: LaterRow[] }>()
  const server = bot?.baseUrl
  const key = bot?.apiKey
  const owner = `${bot?.id}\n${server}`
  useEffect(() => {
    if (!server) return
    let gone = false
    const read = async () => {
      if (document.visibilityState !== "visible") return
      try {
        const response = await ask(`${serverRoot(server)}/api/jobs?include_disabled=true`, {
          headers: key ? { Authorization: `Bearer ${key}` } : {},
          signal: AbortSignal.timeout(READ_TIMEOUT_MS),
        })
        if (!response.ok) return
        const body = (await response.json()) as { jobs?: unknown }
        if (!gone) setAnswer({ owner, rows: laterToday(Array.isArray(body.jobs) ? body.jobs : []) })
      } catch {
        // This bot's last answer stands while its host is away.
      }
    }
    void read()
    const timer = setInterval(() => void read(), ROUTINES_MS)
    return () => {
      gone = true
      clearInterval(timer)
    }
  }, [owner, server, key])
  return answer?.owner === owner ? answer.rows : NO_ROWS
}
