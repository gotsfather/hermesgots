/**
 * One routine as a list row (ADR 0239): its state in the disc — failing, running, scheduled or
 * paused — with the bot's picture on its corner, the name, one line saying the failure streak or the
 * schedule and the bot, and Home's compact marker at the end: how long since a failure, or how long
 * until the next run ("in 40m"). A paused routine ends with nothing, since it has no time to say.
 *
 * Two screens draw it and no third: the Routines list, and a bot's profile under Upcoming. A press
 * opens the routine's page at `/routines/<bot>/<job>`.
 */
import { AlertTriangleIcon, CalendarClockIcon, PauseIcon } from "lucide-react"

import { ItemRow } from "@/components/item-list"
import { Spinner } from "@/components/ui/spinner"
import type { CronJob } from "@/lib/hermes"
import { homeAge } from "@/lib/home-tree"
import { routinePath } from "@/lib/routine-run"
import type { Standing } from "@/lib/routine-standing"
import { describeSchedule } from "@/lib/schedule"

const TONE = {
  failing: "destructive",
  running: "warning",
  healthy: "success",
  paused: "muted",
} as const

/** The row's one line: what needs the reader, else when it runs and whose it is. */
function lineOf(job: CronJob, standing: Standing, botName: string) {
  if (standing.state === "failing") {
    if (standing.deliveryFailed) return "Last delivery failed"
    return standing.streak > 1 ? `Failed ${standing.streak} times in a row` : "Last run failed"
  }
  if (standing.state === "running") return `Running now · ${botName}`
  if (standing.state === "paused") return `Paused · ${botName}`
  const schedule = describeSchedule(job.schedule, job.nextRunAt)
  return schedule ? `${schedule} · ${botName}` : botName
}

/** Home's marker: the compact age of a failure, or the compact wait for the next run. */
function whenOf(standing: Standing, now: number) {
  if (standing.state === "failing")
    return standing.lastAt ? homeAge(standing.lastAt, now) : undefined
  if (standing.state === "healthy" && standing.nextAt) return `in ${homeAge(now, standing.nextAt)}`
  return undefined
}

export function RoutineRow({
  profileId,
  botId,
  botName,
  job,
  standing,
  now,
  selected,
  replace,
}: {
  profileId: string
  /** The bot's character, for the picture on the disc's corner. */
  botId?: string
  botName: string
  job: CronJob
  standing: Standing
  now: number
  selected?: boolean
  /** Whether the press takes the place of a routine already open beside the list. */
  replace?: boolean
}) {
  const icon =
    standing.state === "failing" ? (
      <AlertTriangleIcon />
    ) : standing.state === "running" ? (
      <Spinner />
    ) : standing.state === "paused" ? (
      <PauseIcon />
    ) : (
      <CalendarClockIcon />
    )
  return (
    <ItemRow
      icon={icon}
      tone={TONE[standing.state]}
      botId={botId}
      botName={botName}
      title={job.title}
      line={<span className="truncate">{lineOf(job, standing, botName)}</span>}
      when={whenOf(standing, now)}
      selected={selected}
      link={{ to: routinePath(profileId, job.id), replace }}
    />
  )
}
