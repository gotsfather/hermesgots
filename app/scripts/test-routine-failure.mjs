/**
 * The Routines row's dot: this device's record of what each bot last answered, and the slow pass that
 * asks every enabled bot for its jobs **alone** — no run ledger — at most once every ten minutes,
 * measured from the record's own moment.
 *
 * The pass reads through the real client (`syncJobs` over a faked HTTP boundary), so "jobs and no
 * ledger" is read off the requests the host was actually asked, not off a stand-in for them.
 */
import assert from "node:assert/strict"
import { register } from "node:module"
import test from "node:test"

import { installLocalStorage, refuseWrites } from "./local-storage.mjs"

// The record is read once, when the module is first imported, so the store it reads is installed here.
const stored = installLocalStorage()

// The record's pass reads through the app's own client, which speaks the app's aliases: a unit test
// is given the app's resolver, as `test-session-start.mjs` is.
register("./component-loader.mjs", import.meta.url)

const { ROUTINE_DOT_MS } = await import("../src/lib/freshness.ts")
const { KEY, failingIn, isStale, noteRoutineState, parseRecord, passRoutineDot, routineDotSnapshot } =
  await import("../src/lib/routine-dot.ts")

/** The moment the cases measure the pass from: one fixed clock, so no case waits on a real one. */
const T = 1_760_000_000_000

/** The answer a bot's host gives: a job of its own, failing or healthy, in Hermes's own shape. */
const job = (id, failing = false) => ({
  id,
  name: id,
  enabled: true,
  failure_streak: failing ? 2 : 0,
  last_status: failing ? "error" : "ok",
})

/** A job as the app holds it, for the reads a test hands the record directly. */
const held = (id, failing = false) => ({
  id,
  name: id,
  enabled: true,
  failureStreak: failing ? 2 : 0,
  lastStatus: failing ? "error" : "ok",
})

/** A bot as its host is asked: an address, and the key a request carries. */
const bot = (name) => ({
  id: `bot-${name}`,
  name,
  baseUrl: `http://${name}.test/v1`,
  apiKey: "test-key",
  model: "test/model",
  botId: `bot-${name}`,
  createdAt: 1,
  updatedAt: 1,
})

const BOT_A = bot("a")
const BOT_B = bot("b")

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })

/** Each bot's host, answering the jobs route alone, and every path it was asked. */
function host(jobsByHost) {
  const asked = []
  globalThis.fetch = async (input) => {
    const url = new URL(String(input))
    asked.push(url.pathname)
    if (url.pathname === "/api/jobs") return json({ jobs: jobsByHost[url.host] ?? [] })
    return json({ error: { message: `No route for ${url.pathname}` } }, 404)
  }
  return asked
}

test("a pass asks each bot for its jobs alone, and reads no ledger", async () => {
  const asked = host({
    "a.test": [job("job-a", true)],
    "b.test": [job("job-b")],
  })
  await passRoutineDot([BOT_A, BOT_B], { now: () => T })

  assert.deepEqual(asked, ["/api/jobs", "/api/jobs"], "one jobs read per bot, one at a time")
  assert.ok(
    asked.every((path) => path === "/api/jobs"),
    "no ledger route — `/plugins/gots/cron/runs` — was asked at all",
  )
  const record = routineDotSnapshot()
  assert.equal(record.at, T, "the record keeps the moment of the answer that wrote it")
  assert.equal(failingIn(record, [BOT_A.id]), true, "a failing job is recorded for its bot")
  assert.equal(failingIn(record, [BOT_B.id]), false, "and a healthy one for its own")
})

test("a second pass inside ten minutes asks nothing; one at ten minutes asks again", async () => {
  const asked = host({ "a.test": [job("job-a", true)], "b.test": [job("job-b")] })
  await passRoutineDot([BOT_A, BOT_B], { now: () => T + ROUTINE_DOT_MS - 1 })
  assert.deepEqual(asked, [], "inside the record's own pace, the pass asks nothing")

  await passRoutineDot([BOT_A, BOT_B], { now: () => T + ROUTINE_DOT_MS })
  assert.equal(asked.length, 2, "ten minutes after the record's moment, every bot is asked again")
})

test("an unanswered bot keeps the entry it had: silence is not recovery", async () => {
  noteRoutineState(BOT_A.id, [held("job-a", true)], T)
  const read = async (profile) => {
    if (profile.id === BOT_A.id) throw new Error("offline")
    return [job("job-b")]
  }
  await passRoutineDot([BOT_A, BOT_B], { read, now: () => T + ROUTINE_DOT_MS })

  const record = routineDotSnapshot()
  assert.equal(failingIn(record, [BOT_A.id]), true, "the bot the pass could not reach keeps its mark")
  assert.equal(failingIn(record, [BOT_B.id]), false, "the one that answered says what it found")
  assert.equal(record.at, T + ROUTINE_DOT_MS, "the moment moves even so: a pass has been made")
})

test("a bot's answer replaces the entry it had", async () => {
  noteRoutineState(BOT_A.id, [held("job-a", true)], T)
  assert.equal(failingIn(routineDotSnapshot(), [BOT_A.id]), true, "the failure stands before the read")

  await passRoutineDot([BOT_A], {
    read: async () => [job("job-a")],
    now: () => T + ROUTINE_DOT_MS,
  })
  assert.equal(
    failingIn(routineDotSnapshot(), [BOT_A.id]),
    false,
    "a later answer that finds nothing failing is the one that stands",
  )
})

test("a bot no longer enabled stops counting even while its entry says failing", () => {
  noteRoutineState(BOT_A.id, [held("job-a", true)], T)
  assert.equal(failingIn(routineDotSnapshot(), [BOT_A.id]), true, "the bot's own entry still says so")
  assert.equal(
    failingIn(routineDotSnapshot(), [BOT_B.id]),
    false,
    "a failing entry for a bot this device no longer enables is no dot",
  )
  assert.equal(failingIn(routineDotSnapshot(), []), false, "and no enabled bot is no dot at all")
})

test("a record this build cannot read is no entry at all, and no pass has been made", () => {
  assert.deepEqual(parseRecord(null), { at: 0, failing: {} }, "nothing stored")
  assert.deepEqual(parseRecord('{"at":'), { at: 0, failing: {} }, "a truncated record")
  assert.deepEqual(parseRecord("[1]"), { at: 0, failing: {} }, "a list is not this record")
  assert.deepEqual(
    parseRecord('{"at":12,"failing":{"bot-a":true,"bot-b":"yes"}}'),
    { at: 12, failing: { "bot-a": true } },
    "a readable entry stands while an unreadable one is no claim",
  )
  assert.equal(isStale(parseRecord(null), T), true, "a device that never asked is due a pass")
  assert.equal(isStale({ at: T, failing: {} }, T + ROUTINE_DOT_MS - 1), false)
  assert.equal(isStale({ at: T, failing: {} }, T + ROUTINE_DOT_MS), true)
})

test("storage that refuses the write still keeps the record for this session", () => {
  const restore = refuseWrites()
  try {
    noteRoutineState(BOT_B.id, [held("job-b", true)], T)
    assert.equal(failingIn(routineDotSnapshot(), [BOT_B.id]), true, "the dot holds while the app is open")
  } finally {
    restore()
    noteRoutineState(BOT_B.id, [held("job-b")], T)
  }
  assert.equal(stored.has(KEY), true, "a write that lands keeps the record on this device")
})

test("a pass writes once at its end, with every answer it got", async () => {
  noteRoutineState(BOT_A.id, [], T)
  let writes = 0
  const setItem = globalThis.localStorage.setItem
  globalThis.localStorage.setItem = (key, value) => {
    writes += 1
    setItem(key, value)
  }
  try {
    await passRoutineDot([BOT_A, BOT_B], {
      read: async (profile) =>
        profile.id === BOT_A.id ? [held("job-a", true)] : [held("job-b")],
      now: () => T + ROUTINE_DOT_MS,
    })
  } finally {
    globalThis.localStorage.setItem = setItem
  }

  assert.equal(writes, 1, "one storage write for the whole pass")
  const record = routineDotSnapshot()
  assert.equal(record.at, T + ROUTINE_DOT_MS, "and the moment of that pass")
  assert.equal(failingIn(record, [BOT_A.id]), true, "the failing bot's answer stands")
  assert.equal(failingIn(record, [BOT_B.id]), false, "and the healthy one's")
})

test("a pass that gets no answer still moves the moment, so an offline device is not due every mount", async () => {
  noteRoutineState(BOT_A.id, [held("job-a", true)], T)
  const read = async () => {
    throw new Error("offline")
  }
  await passRoutineDot([BOT_A], { read, now: () => T + ROUTINE_DOT_MS })

  const record = routineDotSnapshot()
  assert.equal(record.at, T + ROUTINE_DOT_MS, "the asking is what the pace measures")
  assert.equal(failingIn(record, [BOT_A.id]), true, "and the entry it had is kept")
})
