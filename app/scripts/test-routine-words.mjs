/**
 * The words a routine's times are said in (ADR 0242): the next run as a day and a clock over how far
 * off it is, how long ago it last ran, and how long a run took.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { agoWords, dayWords, durationWords, untilWords } from "../src/lib/routine-words.ts"

const MIN = 60_000
const at = (days, hour, minute = 0) => {
  const day = new Date(2026, 11, 9, 12, 0)
  day.setDate(day.getDate() + days)
  day.setHours(hour, minute, 0, 0)
  return day.getTime()
}
const NOW = at(0, 18, 10)

test("how far off a run is: minutes, then hours, then days, never zero", () => {
  assert.equal(untilWords(NOW + 20_000, NOW), "in 1 min")
  assert.equal(untilWords(NOW + 40 * MIN, NOW), "in 40 min")
  assert.equal(untilWords(NOW + 15 * 60 * MIN, NOW), "in 15 hr")
  assert.equal(untilWords(NOW + 26 * 60 * MIN, NOW), "in 1 day")
  assert.equal(untilWords(NOW + 3 * 24 * 60 * MIN, NOW), "in 3 days")
})

test("how long ago a run was", () => {
  assert.equal(agoWords(NOW - 5 * MIN, NOW), "5 min ago")
  assert.equal(agoWords(NOW - 9 * 24 * 60 * MIN, NOW), "9 days ago")
})

test("a day is Today, Yesterday or Tomorrow by the device's own midnight, else its date", () => {
  assert.equal(dayWords(at(0, 7, 30), NOW), "Today")
  assert.equal(dayWords(at(1, 7, 30), NOW), "Tomorrow")
  assert.equal(dayWords(at(-1, 23, 59), NOW), "Yesterday")
  assert.notEqual(dayWords(at(-3, 9), NOW), "Yesterday", "an older day names its date")
})

test("how long a run took: seconds, then minutes and seconds", () => {
  assert.equal(durationWords(47_400), "47s")
  assert.equal(durationWords(212_000), "3m 32s")
})
