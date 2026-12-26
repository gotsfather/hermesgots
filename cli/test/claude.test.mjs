import assert from "node:assert/strict"
import { mkdtemp, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import test from "node:test"

import {
  followRun,
  postRun,
  readRun,
  readRunState,
  readTranscript,
  respond,
  stopRun,
} from "../../app-next/src/chat-next/api.ts"
import { foldTurns } from "../../app-next/src/chat-next/fold.ts"
import { promptFrom } from "../../app-next/src/lib/run-prompt.ts"

import { ClaudeAgent, mapPermissionMode } from "../src/agents/claude.ts"
import { startServer } from "../src/api/serve.ts"
import { runLink } from "../src/link/link.ts"
import { HostStore } from "../src/store/host-store.ts"
import { registerAgentConformanceTests } from "./conformance.mjs"
import { createFakeClaudeQuery, THREE_QUESTIONS } from "./fake-claude-query.ts"

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function waitForPrompt(connection, runId, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const prompt = await readRun(connection, runId)
    if (prompt) return prompt
    await sleep(20)
  }
  throw new Error(`Timed out waiting for prompt on run ${runId}`)
}

async function createClaudeRuntime(extra = {}) {
  const home = await mkdtemp(path.join(os.tmpdir(), "gots-cli-claude-"))
  const linked = await runLink({
    home,
    url: "https://box.example",
    origins: [],
    detectAgents: async () => [{ kind: "claude", path: "/usr/bin/claude", version: "2.1.346" }],
  })
  const store = await HostStore.open(home)
  const fake = createFakeClaudeQuery(extra.fakeOptions)
  const agent = new ClaudeAgent({
    queryFn: fake.queryFn,
    executablePath: "/usr/bin/claude",
    idleMs: extra.idleMs,
    maxLineBytes: extra.maxLineBytes,
    defaultMode: extra.defaultMode,
  })
  const server = await startServer({
    store,
    port: 0,
    agents: { claude: agent },
  })
  const url = `http://127.0.0.1:${server.port}`
  const connection = { server: `${url}/v1`, key: linked.defaultKey }
  return {
    home,
    store,
    server,
    url,
    key: linked.defaultKey,
    connection,
    fake,
    agent,
    async cleanup() {
      await server.close()
      await rm(home, { recursive: true, force: true })
    },
  }
}

registerAgentConformanceTests("claude", () => createClaudeRuntime())

test("C5 (claude): once, session (rewriting localSettings), deny, and no-suggestions approval", async () => {
  const rt = await createClaudeRuntime()
  try {
    // 1) Approve once
    const runOnce = await postRun(
      rt.connection,
      { session_id: "gots-c5-once", input: [{ role: "user", content: "approve-bash" }] },
      "idem-c5-once",
    )
    const promptOnce = await waitForPrompt(rt.connection, runOnce)
    assert.equal(promptOnce.kind, "approval")
    assert.deepEqual(promptOnce.choices, ["once", "session", "deny"])
    assert.equal(promptOnce.choices.includes("always"), false)
    await respond(rt.connection, promptOnce, "once")
    const eventsOnce = []
    await followRun(rt.connection, runOnce, (ev) => eventsOnce.push(ev))
    assert.equal(eventsOnce.at(-1).event, "run.completed")
    assert.equal(rt.fake.permissionResults[0].result.behavior, "allow")
    assert.equal(rt.fake.permissionResults[0].result.updatedPermissions, undefined)

    // 2) Approve for session — localSettings suggestions MUST be rewritten to session
    const runSession = await postRun(
      rt.connection,
      { session_id: "gots-c5-session", input: [{ role: "user", content: "approve-bash" }] },
      "idem-c5-session",
    )
    const promptSession = await waitForPrompt(rt.connection, runSession)
    assert.deepEqual(promptSession.choices, ["once", "session", "deny"])
    await respond(rt.connection, promptSession, "session")
    const eventsSession = []
    await followRun(rt.connection, runSession, (ev) => eventsSession.push(ev))
    assert.equal(eventsSession.at(-1).event, "run.completed")
    const sessResult = rt.fake.permissionResults[1].result
    assert.equal(sessResult.behavior, "allow")
    assert.ok(
      Array.isArray(sessResult.updatedPermissions) && sessResult.updatedPermissions.length === 2,
    )
    for (const perm of sessResult.updatedPermissions) {
      assert.equal(
        perm.destination,
        "session",
        `expected session destination, got ${perm.destination}`,
      )
    }

    // 3) Deny
    const runDeny = await postRun(
      rt.connection,
      { session_id: "gots-c5-deny", input: [{ role: "user", content: "approve-bash" }] },
      "idem-c5-deny",
    )
    const promptDeny = await waitForPrompt(rt.connection, runDeny)
    await respond(rt.connection, promptDeny, "deny")
    const eventsDeny = []
    await followRun(rt.connection, runDeny, (ev) => eventsDeny.push(ev))
    assert.equal(eventsDeny.at(-1).event, "run.completed")
    assert.equal(rt.fake.permissionResults[2].result.behavior, "deny")

    // 4) Tool without suggestions offers only once and deny
    const runNoSug = await postRun(
      rt.connection,
      { session_id: "gots-c5-nosug", input: [{ role: "user", content: "approve-no-suggestions" }] },
      "idem-c5-nosug",
    )
    const promptNoSug = await waitForPrompt(rt.connection, runNoSug)
    assert.deepEqual(promptNoSug.choices, ["once", "deny"])
    await respond(rt.connection, promptNoSug, "once")
    await followRun(rt.connection, runNoSug, () => {})
  } finally {
    await rt.cleanup()
  }
})

test("C6 (claude): 3-question AskUserQuestion asked sequentially, supports skip and multi-select", async () => {
  const rt = await createClaudeRuntime()
  try {
    const sessionId = "gots-c6"
    const runId = await postRun(
      rt.connection,
      { session_id: sessionId, input: [{ role: "user", content: "ask-three" }] },
      "idem-c6",
    )

    // Q1: verify runs/live count: 3 and promptFrom shape
    const q1 = await waitForPrompt(rt.connection, runId)
    assert.equal(q1.kind, "question")
    assert.equal(q1.question, THREE_QUESTIONS[0].question)
    assert.deepEqual(q1.choices, ["Red", "Blue"])
    assert.equal(q1.multiSelect, false)

    const live = await (
      await fetch(`${rt.url}/api/plugins/gots/runs/live`, {
        headers: { Authorization: `Bearer ${rt.key}` },
      })
    ).json()
    assert.deepEqual(live.waiting[sessionId], { kind: "question", count: 3 })

    // Verify raw promptFrom matches directly too
    const state1 = await readRunState(rt.connection, runId)
    const parsed1 = promptFrom(state1.clarify, runId)
    assert.equal(parsed1?.question, THREE_QUESTIONS[0].question)

    await respond(rt.connection, q1, "Red")

    // Q2: skip using empty string (app-next respond sends SKIPPED = "\u0000skipped")
    const deadline2 = Date.now() + 5000
    let q2
    while (Date.now() < deadline2) {
      const candidate = await readRun(rt.connection, runId)
      if (candidate?.promptId && candidate.promptId !== q1.promptId) {
        q2 = candidate
        break
      }
      await sleep(20)
    }
    assert.ok(q2, "timed out waiting for Q2")
    assert.equal(q2.question, THREE_QUESTIONS[1].question)
    await respond(rt.connection, q2, "")

    // Q3: multi-select answered as JSON array string
    const deadline3 = Date.now() + 5000
    let q3
    while (Date.now() < deadline3) {
      const candidate = await readRun(rt.connection, runId)
      if (candidate?.promptId && candidate.promptId !== q2.promptId) {
        q3 = candidate
        break
      }
      await sleep(20)
    }
    assert.ok(q3, "timed out waiting for Q3")
    assert.equal(q3.question, THREE_QUESTIONS[2].question)
    assert.equal(q3.multiSelect, true)
    await respond(rt.connection, q3, JSON.stringify(["Fast", "Small"]))

    const events = []
    await followRun(rt.connection, runId, (ev) => events.push(ev))
    assert.equal(events.at(-1).event, "run.completed")

    // canUseTool resolved exactly once with updatedInput.answers keyed by exact question text
    assert.equal(rt.fake.permissionResults.length, 1)
    const result = rt.fake.permissionResults[0].result
    assert.equal(result.behavior, "allow")
    assert.deepEqual(result.updatedInput.answers, {
      [THREE_QUESTIONS[0].question]: "Red",
      [THREE_QUESTIONS[2].question]: "Fast, Small",
    })
    assert.equal(THREE_QUESTIONS[1].question in result.updatedInput.answers, false)

    // Transcript contains ONE clarify tool call with Hermes { responses, outcome } result
    const turns = foldTurns(await readTranscript(rt.connection, sessionId))
    assert.equal(turns.length, 1)
    const toolCalls = turns[0].parts.filter((p) => p.kind === "tools").flatMap((p) => p.calls)
    assert.equal(toolCalls.length, 1, `expected single clarify tool call, got ${toolCalls.length}`)
    assert.equal(toolCalls[0].name, "clarify")
    const parsedResult = JSON.parse(toolCalls[0].result)
    assert.equal(parsedResult.outcome, "submitted")
    assert.equal(parsedResult.responses.length, 3)
    assert.equal(parsedResult.responses[0].status, "answered")
    assert.equal(parsedResult.responses[0].user_response, "Red")
    assert.equal(parsedResult.responses[1].status, "skipped")
    assert.equal(parsedResult.responses[1].user_response, null)
    assert.equal(parsedResult.responses[2].status, "answered")
    assert.deepEqual(parsedResult.responses[2].user_response, ["Fast", "Small"])
  } finally {
    await rt.cleanup()
  }
})

test("C7 (claude): stale generation, wrong request_id, and duplicate answer return 409", async () => {
  const rt = await createClaudeRuntime()
  try {
    const runId = await postRun(
      rt.connection,
      { session_id: "gots-c7", input: [{ role: "user", content: "approve-hold" }] },
      "idem-c7",
    )
    const prompt = await waitForPrompt(rt.connection, runId)

    const staleGen = await fetch(`${rt.url}/v1/runs/${runId}/approval`, {
      method: "POST",
      headers: { Authorization: `Bearer ${rt.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        request_id: prompt.promptId,
        execution_generation: prompt.generation + 99,
        choice: "once",
      }),
    })
    assert.equal(staleGen.status, 409)

    const wrongId = await fetch(`${rt.url}/v1/runs/${runId}/approval`, {
      method: "POST",
      headers: { Authorization: `Bearer ${rt.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        request_id: "wrong-id",
        execution_generation: prompt.generation,
        choice: "once",
      }),
    })
    assert.equal(wrongId.status, 409)

    const valid = await fetch(`${rt.url}/v1/runs/${runId}/approval`, {
      method: "POST",
      headers: { Authorization: `Bearer ${rt.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        request_id: prompt.promptId,
        execution_generation: prompt.generation,
        choice: "once",
      }),
    })
    assert.equal(valid.status, 200)

    const duplicate = await fetch(`${rt.url}/v1/runs/${runId}/approval`, {
      method: "POST",
      headers: { Authorization: `Bearer ${rt.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        request_id: prompt.promptId,
        execution_generation: prompt.generation,
        choice: "deny",
      }),
    })
    assert.equal(duplicate.status, 409)

    await followRun(rt.connection, runId, () => {})
    assert.equal(rt.fake.permissionResults.length, 1)
    assert.equal(rt.fake.permissionResults[0].result.behavior, "allow")
  } finally {
    await rt.cleanup()
  }
})

test("C10 (claude): missing binary, signed-out, crash, malformed, and oversized fail cleanly and unlock session", async () => {
  const cases = [
    ["err-enoent", /not found|install/i],
    ["err-signed-out", /sign in|log in|login/i],
    ["err-crash", /exited|crash/i],
    ["err-malformed", /unexpected|malformed/i],
    ["err-oversized", /size|exceeded|large/i],
  ]

  for (const [promptText, pattern] of cases) {
    const rt = await createClaudeRuntime({
      maxLineBytes: 512,
      fakeOptions: { oversizedBytes: 1024 },
    })
    try {
      const sessionId = `gots-c10-${promptText}`
      const runId = await postRun(
        rt.connection,
        { session_id: sessionId, input: [{ role: "user", content: promptText }] },
        `idem-${promptText}`,
      )
      const events = []
      await followRun(rt.connection, runId, (ev) => events.push(ev))
      const terminal = events.at(-1)
      assert.equal(terminal.event, "run.failed", `${promptText} expected run.failed`)
      assert.match(String(terminal.error ?? ""), pattern, `${promptText}: ${terminal.error}`)

      const turns = foldTurns(await readTranscript(rt.connection, sessionId))
      assert.equal(turns.length, 1)
      assert.equal(turns[0].done, true)
      assert.ok(turns[0].failed, `${promptText} expected failed_turn row`)

      // Session must be unlocked so a subsequent normal turn succeeds.
      const runNext = await postRun(
        rt.connection,
        { session_id: sessionId, input: [{ role: "user", content: "Recover after error." }] },
        `idem-${promptText}-ok`,
      )
      const eventsNext = []
      await followRun(rt.connection, runNext, (ev) => eventsNext.push(ev))
      assert.equal(eventsNext.at(-1).event, "run.completed")
    } finally {
      await rt.cleanup()
    }
  }
})

test("Task 1 regressions: tool preview, summed cache tokens, suppressed [ede_diagnostic], mode mapping, and warm pool", async () => {
  // Mode mapping never emits bypassPermissions or manual.
  assert.equal(mapPermissionMode("default"), "default")
  assert.equal(mapPermissionMode("plan"), "plan")
  assert.equal(mapPermissionMode("accept_edits"), "acceptEdits")
  assert.equal(mapPermissionMode("auto"), "auto")

  const rt = await createClaudeRuntime({ idleMs: 80 })
  try {
    // 1) Real tool preview (not "{}") + summed input tokens + warm session reuse
    const sessionId = "gots-reg-1"
    const run1 = await postRun(
      rt.connection,
      { session_id: sessionId, input: [{ role: "user", content: "Remember ORBIT-742." }] },
      "idem-reg-1",
    )
    const events1 = []
    await followRun(rt.connection, run1, (ev) => events1.push(ev))
    const toolStarted = events1.find((e) => e.event === "tool.started")
    assert.equal(toolStarted.preview, "echo ok")
    assert.equal(events1.at(-1).usage.input_tokens, 4 + 12437 + 30120)
    assert.equal(events1.at(-1).usage.output_tokens, 19)

    // 2) Rapid second turn reuses warm query channel (calls.length stays 1)
    const run2 = await postRun(
      rt.connection,
      { session_id: sessionId, input: [{ role: "user", content: "What exact codeword?" }] },
      "idem-reg-2",
    )
    const events2 = []
    await followRun(rt.connection, run2, (ev) => events2.push(ev))
    assert.equal(events2.at(-1).output, "ORBIT-742")
    assert.equal(rt.fake.calls.length, 1)

    // 3) Wait past idleMs; third turn spawns a new query with resume set and still recalls ORBIT-742
    await sleep(160)
    const run3 = await postRun(
      rt.connection,
      { session_id: sessionId, input: [{ role: "user", content: "What exact codeword again?" }] },
      "idem-reg-3",
    )
    const events3 = []
    await followRun(rt.connection, run3, (ev) => events3.push(ev))
    assert.equal(events3.at(-1).output, "ORBIT-742")
    assert.equal(rt.fake.calls.length, 2)
    assert.ok(rt.fake.calls[1].resume, "expected cold turn after idleMs to pass resume")

    // 4) Stop suppresses [ede_diagnostic] and emits run.cancelled with no error
    const runStop = await postRun(
      rt.connection,
      { session_id: "gots-reg-stop", input: [{ role: "user", content: "wait-interrupt" }] },
      "idem-reg-stop",
    )
    await sleep(40)
    await stopRun(rt.connection, runStop)
    const stopEvents = []
    await followRun(rt.connection, runStop, (ev) => stopEvents.push(ev))
    const stopEnd = stopEvents.at(-1)
    assert.equal(stopEnd.event, "run.cancelled")
    assert.equal(stopEnd.error, undefined)
  } finally {
    await rt.cleanup()
  }

  // 5) Account refusing auto mode fails clearly instead of silently switching to default
  const rtAuto = await createClaudeRuntime({
    defaultMode: "auto",
    fakeOptions: { autoModeRefusal: "downgrade" },
  })
  try {
    const runAuto = await postRun(
      rtAuto.connection,
      { session_id: "gots-reg-auto", input: [{ role: "user", content: "hi" }] },
      "idem-reg-auto",
    )
    const eventsAuto = []
    await followRun(rtAuto.connection, runAuto, (ev) => eventsAuto.push(ev))
    const endAuto = eventsAuto.at(-1)
    assert.equal(endAuto.event, "run.failed")
    assert.match(String(endAuto.error ?? ""), /auto mode/i)
  } finally {
    await rtAuto.cleanup()
  }
})

test("PR #551 review fixes: is_error success result, parallel approvals, message_start dedup, child_pid, sync query throw, and oversized tool_result", async () => {
  // 1) SDKResultSuccess with is_error: true carrying message in result (no errors array).
  const rt1 = await createClaudeRuntime()
  try {
    const runId = await postRun(
      rt1.connection,
      { session_id: "gots-551-err", input: [{ role: "user", content: "err-signed-out-success" }] },
      "idem-551-err",
    )
    const events = []
    await followRun(rt1.connection, runId, (ev) => events.push(ev))
    assert.equal(events.at(-1).event, "run.failed")
    assert.match(String(events.at(-1).error ?? ""), /not signed in/i)
  } finally {
    await rt1.cleanup()
  }

  // 2) Parallel tool approvals both appear in pending_controls and complete when both answered.
  const rt2 = await createClaudeRuntime()
  try {
    const runId = await postRun(
      rt2.connection,
      { session_id: "gots-551-pa", input: [{ role: "user", content: "two-approvals" }] },
      "idem-551-pa",
    )
    let snap
    for (let i = 0; i < 40; i++) {
      snap = await readRunState(rt2.connection, runId)
      if (snap.pending_controls.length === 2) break
      await sleep(25)
    }
    assert.equal(snap.pending_controls.length, 2)
    for (const ctrl of snap.pending_controls) {
      const res = await fetch(`${rt2.url}/v1/runs/${runId}/approval`, {
        method: "POST",
        headers: { Authorization: `Bearer ${rt2.key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          request_id: ctrl.prompt_id,
          execution_generation: ctrl.execution_generation,
          choice: "once",
        }),
      })
      assert.equal(res.status, 200)
    }
    const events = []
    await followRun(rt2.connection, runId, (ev) => events.push(ev))
    assert.equal(events.at(-1).event, "run.completed")
    assert.equal(events.at(-1).output, "allow,allow")
  } finally {
    await rt2.cleanup()
  }

  // 3) Duplicate-text dedup uses stream_event message_start.message.id without api_message_id.
  const rt3 = await createClaudeRuntime()
  try {
    const runId = await postRun(
      rt3.connection,
      {
        session_id: "gots-551-dedup",
        input: [{ role: "user", content: "stream-message-start-dedup" }],
      },
      "idem-551-dedup",
    )
    const events = []
    await followRun(rt3.connection, runId, (ev) => events.push(ev))
    assert.equal(events.at(-1).event, "run.completed")
    assert.equal(events.at(-1).output, "Hello")
  } finally {
    await rt3.cleanup()
  }

  // 4) Oversized tool_result enforces maxLineBytes and does not persist the oversized row.
  const rt4 = await createClaudeRuntime({
    maxLineBytes: 512,
    fakeOptions: { oversizedBytes: 1024 },
  })
  try {
    const runId = await postRun(
      rt4.connection,
      {
        session_id: "gots-551-toolbig",
        input: [{ role: "user", content: "err-oversized-tool-result" }],
      },
      "idem-551-toolbig",
    )
    const events = []
    await followRun(rt4.connection, runId, (ev) => events.push(ev))
    assert.equal(events.at(-1).event, "run.failed")
    assert.match(String(events.at(-1).error ?? ""), /maximum allowed size/i)
    const rows = await readTranscript(rt4.connection, "gots-551-toolbig")
    assert.ok(!rows.some((r) => r.role === "tool" && String(r.content).length >= 1024))
  } finally {
    await rt4.cleanup()
  }

  // 5) spawnClaudeCodeProcess emits real child_pid so RunMeta records childPid & childPidStart.
  const rt5 = await createClaudeRuntime()
  try {
    const runId = await postRun(
      rt5.connection,
      { session_id: "gots-551-pid", input: [{ role: "user", content: "spawn-child" }] },
      "idem-551-pid",
    )
    let sawPid = false
    const { readFile } = await import("node:fs/promises")
    for (let i = 0; i < 30; i++) {
      try {
        const meta = JSON.parse(
          await readFile(
            path.join(rt5.home, "profiles", "default", "runs", runId, "meta.json"),
            "utf8",
          ),
        )
        if (meta.childPid && meta.childPidStart) {
          sawPid = true
          break
        }
      } catch {
        // Retry until meta exists.
      }
      await sleep(15)
    }
    await followRun(rt5.connection, runId, () => {})
    assert.equal(sawPid, true, "expected ClaudeAgent to emit child_pid and record childPidStart")
  } finally {
    await rt5.cleanup()
  }

  // 6) Sync query() throw is returned via handle.done as classified failed event, not thrown.
  const { ClaudeAgent } = await import("../src/agents/claude.ts")
  const throwingAgent = new ClaudeAgent({
    queryFn: () => {
      throw new Error("Claude Code executable not found")
    },
  })
  const emitted = []
  const handle = throwingAgent.startTurn(
    { profile: "default", sessionId: "s-sync", runId: "r-sync", cwd: os.tmpdir(), prompt: "hi" },
    {
      emit: async (ev) => {
        emitted.push(ev)
      },
      requestApproval: async () => "deny",
      requestClarify: async () => null,
      isStopping: () => false,
    },
  )
  await handle.done
  assert.equal(emitted.at(-1)?.type, "failed")
  assert.match(String(emitted.at(-1)?.error ?? ""), /executable not found/i)
})
