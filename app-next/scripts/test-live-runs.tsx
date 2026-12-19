import assert from "node:assert/strict"
import test from "node:test"

import { parseLiveRuns, sameLiveRuns } from "@/lib/live-runs"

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
