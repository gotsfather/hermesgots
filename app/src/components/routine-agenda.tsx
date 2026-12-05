/**
 * The routines screen's agenda: every routine laid out by the day it runs, from thirty days back to
 * thirty ahead. A row is a run — the routine's name, whose it is, and how often that day repeats —
 * and a press opens the routine's own screen, where the run's history lives.
 *
 * What a day holds is `agendaRuns`' answer (`lib/agenda.ts`), so the screen draws days and runs
 * rather than parsing a schedule itself. A paused routine is not drawn: it does not run, and putting
 * its old times on the calendar would say it does. The four state pills still narrow what is handed
 * over, so the agenda draws the set the list would, less the paused routines it cannot place — and
 * where that leaves nothing, the agenda says which of the two reasons emptied it.
 *
 * Today opens the screen: the next thirty days first, then the past thirty newest first, because a
 * phone should not need a scroll through last month to reach this morning.
 */
import { useNavigate } from "react-router"

import {
  TasksEventsTimeline,
  type TimelineDay,
  type TimelineItem,
  type TimelineSection,
  type TimelineTone,
} from "@/components/ui/tasks-events-timeline"
import { botRoutinePath } from "@/lib/bot-tabs"
import { agendaRuns, type AgendaDayRuns, type AgendaSlot } from "@/lib/agenda"
import { isPaused, routineState, type RoutineTone } from "@/lib/cron"
import type { Profile } from "@/lib/db"
import type { CronJob } from "@/lib/hermes"
import { describeSchedule } from "@/lib/schedule"

/** The parts of a day, in the words the app already uses elsewhere. Built once for every screen. */
const TIME = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" })
const DATE = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" })
const WEEKDAY = new Intl.DateTimeFormat(undefined, { weekday: "long" })

/** A routine's badge tone, in the dot the timeline draws: the one mapping, as `routine-badge` is. */
const TONE: Record<RoutineTone, TimelineTone> = {
  success: "success",
  warning: "warning",
  destructive: "destructive",
  secondary: "muted",
  outline: "muted",
}

/** One bot's routines, as the screen's pill left them. */
export interface AgendaBot {
  profile: Profile
  /** What this bot is called on the screen. */
  label: string
  jobs: readonly CronJob[]
}

/** A routine on the agenda, with the bot that owns it and the words a row says about it. */
interface Run {
  job: CronJob
  profile: Profile
  label: string
}

export function RoutineAgenda({ bots, now = new Date() }: { bots: AgendaBot[]; now?: Date }) {
  const navigate = useNavigate()
  const runs: Run[] = bots.flatMap(({ profile, label, jobs }) =>
    jobs.filter((job) => !isPaused(job)).map((job) => ({ job, profile, label })),
  )
  const owner = new Map(runs.map((run) => [run.job, run]))
  const days = agendaRuns(
    now,
    runs.map((run) => run.job),
    30,
    30,
  )

  /** What a press on a row opens, by the row's id, so a run never has to be read back out of it. */
  const opened = new Map<string, Run>()
  for (const day of days) {
    for (const { job } of day.runs) {
      const run = owner.get(job)
      if (run) opened.set(`${job.id}-${day.key}`, run)
    }
  }

  const dayOf = (day: AgendaDayRuns): TimelineDay => ({
    key: day.key,
    label:
      day.offset === 0
        ? "Today"
        : day.offset === 1
          ? "Tomorrow"
          : day.offset === -1
            ? "Yesterday"
            : WEEKDAY.format(day.date),
    date: DATE.format(day.date),
    items: day.runs.flatMap(({ job, slot }) => {
      const run = owner.get(job)
      return run ? [itemOf(`${job.id}-${day.key}`, run, slot, day)] : []
    }),
  })

  const upcoming = days.filter((day) => day.offset >= 0 && day.runs.length > 0).map(dayOf)
  const past = days
    .filter((day) => day.offset < 0 && day.runs.length > 0)
    .reverse()
    .map(dayOf)

  const sections: TimelineSection[] = []
  if (upcoming.length > 0) sections.push({ key: "next", label: "Next 30 days", days: upcoming })
  if (past.length > 0) sections.push({ key: "past", label: "Past 30 days", days: past })

  if (sections.length === 0) {
    // Two reasons a window can be empty, and they are not one sentence: a set of routines that is
    // all paused holds nothing that runs, while a screen handed nothing has nothing to draw at all.
    const handed = bots.flatMap((bot) => bot.jobs)
    const allPaused = handed.length > 0 && handed.every(isPaused)
    return (
      <p role="status" className="px-1 py-2 text-sm text-muted-foreground">
        {allPaused
          ? "Paused routines don't run, so they aren't on the agenda."
          : "No routine runs in the last or next 30 days."}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {upcoming.length === 0 && (
        <p className="px-1 text-sm text-muted-foreground">Nothing scheduled in the next 30 days.</p>
      )}
      <TasksEventsTimeline
        sections={sections}
        onPick={(id) => {
          const run = opened.get(id)
          if (run) navigate(botRoutinePath(run.profile.id, run.job.id))
        }}
      />
    </div>
  )
}

/** One row: the run's first time that day, its state as a dot, and what the day means by it. */
function itemOf(id: string, run: Run, slot: AgendaSlot, day: AgendaDayRuns): TimelineItem {
  const at = new Date(day.date)
  at.setMinutes(slot.start)
  const repeats = slot.count > 1 ? `${slot.count} runs` : null
  const state = routineState(run.job)
  return {
    id,
    title: run.job.title,
    line: [run.label, describeSchedule(run.job.schedule, run.job.nextRunAt), repeats]
      .filter(Boolean)
      .join(" · "),
    time: TIME.format(at),
    // The mark is a colour, so the state is said in words too: a row that is failing must not read
    // differently from a healthy one only to a reader who can see the dot.
    status: state.word,
    tone: TONE[state.tone],
    past: day.offset < 0,
  }
}
