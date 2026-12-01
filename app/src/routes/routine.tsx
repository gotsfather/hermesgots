/**
 * One of a bot's routines, at `/b/<bot>/routines/<job>`: the app's pinned bar over the form holding
 * what the host holds — its name, its prompt, where it delivers, which skills it may use and when it
 * runs. The job is read from the host by id; the bot is read from the device, and one that is gone
 * lands home as the list does. A job the host no longer has is the read's own 404: the screen says the
 * routine is gone and offers the one move it can make, back onto the list.
 *
 * Nothing is written here: the form opens on the host's values, Save is quiet until the draft changes,
 * and this step's submit sends nothing. The write is the step that follows.
 */
import { useCallback, useEffect, useState } from "react"
import { useLiveQuery } from "dexie-react-hooks"
import { Navigate, useParams } from "react-router"

import { BackButton } from "@/components/back-button"
import { ChatHeader } from "@/components/chat/chat-header"
import { RoutineBadge } from "@/components/routine-badge"
import { RoutineForm } from "@/components/routine-form"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"
import { botRoutinesPath } from "@/lib/bot-tabs"
import { getRoutine, refusalWords, type CronRun } from "@/lib/cron"
import { db } from "@/lib/db"
import { HermesError, type CronJob } from "@/lib/hermes"
import { PAGE_BODY } from "@/lib/layout"
import { useNav } from "@/lib/nav"
import { describeSchedule } from "@/lib/schedule"
import { cn } from "@/lib/utils"

/** What the screen says when Hermes's job route answers 404: the routine the address named is gone. */
const MISSING_ROUTINE = "This routine is gone."

/** One read of the job, held with the bot and job it was read for, so one routine never stands in for another. */
type RoutineRead =
  | { profileId: string; jobId: string; state: "job"; job: CronJob }
  | { profileId: string; jobId: string; state: "gone" }
  | { profileId: string; jobId: string; state: "error"; error: string }

/**
 * The newest run as the job's own record names it: the screen reads no ledger, and a routine's state
 * badge still has to say "Healthy" for one that ran, not "No runs yet".
 */
function latestOf(job: CronJob): CronRun | undefined {
  const startedAt = job.lastRunAt ? Date.parse(job.lastRunAt) : NaN
  if (Number.isNaN(startedAt)) return undefined
  const status: CronRun["status"] =
    job.lastStatus === "error" || job.lastStatus === "delivery_failed"
      ? "failed"
      : job.lastStatus === "running"
        ? "running"
        : "ok"
  return { id: `${job.id}-last`, jobId: job.id, startedAt, status }
}

export function RoutinePage() {
  const { profileId = "", jobId = "" } = useParams()
  // The answer names the address it ran for, so one bot's row can never pass for another's.
  const answered = useLiveQuery(async () => {
    const bot = profileId ? await db.profiles.get(profileId) : undefined
    return { profileId, bot: bot ?? null }
  }, [profileId])
  const bot = answered && answered.profileId === profileId ? answered.bot : undefined

  const [read, setRead] = useState<RoutineRead>()
  const { up } = useNav()
  const leave = useCallback(() => up(botRoutinesPath(profileId)), [up, profileId])

  useEffect(() => {
    if (!bot || !jobId) return
    let cancelled = false
    const reading = { profileId: bot.id, jobId }
    getRoutine(bot, jobId)
      .then((job) => {
        if (!cancelled) setRead({ ...reading, state: "job", job })
      })
      .catch((reason: unknown) => {
        if (cancelled) return
        setRead(
          reason instanceof HermesError && reason.status === 404
            ? { ...reading, state: "gone" }
            : { ...reading, state: "error", error: refusalWords(reason, MISSING_ROUTINE) },
        )
      })
    return () => {
      cancelled = true
    }
  }, [bot, jobId])

  if (bot === undefined) return null
  // A bot that is gone — deleted here or on another device — lands home rather than on a page it
  // cannot fill.
  if (!bot) return <Navigate to="/" replace />
  if (!jobId) return <Navigate to={botRoutinesPath(profileId)} replace />

  const drawn = read?.profileId === bot.id && read.jobId === jobId ? read : undefined
  const job = drawn?.state === "job" ? drawn.job : undefined
  const schedule = job ? describeSchedule(job.schedule, job.nextRunAt) : ""

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <ChatHeader
        pinned
        showBot={false}
        leading={<BackButton label="Back to routines" onClick={leave} floating />}
        title={job?.title ?? "Routine"}
        below={
          job ? (
            <div className="flex flex-wrap items-center gap-2">
              <RoutineBadge job={job} latest={latestOf(job)} />
              {schedule && <span className="text-xs text-muted-foreground">{schedule}</span>}
            </div>
          ) : undefined
        }
      />

      <div
        className={cn(PAGE_BODY, "flex flex-col gap-3 pb-[max(2rem,env(safe-area-inset-bottom))]")}
      >
        {!drawn ? (
          <p className="flex items-center gap-2 px-1 py-2 text-sm text-muted-foreground">
            <Spinner className="size-4" /> Loading the routine…
          </p>
        ) : drawn.state === "gone" ? (
          <Card className="gap-3 rounded-3xl px-4 py-4">
            <p className="text-sm">{MISSING_ROUTINE}</p>
            <p className="text-xs text-muted-foreground">
              It was deleted on the bot's server, or this address no longer names one.
            </p>
            <Button variant="outline" className="h-11 self-start rounded-full" onClick={leave}>
              Back to routines
            </Button>
          </Card>
        ) : drawn.state === "error" ? (
          <Card className="gap-1 rounded-3xl px-4 py-4">
            <p className="text-sm">{drawn.error}</p>
            <p className="text-xs text-muted-foreground">
              Going back and opening the routine asks the bot's server again.
            </p>
          </Card>
        ) : (
          <RoutineForm
            key={`${bot.id}:${drawn.job.id}`}
            profile={bot}
            job={drawn.job}
            onLeave={leave}
          />
        )}
      </div>
    </div>
  )
}
