/**
 * The routines screen's agenda arithmetic: which days it draws, and when a routine runs on each of
 * them. A stored schedule is read through the same `readSchedule` the routine's card says in words,
 * so an interval, an expression, a one-shot and a display nothing understands are one reading here
 * as they are there.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { agendaRuns, agendaWindow, dayKey, runsOnDay } from "../src/lib/agenda.ts"

/** A routine as the agenda reads it: only its schedule and the anchor an interval counts from. */
const job = (schedule, fields = {}) => ({
  id: "job-agenda",
  name: "Morning watch",
  title: "Morning watch",
  prompt: "",
  skills: [],
  deliver: "",
  schedule,
  enabled: true,
  failureStreak: 0,
  ...fields,
})

/** A local day, so the test says the same thing wherever it runs. */
const day = (year, month, date, hour = 0, minutes = 0) => new Date(year, month - 1, date, hour, minutes)
const minute = (hour, minutes = 0) => hour * 60 + minutes

test("the window is the thirty days behind today, today, and the thirty ahead", () => {
  const days = agendaWindow(day(2026, 12, 5), 30, 30)
  assert.equal(days.length, 61)
  assert.deepEqual(
    days.map((one) => one.offset),
    Array.from({ length: 61 }, (_, index) => index - 30),
  )
  assert.equal(days[0].key, "2026-11-05")
  assert.equal(days[30].key, "2026-12-05")
  assert.equal(days[60].key, "2027-01-04")
  // Every key names one day, and every day is a midnight of its own.
  assert.equal(new Set(days.map((one) => one.key)).size, days.length)
  assert.ok(days.every((one) => one.date.getHours() === 0))
})

test("a daily expression runs once a day, at the minute and hour it names", () => {
  const daily = job({ kind: "cron", expr: "0 9 * * *", display: "0 9 * * *" })
  assert.deepEqual(runsOnDay(daily, day(2026, 12, 5)), { start: minute(9), count: 1 })
  assert.deepEqual(runsOnDay(daily, day(2026, 12, 6)), { start: minute(9), count: 1 })
})

test("a weekday expression skips the weekend", () => {
  const weekdays = job({ kind: "cron", expr: "30 8 * * 1-5", display: "30 8 * * 1-5" })
  // 2026-12-05 is a Saturday, 12-07 the Monday after it.
  assert.equal(runsOnDay(weekdays, day(2026, 12, 5)), undefined)
  assert.equal(runsOnDay(weekdays, day(2026, 12, 6)), undefined)
  assert.deepEqual(runsOnDay(weekdays, day(2026, 12, 7)), { start: minute(8, 30), count: 1 })
})

test("an hourly expression runs every hour of the day", () => {
  const hourly = job({ kind: "cron", expr: "0 * * * *", display: "0 * * * *" })
  assert.deepEqual(runsOnDay(hourly, day(2026, 12, 5)), { start: 0, count: 24 })
})

test("a step, a list and a range each name the runs they say", () => {
  const stepped = job({ kind: "cron", expr: "*/20 9-10 * * *", display: "*/20 9-10 * * *" })
  assert.deepEqual(runsOnDay(stepped, day(2026, 12, 5)), { start: minute(9), count: 6 })
  const listed = job({ kind: "cron", expr: "0 7,19 * * *", display: "0 7,19 * * *" })
  assert.deepEqual(runsOnDay(listed, day(2026, 12, 5)), { start: minute(7), count: 2 })
})

test("a day-of-month and a day-of-week named together mean either, as cron reads them", () => {
  // The first of the month or any Monday: 2026-12-01 is a Tuesday and the first, 12-07 a Monday.
  const either = job({ kind: "cron", expr: "0 9 1 * 1", display: "0 9 1 * 1" })
  assert.deepEqual(runsOnDay(either, day(2026, 12, 1)), { start: minute(9), count: 1 })
  assert.deepEqual(runsOnDay(either, day(2026, 12, 7)), { start: minute(9), count: 1 })
  assert.equal(runsOnDay(either, day(2026, 12, 8)), undefined)
})

test("a month the expression does not name has no runs", () => {
  const yearly = job({ kind: "cron", expr: "0 9 1 6 *", display: "0 9 1 6 *" })
  assert.equal(runsOnDay(yearly, day(2026, 12, 1)), undefined)
  assert.deepEqual(runsOnDay(yearly, day(2027, 6, 1)), { start: minute(9), count: 1 })
})

test("an interval counts from the next run the host named, both ways", () => {
  // A next run at nine, every half hour: forty-eight runs in the day, the first at midnight.
  const halfHourly = job(
    { kind: "interval", minutes: 30, display: "every 30m" },
    { nextRunAt: day(2026, 12, 5, 9).toISOString() },
  )
  assert.deepEqual(runsOnDay(halfHourly, day(2026, 12, 5)), { start: 0, count: 48 })
  // The day before holds the same forty-eight, ending at half past eleven.
  assert.deepEqual(runsOnDay(halfHourly, day(2026, 12, 4)), { start: 0, count: 48 })
})

test("a minute-by-minute interval fills its day, every minute of it", () => {
  // The day's own end is the only bound: nothing counted in a twenty-four-hour day may stop short of
  // a day that runs longer, as one does when the clocks go back.
  const everyMinute = job(
    { kind: "interval", minutes: 1, display: "every 1m" },
    { nextRunAt: day(2026, 12, 5, 0, 0).toISOString() },
  )
  assert.deepEqual(runsOnDay(everyMinute, day(2026, 12, 5)), { start: 0, count: 24 * 60 })
})

test("an interval with no anchor draws nothing rather than guessing where it starts", () => {
  const unanchored = job({ kind: "interval", minutes: 30, display: "every 30m" })
  assert.equal(runsOnDay(unanchored, day(2026, 12, 5)), undefined)
})

test("a one-shot runs on its own day alone", () => {
  const once = job(
    { kind: "once", runAt: day(2026, 12, 8, 14).toISOString(), display: "once" },
    { nextRunAt: day(2026, 12, 8, 14).toISOString() },
  )
  assert.deepEqual(runsOnDay(once, day(2026, 12, 8)), { start: minute(14), count: 1 })
  assert.equal(runsOnDay(once, day(2026, 12, 9)), undefined)
})

test("an expression nothing here reads draws nothing, as its card says Hermes's own words", () => {
  const unknown = job({ kind: "cron", expr: "0 9 L * *", display: "last day of the month" })
  assert.equal(runsOnDay(unknown, day(2026, 12, 31)), undefined)
})

test("a day's runs stand in the order of the day, whatever order the routines arrived in", () => {
  // Two daily routines handed over the wrong way round: the evening one first, the morning second.
  const dusk = job(
    { kind: "cron", expr: "0 21 * * *", display: "0 21 * * *" },
    { id: "job-dusk", title: "Dusk watch" },
  )
  const dawn = job(
    { kind: "cron", expr: "0 9 * * *", display: "0 9 * * *" },
    { id: "job-dawn", title: "Dawn watch" },
  )
  assert.deepEqual(
    agendaRuns(day(2026, 12, 5), [dusk, dawn], 0, 0)[0].runs.map(({ job, slot }) => [
      job.id,
      slot.start,
    ]),
    [
      ["job-dawn", minute(9)],
      ["job-dusk", minute(21)],
    ],
    "the morning above the evening, not the order the screen happened to read them in",
  )

  // Two routines at one minute keep the order they were handed over, so the day never shuffles
  // between draws.
  const alsoNine = job(
    { kind: "cron", expr: "0 9 * * *", display: "0 9 * * *" },
    { id: "job-also-nine" },
  )
  assert.deepEqual(
    agendaRuns(day(2026, 12, 5), [dawn, alsoNine], 0, 0)[0].runs.map(({ job }) => job.id),
    ["job-dawn", "job-also-nine"],
  )
})

test("the agenda puts each routine on the days it runs, and keeps a quiet day's place", () => {
  const sundays = job({ kind: "cron", expr: "0 10 * * 0", display: "0 10 * * 0" })
  const weekdays = job(
    { kind: "cron", expr: "30 8 * * 1-5", display: "30 8 * * 1-5" },
    { id: "job-weekday", title: "Standup" },
  )
  const days = agendaRuns(day(2026, 12, 5), [sundays, weekdays], 30, 30)
  assert.equal(days.length, 61)
  // 2026-12-05 is a Saturday: neither routine runs, and the day still stands with nothing on it.
  assert.deepEqual(days[30].runs, [])
  assert.equal(days[30].key, dayKey(day(2026, 12, 5)))
  // Monday the 7th runs the weekday routine alone.
  assert.deepEqual(
    days[32].runs.map(({ job: one, slot }) => [one.id, slot.start, slot.count]),
    [["job-weekday", minute(8, 30), 1]],
  )
  // Sunday the 6th runs the Sunday routine alone.
  assert.deepEqual(
    days[31].runs.map(({ job: one, slot }) => [one.id, slot.start, slot.count]),
    [["job-agenda", minute(10), 1]],
  )
})
