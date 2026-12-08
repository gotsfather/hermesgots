/**
 * The routines screen's agenda, as arithmetic: the days the agenda draws and, for each of them, when
 * a routine runs. It reads a stored schedule through `readSchedule` — the same reading the routine's
 * card says in words — so the agenda and the card cannot disagree about which grammar a schedule is.
 *
 * Two rules are the caller's, not this module's: a paused routine is left out (the screen filters it)
 * and a schedule nothing can read draws nothing. Guessing at either would put runs on the screen that
 * nobody promised.
 *
 * Times are this device's clock, like the words on a card. A host in another zone shows the same
 * wall-clock times the card names, and the card already names the host's offset when it differs.
 */
import { readSchedule } from "./schedule.ts"
import type { CronJob } from "./hermes.ts"

/** One day of the window: its local key, its midnight, and how far it is from today. */
export interface AgendaDay {
  /** `YYYY-MM-DD` on this device's clock, so two draws of one day agree. */
  key: string
  date: Date
  /** Days from today: -30 is the oldest day drawn, 0 today, +30 the last. */
  offset: number
}

/** When a routine runs on one day: the first run, and how many runs follow it that day. */
export interface AgendaSlot {
  /** Minutes from that day's midnight. */
  start: number
  count: number
}

/** One day of the agenda with the routines that run on it. */
export interface AgendaDayRuns extends AgendaDay {
  runs: { job: CronJob; slot: AgendaSlot }[]
}

const MINUTE = 60_000

const MONTH_NAMES = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
]
const DAY_NAMES = ["sun", "mon", "tue", "wed", "thu", "fri", "sat", "sun"]

/** The local midnight a day starts at. */
export function startOfDay(date: Date) {
  const day = new Date(date)
  day.setHours(0, 0, 0, 0)
  return day
}

/** A day as one string, on this device's clock. */
export function dayKey(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/**
 * Every day the agenda draws, oldest first: `back` days before today, today, then `ahead` days. The
 * caller splits the middle out; this module only says which days exist.
 */
export function agendaWindow(now: Date, back = 30, ahead = 30): AgendaDay[] {
  const today = startOfDay(now)
  const days: AgendaDay[] = []
  for (let offset = -back; offset <= ahead; offset++) {
    const date = new Date(today)
    date.setDate(today.getDate() + offset)
    days.push({ key: dayKey(date), date, offset })
  }
  return days
}

/** A schedule parsed once, so a window of sixty days parses each routine's expression once. */
type Prepared =
  | { kind: "interval"; step: number; anchor: number }
  | { kind: "cron"; matcher: CronMatcher }
  | { kind: "once"; at: number }
  | { kind: "never" }

interface CronMatcher {
  minutes: number[]
  hours: number[]
  daysOfMonth: number[]
  months: number[]
  daysOfWeek: number[]
  /** A field left at `*` or `?`, which matches every value rather than naming any. */
  anyDayOfMonth: boolean
  anyDayOfWeek: boolean
}

/**
 * An interval's runs repeat from an anchor the host named: its next run, else its last, which is the
 * only evidence this device has of where the clock starts. No anchor means no runs, not a guess.
 */
function prepare(job: CronJob): Prepared {
  const value = readSchedule(job.schedule)
  switch (value.kind) {
    case "interval": {
      const anchor = Date.parse(job.nextRunAt ?? job.lastRunAt ?? "")
      return Number.isNaN(anchor)
        ? { kind: "never" }
        : { kind: "interval", step: value.minutes * MINUTE, anchor }
    }
    case "cron": {
      const matcher = cronMatcher(value.expr)
      return matcher ? { kind: "cron", matcher } : { kind: "never" }
    }
    case "once":
      return { kind: "once", at: value.at }
    case "display": {
      // A stored expression this app cannot put into words — a step in the minutes, a month day
      // beside a week day — is a display to the card and a schedule to the host. The agenda reads
      // the expression the host stored rather than calling it unreadable.
      const matcher = job.schedule.expr ? cronMatcher(job.schedule.expr) : null
      return matcher ? { kind: "cron", matcher } : { kind: "never" }
    }
  }
}

/** A cron field as the values it names, or null where the field is not one this module reads. */
function fieldValues(
  field: string,
  low: number,
  high: number,
  names?: readonly string[],
): number[] | null {
  const value = (token: string): number | null => {
    if (/^\d+$/.test(token)) {
      const n = Number(token)
      return n >= low && n <= high ? n : null
    }
    const named = names?.indexOf(token.toLowerCase()) ?? -1
    return named >= 0 ? named + low : null
  }
  const values = new Set<number>()
  for (const part of field.split(",")) {
    const [span, stepText] = part.split("/")
    if (!span) return null
    const step = stepText === undefined ? 1 : Number(stepText)
    if (!Number.isInteger(step) || step < 1) return null
    let from = low
    let to = high
    if (span !== "*" && span !== "?") {
      const [first, last] = span.split("-")
      const start = value(first)
      const end = last === undefined ? start : value(last)
      if (start === null || end === null || end < start) return null
      from = start
      to = end
    }
    for (let v = from; v <= to; v += step) values.add(v)
  }
  return values.size ? [...values].sort((a, b) => a - b) : null
}

/** A five-field expression read once: the values each field names, or null when it is not one. */
function cronMatcher(expr: string): CronMatcher | null {
  const fields = expr.trim().split(/\s+/)
  if (fields.length !== 5) return null
  const [minute, hour, dayOfMonth, month, dayOfWeek] = fields
  const minutes = fieldValues(minute, 0, 59)
  const hours = fieldValues(hour, 0, 23)
  const daysOfMonth = fieldValues(dayOfMonth, 1, 31)
  const months = fieldValues(month, 1, 12, MONTH_NAMES)
  const days = fieldValues(dayOfWeek, 0, 7, DAY_NAMES)
  if (!minutes || !hours || !daysOfMonth || !months || !days) return null
  return {
    minutes,
    hours,
    daysOfMonth,
    months,
    // Cron's Sunday is both 0 and 7, and the week this module matches has one Sunday.
    daysOfWeek: [...new Set(days.map((day) => day % 7))],
    anyDayOfMonth: isAny(dayOfMonth),
    anyDayOfWeek: isAny(dayOfWeek),
  }
}

const isAny = (field: string) => field === "*" || field === "?"

/** Whether a cron expression runs on this day at all. */
function cronRunsOn(matcher: CronMatcher, day: Date) {
  if (!matcher.months.includes(day.getMonth() + 1)) return false
  const byMonthDay = matcher.daysOfMonth.includes(day.getDate())
  const byWeekDay = matcher.daysOfWeek.includes(day.getDay())
  // A cron day matches its month day, its week day, or both: naming either one in the expression
  // narrows the schedule to what the other names, which is the rule cron keeps.
  if (matcher.anyDayOfMonth && matcher.anyDayOfWeek) return true
  if (matcher.anyDayOfMonth) return byWeekDay
  if (matcher.anyDayOfWeek) return byMonthDay
  return byMonthDay || byWeekDay
}

/** A cron day's runs, in minutes from midnight. */
function cronMinutes(matcher: CronMatcher, day: Date) {
  if (!cronRunsOn(matcher, day)) return []
  const minutes: number[] = []
  for (const hour of matcher.hours) {
    for (const minute of matcher.minutes) minutes.push(hour * 60 + minute)
  }
  return minutes
}

/** When an interval's runs fall inside one day, in minutes from its midnight. */
function intervalMinutes(step: number, anchor: number, day: Date) {
  const start = startOfDay(day).getTime()
  const end = new Date(day)
  end.setHours(0, 0, 0, 0)
  end.setDate(end.getDate() + 1)
  const minutes: number[] = []
  const first = anchor + Math.ceil((start - anchor) / step) * step
  // The day's own end is the bound: a step is at least a minute, so the loop cannot run away, and a
  // day that is twenty-five hours long (a clock falling back) holds twenty-five hours of runs rather
  // than losing the last hour to a cap counted in a day of sixty minutes an hour.
  for (let at = first; at < end.getTime(); at += step) {
    minutes.push(Math.round((at - start) / MINUTE))
  }
  return minutes
}

/** A one-shot's single run, where it lands inside this day. */
function onceMinutes(at: number, day: Date) {
  const start = startOfDay(day).getTime()
  const end = new Date(day)
  end.setHours(0, 0, 0, 0)
  end.setDate(end.getDate() + 1)
  return at >= start && at < end.getTime() ? [Math.round((at - start) / MINUTE)] : []
}

function slotsFor(prepared: Prepared, day: Date): AgendaSlot | undefined {
  const minutes =
    prepared.kind === "cron"
      ? cronMinutes(prepared.matcher, day)
      : prepared.kind === "interval"
        ? intervalMinutes(prepared.step, prepared.anchor, day)
        : prepared.kind === "once"
          ? onceMinutes(prepared.at, day)
          : []
  return minutes.length ? { start: minutes[0], count: minutes.length } : undefined
}

/** When a routine runs on one day, or nothing where it does not run that day. */
export function runsOnDay(job: CronJob, day: Date): AgendaSlot | undefined {
  return slotsFor(prepare(job), day)
}

/**
 * The agenda as the screen draws it: every day of the window, each holding the routines that run on
 * it, in the order of the day — the earliest run first, and two runs at the same minute in the order
 * the routines were handed over. A day nothing runs on holds an empty list rather than vanishing, so
 * a caller can keep today even when it is quiet.
 */
export function agendaRuns(
  now: Date,
  jobs: readonly CronJob[],
  back = 30,
  ahead = 30,
): AgendaDayRuns[] {
  const prepared = jobs.map((job, index) => ({ job, index, prepared: prepare(job) }))
  return agendaWindow(now, back, ahead).map(({ key, date, offset }) => ({
    key,
    date,
    offset,
    runs: prepared
      .flatMap(({ job, index, prepared }) => {
        const slot = slotsFor(prepared, date)
        return slot ? [{ job, index, slot }] : []
      })
      .sort((a, b) => a.slot.start - b.slot.start || a.index - b.index)
      .map(({ job, slot }) => ({ job, slot })),
  }))
}
