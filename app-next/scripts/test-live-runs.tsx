import assert from "node:assert/strict"
import test from "node:test"

import { parseLiveRuns, sameLiveRuns, withExpected } from "@/lib/live-runs"

test("sameLiveRuns detects identical and changed live-runs snapshots", () => {
  const a = parseLiveRuns({
    sessions: { s1: "running", s2: "waiting_for_approval" },
    run_ids: { s1: "r1" },
    waiting: { s2: { kind: "approval", command: "rm -rf /tmp/x" } },
    subagents: { s1: 1 },
    waking: {},
    ended: { s3: 1000 },
  })
  const b = parseLiveRuns({
    sessions: { s1: "running", s2: "waiting_for_approval" },
    run_ids: { s1: "r1" },
    waiting: { s2: { kind: "approval", command: "rm -rf /tmp/x" } },
    subagents: { s1: 1 },
    waking: {},
    ended: { s3: 1000 },
  })
  assert.equal(sameLiveRuns(undefined, a), false)
  assert.equal(sameLiveRuns(a, b), true)

  const c = parseLiveRuns({
    sessions: { s1: "running" },
    run_ids: { s1: "r1" },
    waiting: {},
    subagents: { s1: 1 },
    waking: {},
    ended: { s3: 1000 },
  })
  assert.equal(sameLiveRuns(a, c), false)
})

test("an expected session counts running and leaves the host answer alone", () => {
  const host = parseLiveRuns({
    sessions: { s1: "running" },
    run_ids: { s1: "r1" },
    waiting: {},
    subagents: {},
    waking: {},
    ended: {},
  })
  assert.equal(
    withExpected(host, undefined),
    host,
    "no expectation leaves the host answer as it was",
  )
  assert.equal(
    withExpected(host, new Set(["s1"])),
    host,
    "a session the host already counts leaves the answer as it was",
  )
  const merged = withExpected(host, new Set(["s1", "s2"]))
  assert.equal(merged.running.has("s2"), true, "the expected session counts running")
  assert.equal(merged.running.has("s1"), true)
  assert.equal(host.running.has("s2"), false, "the host answer keeps its own running set")
  assert.equal(merged.runs.s1, "r1", "the host run id still stands")
})
