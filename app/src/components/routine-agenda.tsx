/**
 * The routines screen's agenda: one continuous list of days from thirty days back to thirty ahead,
 * opening on today, each day's runs in time order. A row is a run — the routine's name, whose it is,
 * and how often that day repeats — and a press opens the routine's own screen, where its history is.
 *
 * The list and the screen's week strip are one behaviour in two halves. The strip lives in the
 * pinned bar and draws the week of the day the list is showing; this component owns the scrolling, so
 * it reports the day the list has reached and brings the day the strip is pressed on into view. A
 * report is never scrolled to again — the day is already where the reader put it — which is why the
 * last day it reported is held here rather than compared with state that renders a frame late.
 *
 * What a day holds is `agendaRuns`' answer (`lib/agenda.ts`), so the screen draws days and runs
 * rather than parsing a schedule itself. A paused routine is not drawn: it does not run, and putting
 * its old times on the calendar would say it does. The four state pills still narrow what is handed
 * over, so the agenda draws the set the list would, less the paused routines it cannot place — and
 * where that leaves nothing, the agenda says which of the two reasons emptied it.
 */
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react"
import { useNavigate } from "react-router"

import {
  TasksEventsTimeline,
  type TimelineDay,
  type TimelineItem,
  type TimelineTone,
} from "@/components/ui/tasks-events-timeline"
import { sameDay } from "@/components/routine-week-strip"
import { agendaRuns, dayKey, type AgendaDayRuns, type AgendaSlot } from "@/lib/agenda"
import { botRoutinePath } from "@/lib/bot-tabs"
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

/** How much of the scroller's top the pinned bar covers, so a day is not scrolled under it. */
function barHeight(scroller: RefObject<HTMLElement | null>) {
  const bar = scroller.current?.querySelector(":scope > header")
  return bar instanceof HTMLElement ? bar.getBoundingClientRect().height : 0
}

/** Bring one day's section to the top of what the reader can see. */
function goTo(
  root: RefObject<HTMLDivElement | null>,
  scroller: RefObject<HTMLElement | null>,
  key: string,
) {
  const box = scroller.current
  const section = root.current?.querySelector(`[data-agenda-day="${key}"]`)
  if (!box || !section) return
  const top = section.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop
  box.scrollTop = Math.max(0, top - barHeight(scroller) - 8)
}

export function RoutineAgenda({
  bots,
  day,
  onShowDay,
  scroller,
  now = new Date(),
}: {
  bots: AgendaBot[]
  /** The day the list opens on, and the day a press on the strip asks for. */
  day: Date
  /** The day the list has reached, so the strip can follow the reader. */
  onShowDay: (day: Date) => void
  /** The screen's scroller: the days move in it, and the pinned bar sits at its top. */
  scroller: RefObject<HTMLElement | null>
  now?: Date
}) {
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
  const root = useRef<HTMLDivElement>(null)

  /** What a press on a row opens, by the row's id, so a run never has to be read back out of it. */
  const opened = new Map<string, Run>()
  for (const one of days) {
    for (const { job } of one.runs) {
      const run = owner.get(job)
      if (run) opened.set(`${job.id}-${one.key}`, run)
    }
  }

  const dayOf = (one: AgendaDayRuns): TimelineDay => ({
    key: one.key,
    label:
      one.offset === 0
        ? "Today"
        : one.offset === 1
          ? "Tomorrow"
          : one.offset === -1
            ? "Yesterday"
            : WEEKDAY.format(one.date),
    date: DATE.format(one.date),
    items: one.runs.flatMap(({ job, slot }) => {
      const run = owner.get(job)
      return run ? [itemOf(`${job.id}-${one.key}`, run, slot, one)] : []
    }),
  })

  // The last day this list itself reported. A day that came from scrolling is already where the
  // reader put it, so the effect below must not scroll to it a second time.
  const reported = useRef<string | null>(null)
  const showing = useRef(day)
  const table = useRef(days)
  useEffect(() => {
    showing.current = day
    table.current = days
  })

  // The list opens on the day the strip names. It lands once that day has a section to land on: a
  // bot still loading draws the empty agenda first, and its jobs arriving must not leave the reader
  // at the oldest day of the window.
  const landed = useRef(false)
  useLayoutEffect(() => {
    if (landed.current) return
    const key = dayKey(showing.current)
    if (!root.current?.querySelector(`[data-agenda-day="${key}"]`)) return
    landed.current = true
    goTo(root, scroller, key)
  })

  // A press on the strip moves the list there; a day the list itself reported is already where the
  // reader put it, so it is never scrolled to a second time.
  useLayoutEffect(() => {
    const key = dayKey(day)
    if (reported.current === key) {
      reported.current = null
      return
    }
    goTo(root, scroller, key)
  }, [day, scroller])

  // As the reader scrolls, the day at the top of what they can see is the day the strip fills.
  useEffect(() => {
    const box = scroller.current
    if (!box) return
    let frame = 0
    const read = () => {
      frame = 0
      const edge = box.getBoundingClientRect().top + barHeight(scroller) + 12
      let found: HTMLElement | null = null
      for (const section of root.current?.querySelectorAll<HTMLElement>("[data-agenda-day]") ??
        []) {
        if (section.getBoundingClientRect().top <= edge) found = section
        else break
      }
      const key = found?.dataset.agendaDay
      const at = key ? table.current.find((one) => one.key === key) : undefined
      if (!at || sameDay(at.date, showing.current)) return
      reported.current = at.key
      onShowDay(at.date)
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(read)
    }
    box.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      box.removeEventListener("scroll", onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [scroller, onShowDay])

  if (runs.length === 0 || !days.some((one) => one.runs.length > 0)) {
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
    <div ref={root}>
      <TasksEventsTimeline
        days={days.map(dayOf)}
        onPick={(id) => {
          const run = opened.get(id)
          if (run) navigate(botRoutinePath(run.profile.id, run.job.id))
        }}
      />
    </div>
  )
}

/** One row: the run's first time that day, its state as a dot, and what the day means by it. */
function itemOf(id: string, run: Run, slot: AgendaSlot, one: AgendaDayRuns): TimelineItem {
  const at = new Date(one.date)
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
    past: one.offset < 0,
  }
}
