/**
 * How hard a bot thinks, as the composer offers it: the ladder a reader picks from, the level a
 * stored value reads back as, and the run body that carries it — one rule, so the chip, the run the
 * driver starts and the host agree about what a level means.
 */
import assert from "node:assert/strict"
import test from "node:test"

import {
  DEFAULT_THINKING,
  THINKING_LADDER,
  THINKING_LEVELS,
  THINKING_NOTES,
  THINKING_WORDS,
  effortOf,
  thinkingBody,
  thinkingOf,
} from "../src/lib/thinking-level.ts"

test("the ladder is Hermes's own, weakest first, under the bot's own level", () => {
  assert.deepEqual(THINKING_LADDER, [
    "none",
    "minimal",
    "low",
    "medium",
    "high",
    "xhigh",
    "max",
    "ultra",
  ])
  assert.deepEqual(THINKING_LEVELS, ["default", ...THINKING_LADDER])
})

test("every level has a word and a line, and a value off the ladder reads as the bot's own", () => {
  for (const level of THINKING_LEVELS) {
    assert.ok(THINKING_WORDS[level], `${level} has a word`)
    assert.ok(THINKING_NOTES[level], `${level} has a line`)
  }
  assert.equal(thinkingOf("high"), "high")
  assert.equal(thinkingOf(undefined), DEFAULT_THINKING)
  assert.equal(thinkingOf(""), DEFAULT_THINKING)
  assert.equal(thinkingOf("deeper"), DEFAULT_THINKING, "a word that names nothing")
  assert.equal(thinkingOf(7), DEFAULT_THINKING)
})

test("the bot's own level names no effort, and every other one names itself", () => {
  assert.equal(effortOf("default"), undefined)
  assert.equal(effortOf("none"), "none", "off is a level the host takes, not an absence")
  assert.equal(effortOf("ultra"), "ultra")
})

test("a run body carries the level as model_options, and nothing at all for the bot's own", () => {
  assert.deepEqual(thinkingBody("high"), { model_options: { reasoning_effort: "high" } })
  assert.deepEqual(thinkingBody("none"), { model_options: { reasoning_effort: "none" } })
  assert.deepEqual(thinkingBody("default"), {}, "a run that names no level is the body it was")
  assert.deepEqual(thinkingBody(undefined), {}, "a device that never picked one sends nothing")
  assert.deepEqual(thinkingBody("nonsense"), {}, "a value off the ladder sends nothing")
})
