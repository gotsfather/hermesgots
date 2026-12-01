/**
 * A cron job's schedule as the app reads it: the words the routines card draws. The pin is the
 * point — a stored interval, a stored expression, a stored one-shot and a display the module does
 * not know must read exactly as they read today, whatever the module does with them underneath.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { describeSchedule, readSchedule } from "../src/lib/schedule.ts"

test("a stored interval says how often, in the unit it counts", () => {
  assert.equal(describeSchedule({ kind: "interval", minutes: 30 }), "Every 30 minutes")
  assert.equal(describeSchedule({ kind: "interval", minutes: 60 }), "Every hour")
  assert.equal(describeSchedule({ kind: "interval", minutes: 1440 }), "Every day")
})

test("a stored expression says the common 5-field shape in words", () => {
  assert.equal(describeSchedule({ kind: "cron", expr: "0 9 * * 1-5" }), "Weekdays at 9:00 AM")
})

test("a stored one-shot says the day and the time it runs", () => {
  // The words are this device's own clock, so the instant is built in it: nine in the morning on
  // the 8th of December, this year, which is the shape `describeDate` prints without a year.
  const runAt = new Date(new Date().getFullYear(), 11, 8, 9, 0).toISOString()
  assert.equal(describeSchedule({ kind: "once", runAt }), "Once on Dec 8 at 9:00 AM")
})

test("a display the module does not know is Hermes's own text, unchanged", () => {
  assert.equal(
    describeSchedule({ kind: "cron", expr: "0 9 L * *", display: "last day of the month" }),
    "last day of the month",
  )
})

// The reading behind those words: one stored schedule, as the one thing it is. A form showing a
// stored schedule as a preset reads this, rather than parsing the same grammar a second time.

test("a stored schedule reads as one value it is", () => {
  assert.deepEqual(readSchedule({ kind: "interval", minutes: 30 }), {
    kind: "interval",
    minutes: 30,
  })
  assert.deepEqual(readSchedule({ kind: "cron", expr: "0 9 * * 1-5" }), {
    kind: "cron",
    expr: "0 9 * * 1-5",
  })
})

test("an interval Hermes wrote as words, with no kind, still reads as its minutes", () => {
  assert.deepEqual(readSchedule({ display: "every 45m" }), { kind: "interval", minutes: 45 })
})

test("a one-shot reads as the instant it runs at", () => {
  const runAt = new Date(new Date().getFullYear(), 11, 8, 9, 0).toISOString()
  assert.deepEqual(readSchedule({ kind: "once", runAt }), { kind: "once", at: Date.parse(runAt) })
})

test("a display nothing here can read reads as that display", () => {
  assert.deepEqual(
    readSchedule({ kind: "cron", expr: "0 9 L * *", display: "last day of the month" }),
    {
      kind: "display",
      text: "last day of the month",
    },
  )
})
