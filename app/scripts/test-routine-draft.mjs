/**
 * A routine's draft as a save writes it: the fields whose values differ from the job the form opened
 * with, and nothing else. The patch is the point — a field the form cannot show must never be
 * rewritten or nulled, so an edit that changed one setting sends one setting.
 *
 * The job here is Hermes's own record as `lib/hermes.ts` keeps it (`CronJob`), written out rather
 * than built, because the rule reads it as an object and this tier has no store to ask.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { draftOf, patchOf, problemOf } from "../src/lib/routine-form.ts"

/** A job with all five of the form's settings set, as `toCronJob` answers it. */
const JOB = {
  id: "job-morning",
  name: "Morning watch",
  title: "Morning watch",
  prompt: "Read the tide table.",
  skills: ["plan", "code-review"],
  deliver: "gots:main",
  schedule: { kind: "interval", minutes: 30, display: "every 30m" },
  enabled: true,
  state: "scheduled",
  failureStreak: 0,
}

test("an edit sends the one field the reader changed, and no other", () => {
  const draft = { ...draftOf(JOB), prompt: "Read the tide table and say what moved." }
  assert.deepEqual(patchOf(draft, JOB), {
    prompt: "Read the tide table and say what moved.",
  })
})

test("a draft that still says what the job says is no patch at all", () => {
  assert.deepEqual(patchOf(draftOf(JOB), JOB), {})
})

test("a stored schedule no preset rebuilds is never sent back", () => {
  const custom = {
    ...JOB,
    schedule: { kind: "cron", expr: "0 9 L * *", display: "last day of the month" },
  }
  assert.equal(draftOf(custom).schedule, "last day of the month")
  assert.deepEqual(patchOf(draftOf(custom), custom), {})
})

test("a schedule the field shows as the string a save would send is not a change", () => {
  assert.equal(draftOf(JOB).schedule, "30m")
  assert.deepEqual(patchOf({ ...draftOf(JOB), schedule: "30m" }, JOB), {})
})

test("a changed schedule is the text the field holds, trimmed", () => {
  assert.deepEqual(patchOf({ ...draftOf(JOB), schedule: "  0 7 * * * " }, JOB), {
    schedule: "0 7 * * *",
  })
})

test("a name is compared stripped, and sent stripped", () => {
  assert.deepEqual(patchOf({ ...draftOf(JOB), name: "  Morning watch " }, JOB), {})
  assert.deepEqual(patchOf({ ...draftOf(JOB), name: "  Tide watch " }, JOB), { name: "Tide watch" })
})

test("a blank name is refused, and never rides in a patch", () => {
  const blank = { ...draftOf(JOB), name: "   " }
  assert.equal(problemOf(blank), "Name the routine.")
  assert.deepEqual(patchOf(blank, JOB), {})
  assert.equal(problemOf(draftOf(JOB)), undefined, "a named draft asks for nothing")
})

test("skills are compared as a set, so their order is no change", () => {
  assert.deepEqual(patchOf({ ...draftOf(JOB), skills: ["code-review", "plan"] }, JOB), {})
  assert.deepEqual(patchOf({ ...draftOf(JOB), skills: ["plan"] }, JOB), { skills: ["plan"] })
})

test("delivery is compared as it stands", () => {
  assert.deepEqual(patchOf({ ...draftOf(JOB), deliver: "gots:main" }, JOB), {})
  assert.deepEqual(patchOf({ ...draftOf(JOB), deliver: "local" }, JOB), { deliver: "local" })
})

test("two settings changed are two fields, and only those", () => {
  const draft = { ...draftOf(JOB), deliver: "local", skills: ["code-review", "plan", "new-one"] }
  assert.deepEqual(patchOf(draft, JOB), {
    deliver: "local",
    skills: ["code-review", "plan", "new-one"],
  })
})
