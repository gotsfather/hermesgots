/** The phone's widget refresh log in words: how many were drawn, and the gaps Android left. */
import assert from "node:assert/strict"
import test from "node:test"

import { refreshReport, refreshSummary } from "../src/lib/widget-refresh-log.ts"

const at = (hours, minutes) => new Date(2026, 11, 24, hours, minutes).getTime()
const one = (time, outcome, more = {}) => ({
  at: time,
  title: "AI usage",
  every: 60,
  clock: true,
  outcome,
  ms: 2140,
  screenOn: false,
  ...more,
})

test("the summary counts only what was drawn and names the last of those", () => {
  assert.equal(refreshSummary([]), "None yet")
  assert.equal(refreshSummary([one(at(9, 5), "kept: took too long")]), "0 of 1 drawn")
  assert.equal(
    refreshSummary([one(at(9, 5), "drawn"), one(at(10, 5), "kept: the host can't be reached")]),
    "1 of 2 drawn, last 09:05",
  )
})

test("the report gives each widget's gap since its own refresh before", () => {
  const lines = refreshReport([
    one(at(9, 5), "drawn", { bucket: 10 }),
    one(at(9, 6), "drawn", { title: "Habits", clock: false, screenOn: true }),
    one(at(12, 5), "drawn"),
  ]).split("\n")
  assert.equal(
    lines[0],
    "2026-12-24 09:05 | AI usage | drawn | 2.1s | clock, every 60 min | screen off | bucket 10",
  )
  assert.equal(lines[1], "2026-12-24 09:06 | Habits | drawn | 2.1s | asked | screen on")
  assert.match(lines[2], /180 min since/)
})
