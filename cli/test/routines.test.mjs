import assert from "node:assert/strict"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import test from "node:test"

import { readTranscript } from "../../app-next/src/chat-next/api.ts"
import { foldTurns } from "../../app-next/src/chat-next/fold.ts"
import { routineOf, routinesOf, runsByJob } from "../../app-next/src/lib/routine-plan.ts"

import { FakeAgent } from "../src/agents/fake.ts"
import { startServer } from "../src/api/serve.ts"
import { runLink } from "../src/link/link.ts"
import { computeNextRunAt, parseSchedule } from "../src/routines/schedule.ts"
import { HostStore } from "../src/store/host-store.ts"
import { jobsPath } from "../src/store/paths.ts"

function makeClock(startMs) {
  let nowMs = startMs
  return {
    now: () => nowMs,
    set(ms) {
      nowMs = ms
    },
    advance(ms) {
      nowMs += ms
    },
  }
}

async function createRuntime(options = {}) {
  const home = options.home ?? (await mkdtemp(path.join(os.tmpdir(), "gots-cli-t8-home-")))
  const ownsHome = !options.home
  const clock = options.clock ?? makeClock(Date.UTC(2026, 5, 1, 12, 0, 0))
  const linked = options.skipLink
    ? null
    : await runLink({
        home,
        url: "https://box.example",
        origins: [],
        detectAgents: async () => [{ kind: "claude", path: "/usr/bin/claude", version: "2.1.346" }],
      })
  const store = await HostStore.open(home)
  const keys = await store.readKeys()
  const key = linked?.defaultKey ?? keys.keys.default
  const fake = options.agent ?? new FakeAgent()
  const server = await startServer({
    store,
    port: 0,
    agents: { claude: fake },
    clock,
    routineTimezone: options.timeZone ?? "UTC",
    routineTickMs: options.routineTickMs ?? 0,
    routineApprovalTimeoutMs: options.routineApprovalTimeoutMs,
    maxRunningAgents: options.maxRunningAgents,
    afterRoutineClaim: options.afterRoutineClaim,
  })
  const url = `http://127.0.0.1:${server.port}`
  const connection = { server: `${url}/v1`, key }
  return {
    home,
    clock,
    server,
    url,
    key,
    connection,
    fake,
    async cleanup() {
      await server.close()
      if (ownsHome) await rm(home, { recursive: true, force: true })
    },
  }
}

async function apiJson(rt, route, init = {}) {
  const res = await fetch(`${rt.url}${route}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${rt.key}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers ?? {}),
    },
  })
  const body = await res.json().catch(() => null)
  return { status: res.status, body }
}

test("R1: create, list, edit (strict fields), pause, resume, run now, and delete through routineOf/routinesOf", async () => {
  const rt = await createRuntime()
  try {
    const info = await apiJson(rt, "/api/plugins/gots/info")
    assert.ok(info.body.features.includes("cron_runs"))
    assert.ok(info.body.features.includes("routine_edit"))

    const createdRes = await apiJson(rt, "/api/jobs", {
      method: "POST",
      body: JSON.stringify({
        name: "Daily digest",
        prompt: "Summarize changes",
        schedule: "0 9 * * 1-5",
        deliver: "local",
        skills: ["git"],
      }),
    })
    assert.equal(createdRes.status, 200)
    const created = routineOf(createdRes.body.job)
    assert.ok(created)
    assert.equal(created.name, "Daily digest")
    assert.equal(created.prompt, "Summarize changes")
    assert.equal(created.enabled, true)
    assert.deepEqual(created.skills, ["git"])

    // List includes created job.
    const listed = await apiJson(rt, "/api/jobs?include_disabled=true")
    assert.equal(listed.status, 200)
    const all = routinesOf(listed.body)
    assert.equal(all.length, 1)
    assert.equal(all[0].id, created.id)

    // Unknown field is refused with 400 and changes nothing.
    const badPatch = await apiJson(rt, `/api/plugins/gots/cron/jobs/${created.id}`, {
      method: "POST",
      body: JSON.stringify({ name: "Should not land", model: "evil" }),
    })
    assert.equal(badPatch.status, 400)
    const unchanged = routinesOf((await apiJson(rt, "/api/jobs?include_disabled=true")).body)[0]
    assert.equal(unchanged.name, "Daily digest")

    // Valid edit patches only sent fields.
    const editedRes = await apiJson(rt, `/api/plugins/gots/cron/jobs/${created.id}`, {
      method: "POST",
      body: JSON.stringify({ name: "Morning digest", schedule: "30m" }),
    })
    assert.equal(editedRes.status, 200)
    const edited = routineOf(editedRes.body.job)
    assert.equal(edited.name, "Morning digest")
    assert.equal(edited.prompt, "Summarize changes")
    assert.equal(edited.schedule.kind, "interval")
    assert.equal(edited.schedule.minutes, 30)

    // Pause and resume.
    const pausedRes = await apiJson(rt, `/api/jobs/${created.id}/pause`, {
      method: "POST",
      body: JSON.stringify({}),
    })
    assert.equal(pausedRes.status, 200)
    assert.equal(routineOf(pausedRes.body.job).enabled, false)
    const activeOnly = routinesOf((await apiJson(rt, "/api/jobs")).body)
    assert.equal(activeOnly.length, 0)

    const resumedRes = await apiJson(rt, `/api/jobs/${created.id}/resume`, {
      method: "POST",
      body: JSON.stringify({}),
    })
    assert.equal(resumedRes.status, 200)
    assert.equal(routineOf(resumedRes.body.job).enabled, true)

    // Run now starts a run and records history.
    const runNowRes = await apiJson(rt, `/api/jobs/${created.id}/run`, {
      method: "POST",
      body: JSON.stringify({}),
    })
    assert.equal(runNowRes.status, 200)
    await rt.server.waitForRoutines()
    const runs = runsByJob((await apiJson(rt, "/api/plugins/gots/cron/runs?per_job=10")).body)
    assert.equal(runs[created.id]?.length, 1)
    assert.equal(runs[created.id][0].status, "ok")
    assert.ok(runs[created.id][0].session)

    // Delete removes job.
    const delRes = await apiJson(rt, `/api/jobs/${created.id}`, { method: "DELETE" })
    assert.equal(delRes.status, 200)
    assert.equal(routinesOf((await apiJson(rt, "/api/jobs?include_disabled=true")).body).length, 0)
  } finally {
    await rt.cleanup()
  }
})

test("R2: due routine runs with no client connected and its run opens cleanly as a thread", async () => {
  const rt = await createRuntime()
  try {
    const createdRes = await apiJson(rt, "/api/jobs", {
      method: "POST",
      body: JSON.stringify({
        name: "Check health",
        prompt: "Report ORBIT-742 status",
        schedule: "30m",
        deliver: "local",
        skills: [],
      }),
    })
    const jobId = createdRes.body.job.id

    // Advance past due time and tick with no client connected.
    rt.clock.advance(31 * 60_000)
    await rt.server.tickRoutines()
    await rt.server.waitForRoutines()

    const runsRes = await apiJson(rt, `/api/plugins/gots/cron/runs?per_job=20&job_id=${jobId}`)
    assert.equal(runsRes.status, 200)
    const runs = runsByJob(runsRes.body)
    assert.equal(runs[jobId]?.length, 1)
    const run = runs[jobId][0]
    assert.equal(run.status, "ok")
    assert.ok(run.session)

    const rows = await readTranscript(rt.connection, run.session)
    const turns = foldTurns(rows)
    assert.equal(turns.length, 1)
    assert.equal(turns[0].done, true)
    assert.ok(JSON.stringify(turns[0]).includes("ORBIT-742"))
  } finally {
    await rt.cleanup()
  }
})

test("R3: invalid schedules return 400 and save nothing", async () => {
  const rt = await createRuntime()
  try {
    const badSchedules = ["", "not a cron", "0m", "-5m", "99 99 * * *", "2020-01-01T00:00:00Z"]
    for (const schedule of badSchedules) {
      const res = await apiJson(rt, "/api/jobs", {
        method: "POST",
        body: JSON.stringify({
          name: "Bad",
          prompt: "Hi",
          schedule,
          deliver: "local",
          skills: [],
        }),
      })
      assert.equal(res.status, 400, `expected 400 for schedule '${schedule}'`)
    }
    const all = routinesOf((await apiJson(rt, "/api/jobs?include_disabled=true")).body)
    assert.equal(all.length, 0)
  } finally {
    await rt.cleanup()
  }
})

test("R4: overlap skips, missed by 1h runs once, missed by 3h skips and advances", async () => {
  const rt = await createRuntime()
  try {
    // 1. Overlap skips while previous run is active.
    const slowRes = await apiJson(rt, "/api/jobs", {
      method: "POST",
      body: JSON.stringify({
        name: "Slow job",
        prompt: "quiet:250",
        schedule: "30m",
        deliver: "local",
        skills: [],
      }),
    })
    const slowId = slowRes.body.job.id
    rt.clock.advance(31 * 60_000)
    await rt.server.tickRoutines()
    await new Promise((r) => setTimeout(r, 80))
    // Second tick while still running must skip.
    rt.clock.advance(31 * 60_000)
    await rt.server.tickRoutines()
    const slowRunsMid = runsByJob(
      (await apiJson(rt, `/api/plugins/gots/cron/runs?per_job=10&job_id=${slowId}`)).body,
    )
    assert.equal(slowRunsMid[slowId]?.length, 1)
    await apiJson(rt, `/api/jobs/${slowId}`, { method: "DELETE" })

    // 2. Missed by 1h (< 2h window) runs once.
    const oneHourRes = await apiJson(rt, "/api/jobs", {
      method: "POST",
      body: JSON.stringify({
        name: "Missed 1h",
        prompt: "Quick check",
        schedule: "2h",
        deliver: "local",
        skills: [],
      }),
    })
    const oneHourId = oneHourRes.body.job.id
    const oneHourDue = Date.parse(oneHourRes.body.job.next_run_at)
    rt.clock.set(oneHourDue + 60 * 60_000)
    await rt.server.tickRoutines()
    await rt.server.waitForRoutines()
    const oneHourRuns = runsByJob(
      (await apiJson(rt, `/api/plugins/gots/cron/runs?per_job=10&job_id=${oneHourId}`)).body,
    )
    assert.equal(oneHourRuns[oneHourId]?.length, 1)
    assert.equal(oneHourRuns[oneHourId][0].status, "ok")

    // 3. Missed by 3h (> 2h window) skips and advances next_run_at.
    const threeHourRes = await apiJson(rt, "/api/jobs", {
      method: "POST",
      body: JSON.stringify({
        name: "Missed 3h",
        prompt: "Too late",
        schedule: "4h",
        deliver: "local",
        skills: [],
      }),
    })
    const threeHourId = threeHourRes.body.job.id
    const threeHourDue = Date.parse(threeHourRes.body.job.next_run_at)
    rt.clock.set(threeHourDue + 3 * 60 * 60_000)
    await rt.server.tickRoutines()
    await rt.server.waitForRoutines()
    const threeHourRuns = runsByJob(
      (await apiJson(rt, `/api/plugins/gots/cron/runs?per_job=10&job_id=${threeHourId}`)).body,
    )
    assert.equal(threeHourRuns[threeHourId]?.length ?? 0, 0)
    const afterSkip = routinesOf((await apiJson(rt, "/api/jobs?include_disabled=true")).body).find(
      (j) => j.id === threeHourId,
    )
    assert.ok(afterSkip.nextRunAt > rt.clock.now())
  } finally {
    await rt.cleanup()
  }
})

test("R5: restart between claim and start marks orphan claim failed and does not re-run the slot", async () => {
  const home = await mkdtemp(path.join(os.tmpdir(), "gots-cli-t8-r5-"))
  const clock = makeClock(Date.UTC(2026, 5, 1, 12, 0, 0))
  let rt1
  let rt2
  try {
    let crashNow = false
    rt1 = await createRuntime({
      home,
      clock,
      afterRoutineClaim: () => {
        if (crashNow) throw new Error("simulated crash after claim")
      },
    })
    const createdRes = await apiJson(rt1, "/api/jobs", {
      method: "POST",
      body: JSON.stringify({
        name: "Claimed job",
        prompt: "Only once per slot",
        schedule: "1h",
        deliver: "local",
        skills: [],
      }),
    })
    const jobId = createdRes.body.job.id

    crashNow = true
    clock.advance(61 * 60_000)
    await assert.rejects(() => rt1.server.tickRoutines(), /simulated crash after claim/)

    // Verify claim landed on disk before closing rt1.
    const fileBefore = JSON.parse(await readFile(jobsPath(home, "default"), "utf8"))
    assert.equal(fileBefore.runs.length, 1)
    assert.equal(fileBefore.runs[0].status, "claimed")
    await rt1.server.close()
    rt1 = null

    // Restart: orphan claim recovers as failed, and ticking again does NOT re-run the same slot.
    rt2 = await createRuntime({ home, clock, skipLink: true })
    await rt2.server.tickRoutines()
    await rt2.server.waitForRoutines()

    const runs = runsByJob(
      (await apiJson(rt2, `/api/plugins/gots/cron/runs?per_job=10&job_id=${jobId}`)).body,
    )
    assert.equal(runs[jobId]?.length, 1)
    assert.equal(runs[jobId][0].status, "failed")
    assert.match(runs[jobId][0].error ?? "", /restart/i)
  } finally {
    await rt1?.cleanup()
    await rt2?.cleanup()
    await rm(home, { recursive: true, force: true })
  }
})

test("R6: unanswered approval in a routine is auto-denied after timeout and recorded", async () => {
  let receivedChoice = null
  const approvalAgent = {
    kind: "fake",
    startTurn(request, callbacks) {
      const done = (async () => {
        await callbacks.emit({ type: "session_id", sessionId: `appr-${request.sessionId}` })
        receivedChoice = await callbacks.requestApproval({
          command: "rm -rf build",
          description: "Needs approval",
          choices: ["once", "deny"],
        })
        await callbacks.emit({
          type: "completed",
          output: `Decision was ${receivedChoice}.`,
        })
      })()
      return {
        done,
        async stop() {},
      }
    },
    async shutdown() {},
  }

  const rt = await createRuntime({
    agent: approvalAgent,
    routineApprovalTimeoutMs: 80,
  })
  try {
    const createdRes = await apiJson(rt, "/api/jobs", {
      method: "POST",
      body: JSON.stringify({
        name: "Approval timeout job",
        prompt: "Do guarded work",
        schedule: "1h",
        deliver: "local",
        skills: [],
      }),
    })
    const jobId = createdRes.body.job.id

    const runNow = await apiJson(rt, `/api/jobs/${jobId}/run`, {
      method: "POST",
      body: JSON.stringify({}),
    })
    assert.equal(runNow.status, 200)
    await rt.server.waitForRoutines()

    assert.equal(receivedChoice, "deny")
    const runs = runsByJob(
      (await apiJson(rt, `/api/plugins/gots/cron/runs?per_job=10&job_id=${jobId}`)).body,
    )
    assert.equal(runs[jobId]?.length, 1)
    assert.match(runs[jobId][0].error ?? "", /timed out|denied/i)
    const rows = await readTranscript(rt.connection, runs[jobId][0].session)
    assert.ok(rows.some((r) => /approval.*timed out|auto-denied/i.test(String(r.content ?? ""))))
  } finally {
    await rt.cleanup()
  }
})

test("R7: croner computes next runs accurately across America/New_York DST spring-forward and fall-back", () => {
  const tz = "America/New_York"

  // Spring forward 2026-03-08: 02:00 EST jumps to 03:00 EDT.
  const dailyNine = parseSchedule("0 9 * * *", Date.UTC(2026, 2, 7, 0, 0, 0), tz)
  const mar7 = computeNextRunAt(dailyNine, Date.UTC(2026, 2, 7, 12, 0, 0), tz)
  const mar8 = computeNextRunAt(dailyNine, mar7, tz)
  const mar9 = computeNextRunAt(dailyNine, mar8, tz)
  assert.equal(new Date(mar7).toISOString(), "2026-03-07T14:00:00.000Z") // 09:00 EST (UTC-5)
  assert.equal(new Date(mar8).toISOString(), "2026-03-08T13:00:00.000Z") // 09:00 EDT (UTC-4)
  assert.equal(new Date(mar9).toISOString(), "2026-03-09T13:00:00.000Z")

  // Non-existent wall time 02:30 on spring-forward day does not stall.
  const twoThirty = parseSchedule("30 2 * * *", Date.UTC(2026, 2, 7, 0, 0, 0), tz)
  const beforeGap = Date.UTC(2026, 2, 8, 6, 0, 0) // 01:00 EST
  const afterGap = computeNextRunAt(twoThirty, beforeGap, tz)
  assert.ok(afterGap > beforeGap)

  // Fall back 2026-11-01: 02:00 EDT falls back to 01:00 EST.
  const oct31 = computeNextRunAt(dailyNine, Date.UTC(2026, 9, 31, 12, 0, 0), tz)
  const nov1 = computeNextRunAt(dailyNine, oct31, tz)
  const nov2 = computeNextRunAt(dailyNine, nov1, tz)
  assert.equal(new Date(oct31).toISOString(), "2026-10-31T13:00:00.000Z") // 09:00 EDT (UTC-4)
  assert.equal(new Date(nov1).toISOString(), "2026-11-01T14:00:00.000Z") // 09:00 EST (UTC-5)
  assert.equal(new Date(nov2).toISOString(), "2026-11-02T14:00:00.000Z")

  // Repeated wall time 01:30 on fall-back day strictly advances without duplicate fire.
  const oneThirty = parseSchedule("30 1 * * *", Date.UTC(2026, 9, 31, 0, 0, 0), tz)
  const firstNov1 = computeNextRunAt(oneThirty, Date.UTC(2026, 10, 1, 4, 0, 0), tz) // 00:00 EDT
  const nextAfter = computeNextRunAt(oneThirty, firstNov1, tz)
  assert.ok(nextAfter > firstNov1)
})

test("R8: a due routine on a busy host keeps its slot and runs on a later tick", async () => {
  let releaseChat
  const chatHeld = new Promise((resolve) => {
    releaseChat = resolve
  })
  const prompts = []
  const agent = {
    kind: "fake",
    startTurn(request, callbacks) {
      prompts.push(request.prompt)
      const done = (async () => {
        await callbacks.emit({ type: "session_id", sessionId: `busy-${request.sessionId}` })
        if (request.prompt === "hold the slot") await chatHeld
        await callbacks.emit({ type: "completed", output: "ok" })
      })()
      return { done, async stop() {} }
    },
    async shutdown() {},
  }
  const rt = await createRuntime({ agent, maxRunningAgents: 1 })
  try {
    const created = await apiJson(rt, "/api/jobs", {
      method: "POST",
      body: JSON.stringify({ name: "Once", prompt: "routine work", schedule: "in 1m" }),
    })
    const jobId = created.body.job.id
    const chat = await apiJson(rt, "/v1/runs", {
      method: "POST",
      body: JSON.stringify({
        session_id: "gots-busy-chat",
        input: [{ role: "user", content: "hold the slot" }],
      }),
    })
    assert.equal(chat.status, 200)

    rt.clock.advance(61_000)
    await rt.server.tickRoutines()
    await rt.server.waitForRoutines()
    let job = (await apiJson(rt, "/api/jobs?include_disabled=true")).body.jobs.find(
      (j) => j.id === jobId,
    )
    assert.equal(job.state, "scheduled")
    assert.equal(job.enabled, true)
    assert.ok(job.next_run_at)
    assert.equal(prompts.includes("routine work"), false)

    releaseChat()
    await new Promise((resolve) => setTimeout(resolve, 50))
    rt.clock.advance(30_000)
    await rt.server.tickRoutines()
    await rt.server.waitForRoutines()
    job = (await apiJson(rt, "/api/jobs?include_disabled=true")).body.jobs.find(
      (j) => j.id === jobId,
    )
    assert.equal(prompts.includes("routine work"), true)
    assert.equal(job.last_status, "ok")
    const runs = runsByJob(
      (await apiJson(rt, `/api/plugins/gots/cron/runs?per_job=10&job_id=${jobId}`)).body,
    )
    assert.equal(runs[jobId]?.length, 1)
  } finally {
    await rt.cleanup()
  }
})

test("R9: skills reach the agent and a delivery the host can't make is refused", async () => {
  const rt = await createRuntime()
  try {
    const refused = await apiJson(rt, "/api/jobs", {
      method: "POST",
      body: JSON.stringify({ name: "Tg", prompt: "x", schedule: "1h", deliver: "telegram" }),
    })
    assert.equal(refused.status, 400)

    const created = await apiJson(rt, "/api/jobs", {
      method: "POST",
      body: JSON.stringify({
        name: "Skilled",
        prompt: "Summarise the report",
        schedule: "1h",
        deliver: "gots",
        skills: ["pdf"],
      }),
    })
    assert.equal(created.status, 200)
    // The reply stays with the routine's runs, which is what `local` says.
    assert.equal(created.body.job.deliver, "local")
    await apiJson(rt, `/api/jobs/${created.body.job.id}/run`, {
      method: "POST",
      body: JSON.stringify({}),
    })
    await rt.server.waitForRoutines()
    assert.match(rt.fake.lastRequest.prompt, /^Use this skill for this task: pdf\.\n\nSummarise/)
  } finally {
    await rt.cleanup()
  }
})
