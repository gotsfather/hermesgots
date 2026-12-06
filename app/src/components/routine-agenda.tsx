/**
 * The routines screen's agenda: one continuous list of days from thirty days back to thirty ahead,
 * opening on today, each day's runs in time order. A row is a run — the routine's name, whose it is,
 * and the state that time is in, Scheduled for one still ahead and the run's own ending for one that
 * has come — and it answers with two controls: pressing the row opens the run that day produced, and
 * the pencil beside it opens the routine's own screen where its settings are written. A run still ahead has no output yet, and a day whose run the host's ledger no longer names
 * has none to open, so those rows say so rather than leading nowhere.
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
import { isPaused, type CronRun } from "@/lib/cron"
import type { Profile } from "@/lib/db"
import type { CronJob } from "@/lib/hermes"
import { routineRunPath } from "@/lib/routine-run"
import { tell } from "@/lib/tell"

/** The parts of a day, in the words the app already uses elsewhere. Built once for every screen. */
const TIME = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" })
const DATE = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" })
const WEEKDAY = new Intl.DateTimeFormat(undefined, { weekday: "long" })

/** What a run's own status is called in a row, and the ink it wears beside the bot's name. */
const RUN_WORD: Record<CronRun["status"], string> = {
  ok: "Succeeded",
  failed: "Failed",
  running: "Running",
  unknown: "Unknown outcome",
}

const RUN_TONE: Record<CronRun["status"], TimelineTone> = {
  ok: "success",
  failed: "destructive",
  running: "warning",
  unknown: "muted",
}

/** One bot's routines, as the screen's pill left them, with the runs its rows open. */
export interface AgendaBot {
  profile: Profile
  /** What this bot is called on the screen. */
  label: string
  jobs: readonly CronJob[]
  /** Each job's runs, oldest first, as the bot's read answered them. */
  runs: Record<string, CronRun[]>
  /** Whether this bot's host has a screen that can write a routine. */
  editable: boolean
}

/** A routine on the agenda, with the bot that owns it and the words a row says about it. */
interface Run {
  job: CronJob
  profile: Profile
  label: string
  runs: readonly CronRun[]
  editable: boolean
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
  const runs: Run[] = bots.flatMap(({ profile, label, jobs, runs, editable }) =>
    jobs
      .filter((job) => !isPaused(job))
      .map((job) => ({ job, profile, label, runs: runs[job.id] ?? [], editable })),
  )
  const owner = new Map(runs.map((run) => [run.job, run]))
  const days = agendaRuns(
    now,
    runs.map((run) => run.job),
    30,
    30,
  )
  const root = useRef<HTMLDivElement>(null)
  // Whether the screen holds more than one bot: a single bot's name on every row would be noise.
  const many = bots.length > 1

  /** What a press on a row opens, by the row's id, so a run never has to be read back out of it. */
  const opened = new Map<string, Run>()
  for (const one of days) {
    for (const { job } of one.runs) {
      const run = owner.get(job)
      if (run) opened.set(`${job.id}-${one.key}`, run)
    }
  }

  /** What a press on a row answers: the run's own row, a run still ahead, or a run this device lost. */
  const actions = new Map<
    string,
    { kind: "open"; path: string } | { kind: "future" } | { kind: "missing" }
  >()
  /** What a row's pencil opens: the routine's own screen, where its settings are written. */
  const edits = new Map<string, string>()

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
      if (!run) return []
      const id = `${job.id}-${one.key}`
      const at = new Date(one.date)
      at.setMinutes(slot.start)
      // A day that has come, and a time of today that has passed, hold a run to open. A time still
      // ahead holds none yet — and a day whose run the ledger no longer names has none to open — so
      // those rows say so rather than leading nowhere.
      const past = one.offset < 0 || at.getTime() <= now.getTime()
      const held = past ? runOn(run, one.date, now) : undefined
      // One bot's name on every row is noise: it is said only where the screen holds more than one.
      const named = many ? run.label : null
      actions.set(
        id,
        past ? (held ? { kind: "open", path: routineRunPath(held.id) } : { kind: "missing" }) : { kind: "future" },
      )
      if (run.editable) edits.set(id, botRoutinePath(run.profile.id, job.id))
      return [itemOf(id, run, slot, one, past, named, held)]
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
          const action = actions.get(id)
          if (!action) return
          if (action.kind === "open") return navigate(action.path)
          tell.note(
            action.kind === "future"
              ? "This run hasn't happened yet."
              : "That day's run isn't here.",
          )
        }}
        onEdit={(id) => {
          const path = edits.get(id)
          if (path) navigate(path)
        }}
      />
    </div>
  )
}

/**
 * The run this row is about, as the bot's ledger named it: the newest one that started on the day and
 * has started at all. A row is a routine's day, drawn at the first time it runs that day — a routine
 * on `0 9,17 * * *` has one row, saying when the day begins and how the day's last run ended — so the
 * day is what is matched, and a run that started late still belongs to its day. A day whose runs the
 * host no longer names holds none, which the row says as Not recorded.
 */
function runOn(run: Run, date: Date, now: Date): CronRun | undefined {
  const from = date.getTime()
  const to = new Date(date)
  to.setDate(to.getDate() + 1)
  return run.runs
    .filter((at) => at.startedAt >= from && at.startedAt < to.getTime() && at.startedAt <= now.getTime())
    .at(-1)
}

/**
 * One row: the run's time that day, whose routine it is, and the state it is in — Scheduled for a
 * time still ahead, and for a time that has come the run's own ending, from the host's ledger. The
 * state is a word in its own ink rather than a dot, so the row reads the same to every reader.
 */
function itemOf(
  id: string,
  run: Run,
  slot: AgendaSlot,
  one: AgendaDayRuns,
  past: boolean,
  named: string | null,
  held: CronRun | undefined,
): TimelineItem {
  const at = new Date(one.date)
  at.setMinutes(slot.start)
  const state = past
    ? held
      ? { word: RUN_WORD[held.status], tone: RUN_TONE[held.status] }
      : { word: "Not recorded", tone: "muted" as const }
    : { word: "Scheduled", tone: "muted" as const }
  return {
    id,
    title: run.job.title,
    // The bot's name alone: the routine's schedule is on the list's cards, and a row that repeats it
    // on every day of the window says the same thing sixty times.
    line: named ?? undefined,
    mark: state,
    time: TIME.format(at),
    status: state.word,
    // A day the routine runs more than once is one row drawn at its first time: how many it holds is
    // said in the row's name, where a reader who cannot see the day still needs it.
    note: slot.count > 1 ? `${slot.count} runs` : undefined,
    past,
    pressable: true,
    editable: run.editable,
  }
}
