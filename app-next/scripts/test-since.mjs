/**
 * A message's age as the row under it says it: one letter of unit from a minute up, and never a
 * negative age for a clock that runs ahead of the moment it is measuring.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { sinceWords } from "../src/lib/since.ts"

const NOW = Date.UTC(2026, 11, 19, 12, 0, 0)
const ago = (ms) => sinceWords(NOW - ms, NOW)

test("a message written a moment ago reads now", () => {
  assert.equal(ago(0), "now")
  assert.equal(ago(1_000), "now")
  assert.equal(ago(59_000), "now")
})

test("minutes, hours and days each carry one letter of unit", () => {
  assert.equal(ago(60_000), "1m ago")
  assert.equal(ago(5 * 60_000), "5m ago")
  assert.equal(ago(59 * 60_000), "59m ago")
  assert.equal(ago(60 * 60_000), "1h ago")
  assert.equal(ago(3 * 60 * 60_000), "3h ago")
  assert.equal(ago(23 * 60 * 60_000), "23h ago")
  assert.equal(ago(24 * 60 * 60_000), "1d ago")
  assert.equal(ago(20 * 24 * 60 * 60_000), "20d ago")
})

test("a moment ahead of the clock reads now, never a negative age", () => {
  assert.equal(sinceWords(NOW + 5 * 60_000, NOW), "now")
})
