/** Developer's Speed test: which providers serve the same model, how a figure is written, and who leads it. */
import assert from "node:assert/strict"
import test from "node:test"

import {
  formatCost,
  formatSeconds,
  leader,
  modelKey,
  passLeader,
  rangeWords,
  sameModelElsewhere,
  sessionLine,
  stateWords,
  testTitle,
} from "../src/lib/speed-test.ts"

const menu = {
  providers: [
    {
      slug: "anthropic",
      name: "Anthropic",
      models: ["claude-sonnet-4-5-20250929", "claude-haiku-4-5"],
    },
    { slug: "openrouter", name: "OpenRouter", models: ["anthropic/claude-sonnet-4.5", "x/y"] },
    { slug: "bedrock", name: "Bedrock", models: ["anthropic.claude-haiku"] },
    { slug: "copilot", name: "Copilot", models: ["claude-sonnet-4.5:thinking"] },
  ],
}

test("a model is matched across providers however each spells it", () => {
  assert.equal(modelKey("anthropic/claude-sonnet-4.5"), "claude-sonnet-4-5")
  assert.equal(modelKey("claude-sonnet-4-5-20250929"), "claude-sonnet-4-5")
  assert.equal(modelKey("claude-sonnet-4.5:thinking"), "claude-sonnet-4-5")
  assert.equal(modelKey("gpt-5-2025-08-07"), "gpt-5")
})

test("the first pick is offered on every other provider that lists it, and never twice", () => {
  const picked = [{ provider: "openrouter", model: "anthropic/claude-sonnet-4.5" }]
  assert.deepEqual(sameModelElsewhere(menu, picked), [
    { provider: "anthropic", model: "claude-sonnet-4-5-20250929" },
    { provider: "copilot", model: "claude-sonnet-4.5:thinking" },
  ])
  const both = [...picked, { provider: "anthropic", model: "claude-sonnet-4-5-20250929" }]
  assert.deepEqual(sameModelElsewhere(menu, both), [
    { provider: "copilot", model: "claude-sonnet-4.5:thinking" },
  ])
  assert.deepEqual(sameModelElsewhere(menu, []), [])
  assert.deepEqual(sameModelElsewhere(undefined, picked), [])
})

test("seconds read at the precision the size deserves", () => {
  assert.equal(formatSeconds(0.437), "0.44 s")
  assert.equal(formatSeconds(4.21), "4.2 s")
  assert.equal(formatSeconds(42.4), "42 s")
  assert.equal(formatSeconds(192), "3 min 12 s")
  assert.equal(formatSeconds(120), "2 min")
  assert.equal(formatCost(0.0042), "$0.0042")
  assert.equal(formatCost(0.125), "$0.125")
})

const spread = (median) => ({ median, min: median, max: median, n: 1 })
const contestant = (job, rate, passed) => ({
  provider: "p",
  model: "m",
  summary: { job_s: job === undefined ? null : spread(job), tokens_per_s: spread(rate), passed },
})

test("a figure's leader is the one best median, by the figure's own direction", () => {
  const field = [contestant(30, 50, 5), contestant(20, 80, 4), contestant(undefined, 60, 5)]
  assert.equal(leader(field, "job_s", "low"), 1)
  assert.equal(leader(field, "tokens_per_s", "high"), 1)
  assert.equal(
    leader([contestant(20, 50, 1), contestant(20, 50, 1)], "job_s", "low"),
    undefined,
    "a tie leads nothing",
  )
  assert.equal(
    leader([contestant(20, 50, 1), contestant(undefined, 50, 1)], "job_s", "low"),
    undefined,
    "one value leads nothing",
  )
  assert.equal(passLeader(field), undefined, "two tie on five")
  assert.equal(passLeader([contestant(1, 1, 3), contestant(1, 1, 2)]), 0)
  assert.equal(passLeader([contestant(1, 1, 0), contestant(1, 1, 0)]), undefined)
})

test("a test and a session are put in words", () => {
  assert.equal(stateWords({ state: "running", done: 3, total: 10 }), "Running · 3 of 10")
  assert.equal(stateWords({ state: "interrupted", done: 3, total: 10 }), "Interrupted")
  assert.equal(
    sessionLine({
      n: 1,
      state: "passed",
      started_at: 100,
      ended_at: 142,
      calls: 6,
      figures: { first_token_s: 0.6, tokens_per_s: 71.2, cache: 0.64 },
    }),
    "42 s · 6 calls · 0.60 s first token · 71 tok/s · 64% cached",
  )
  assert.equal(sessionLine({ n: 2, state: "queued" }), "")
  const same = {
    contestants: [
      { provider: "anthropic", model: "a/claude" },
      { provider: "openrouter", model: "claude" },
    ],
  }
  assert.equal(testTitle(same, menu), "claude · 2 providers")
  const mixed = {
    contestants: [
      { provider: "anthropic", model: "a" },
      { provider: "openrouter", model: "b" },
    ],
  }
  assert.equal(testTitle(mixed, menu), "Anthropic, OpenRouter")
})

test("a range says its unit once where both ends share it", () => {
  const rate = (r) => `${Math.round(r)} tok/s`
  assert.equal(rangeWords({ median: 60, min: 53, max: 68, n: 5 }, rate), "53–68 tok/s")
  assert.equal(rangeWords({ median: 60, min: 49, max: 85, n: 5 }, formatSeconds), "49 s–1 min 25 s")
  assert.equal(
    rangeWords({ median: 90, min: 70, max: 85, n: 5 }, formatSeconds),
    "1 min 10 s–1 min 25 s",
  )
  assert.equal(rangeWords({ median: 60, min: 60, max: 60, n: 5 }, rate), undefined)
  assert.equal(rangeWords({ median: 60, min: 53, max: 68, n: 1 }, rate), undefined)
})
