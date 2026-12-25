import assert from "node:assert/strict"
import { mkdtemp, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import test from "node:test"

import {
  actOnQueued,
  followRun,
  postRun,
  queueMessage,
  readModels,
  readQueue,
  readTranscript,
  steerQueued,
  stopRun,
} from "../../app-next/src/chat-next/api.ts"
import { foldTurns } from "../../app-next/src/chat-next/fold.ts"
import { todosOf } from "../../app-next/src/chat-next/todos.ts"

import { ClaudeAgent } from "../src/agents/claude.ts"
import { FakeAgent } from "../src/agents/fake.ts"
import { startServer } from "../src/api/serve.ts"
import { runLink } from "../src/link/link.ts"
import { HostStore } from "../src/store/host-store.ts"
import { createFakeClaudeQuery } from "./fake-claude-query.ts"

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function waitFor(fn, label, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs
  let last
  while (Date.now() < deadline) {
    last = await fn()
    if (last) return last
    await sleep(30)
  }
  throw new Error(`Timed out waiting for: ${label}`)
}

async function createRuntime(kind = "fake", extra = {}) {
  const home = await mkdtemp(path.join(os.tmpdir(), `gots-cli-t6-${kind}-`))
  const linked = await runLink({
    home,
    url: "https://box.example",
    origins: [],
    detectAgents: async () => [{ kind: "claude", path: "/usr/bin/claude", version: "2.1.346" }],
  })
  const store = await HostStore.open(home)
  let fakeClaude
  let agent
  if (kind === "claude") {
    fakeClaude = createFakeClaudeQuery({ slowDelayMs: extra.slowDelayMs ?? 100 })
    agent = new ClaudeAgent({
      queryFn: fakeClaude.queryFn,
      executablePath: "/usr/bin/claude",
    })
  } else {
    agent = new FakeAgent()
  }
  const server = await startServer({
    store,
    port: 0,
    agents: { claude: agent },
    clock: extra.clock,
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
    fakeClaude,
    agent,
    async cleanup() {
      await server.close()
      await rm(home, { recursive: true, force: true })
    },
  }
}

for (const kind of ["fake", "claude"]) {
  test(`C12 (${kind}): queue two messages, remove one, remaining auto-dispatches after run finishes`, async () => {
    const rt = await createRuntime(kind, { slowDelayMs: 80 })
    try {
      const sessionId = `gots-c12-auto-${kind}`
      const run1 = await postRun(
        rt.connection,
        { session_id: sessionId, input: [{ role: "user", content: "slow-stream" }] },
        `idem-c12-1-${kind}`,
      )

      const item1 = await queueMessage(rt.connection, sessionId, "First queued", {
        session_id: sessionId,
        input: [{ role: "user", content: "First queued" }],
      })
      const item2 = await queueMessage(rt.connection, sessionId, "Second queued", {
        session_id: sessionId,
        input: [{ role: "user", content: "Second queued" }],
      })

      const qBefore = await readQueue(rt.connection, sessionId)
      assert.equal(qBefore.paused, false)
      assert.deepEqual(
        qBefore.items.map((i) => i.text),
        ["First queued", "Second queued"],
      )

      await actOnQueued(rt.connection, sessionId, item2.id, "remove")
      const qAfterRemove = await readQueue(rt.connection, sessionId)
      assert.deepEqual(
        qAfterRemove.items.map((i) => i.id),
        [item1.id],
      )

      await followRun(rt.connection, run1, () => {})

      // Wait for queued turn to auto-dispatch and finish without any client call.
      await waitFor(async () => {
        const turns = foldTurns(await readTranscript(rt.connection, sessionId))
        return turns.length === 2 && turns[0].done && turns[1].done
      }, `auto-dispatched turn for ${kind}`)

      const turns = foldTurns(await readTranscript(rt.connection, sessionId))
      assert.equal(turns[1].user, "First queued")
      assert.equal(turns[1].done, true)
      const qDone = await readQueue(rt.connection, sessionId)
      assert.equal(qDone.items.length, 0)
    } finally {
      await rt.cleanup()
    }
  })

  test(`C12 (${kind}): steer delivers to running turn and updates transcript`, async () => {
    const rt = await createRuntime(kind, { slowDelayMs: 120 })
    try {
      const sessionId = `gots-c12-steer-${kind}`
      const run1 = await postRun(
        rt.connection,
        { session_id: sessionId, input: [{ role: "user", content: "slow-stream" }] },
        `idem-c12-steer-${kind}`,
      )
      await sleep(30)

      const item = await queueMessage(rt.connection, sessionId, "Focus on tests", {
        session_id: sessionId,
        input: [{ role: "user", content: "Focus on tests" }],
      })
      await steerQueued(rt.connection, sessionId, item.id)

      const events = []
      await followRun(rt.connection, run1, (ev) => events.push(ev))
      assert.equal(events.at(-1).event, "run.completed")
      assert.ok(
        events.at(-1).output.includes("Focus on tests"),
        `expected steered reply to reflect steer, got: ${events.at(-1).output}`,
      )

      const qAfter = await readQueue(rt.connection, sessionId)
      assert.equal(qAfter.items.length, 0)
      const rows = await readTranscript(rt.connection, sessionId)
      assert.ok(rows.some((r) => r.role === "user" && String(r.content).includes("Focus on tests")))
    } finally {
      await rt.cleanup()
    }
  })
}

test("C12 (fake): stop pauses the queue and send now promotes and unpauses", async () => {
  const rt = await createRuntime("fake")
  try {
    const sessionId = "gots-c12-pause"
    const run1 = await postRun(
      rt.connection,
      { session_id: sessionId, input: [{ role: "user", content: "slow-stream" }] },
      "idem-c12-pause-1",
    )
    const itemA = await queueMessage(rt.connection, sessionId, "Queued A", {
      session_id: sessionId,
      input: [{ role: "user", content: "Queued A" }],
    })
    const itemB = await queueMessage(rt.connection, sessionId, "Queued B", {
      session_id: sessionId,
      input: [{ role: "user", content: "Queued B" }],
    })

    await stopRun(rt.connection, run1)
    await sleep(150)

    const qPaused = await readQueue(rt.connection, sessionId)
    assert.equal(qPaused.paused, true)
    assert.deepEqual(
      qPaused.items.map((i) => i.id),
      [itemA.id, itemB.id],
    )

    // Promote B ("send now"): unpauses and runs B before A.
    await actOnQueued(rt.connection, sessionId, itemB.id, "send")
    await waitFor(async () => {
      const turns = foldTurns(await readTranscript(rt.connection, sessionId))
      return turns.length === 3 && turns.every((t) => t.done)
    }, "promoted B then A completing")

    const turns = foldTurns(await readTranscript(rt.connection, sessionId))
    assert.equal(turns[1].user, "Queued B")
    assert.equal(turns[2].user, "Queued A")
  } finally {
    await rt.cleanup()
  }
})

test("C12 (fake): steering with no active run returns 409; unread steer is requeued at front", async () => {
  const rt = await createRuntime("fake")
  try {
    const idleSession = "gots-c12-idle-steer"
    const idleItem = await queueMessage(rt.connection, idleSession, "No active run", {
      session_id: idleSession,
      input: [{ role: "user", content: "No active run" }],
    })
    const idleRes = await fetch(
      `${rt.url}/api/plugins/gots/sessions/${idleSession}/queue/${idleItem.id}/steer`,
      { method: "POST", headers: { Authorization: `Bearer ${rt.key}` } },
    )
    assert.equal(idleRes.status, 409)

    // Unread steer: agent's steer() returns false -> item returns to front of queue.
    const sessionId = "gots-c12-unread-steer"
    const run1 = await postRun(
      rt.connection,
      { session_id: sessionId, input: [{ role: "user", content: "slow-no-steer" }] },
      "idem-c12-unread",
    )
    await queueMessage(rt.connection, sessionId, "Behind steer", {
      session_id: sessionId,
      input: [{ role: "user", content: "Behind steer" }],
    })
    const steerItem = await queueMessage(rt.connection, sessionId, "Unread steer text", {
      session_id: sessionId,
      input: [{ role: "user", content: "Unread steer text" }],
    })
    await steerQueued(rt.connection, sessionId, steerItem.id)
    await followRun(rt.connection, run1, () => {})

    await waitFor(async () => {
      const turns = foldTurns(await readTranscript(rt.connection, sessionId))
      return turns.length === 3 && turns.every((t) => t.done)
    }, "unread steer requeued at front and executed before later item")

    const turns = foldTurns(await readTranscript(rt.connection, sessionId))
    assert.equal(turns[1].user, "Unread steer text")
    assert.equal(turns[2].user, "Behind steer")
  } finally {
    await rt.cleanup()
  }
})

test("models, capabilities, session title, and TodoWrite -> todo_list rows", async () => {
  const rt = await createRuntime("claude")
  try {
    // Capabilities advertise run_steer: true and keep model_options: false.
    const caps = await (
      await fetch(`${rt.url}/v1/capabilities`, {
        headers: { Authorization: `Bearer ${rt.key}` },
      })
    ).json()
    assert.equal(caps.features.run_steer, true)
    assert.equal(caps.features.model_options, false)

    // Models fallback before any warm session exists.
    const modelsBefore = await readModels(rt.connection)
    assert.equal(modelsBefore.provider, "claude")
    assert.ok(modelsBefore.providers.length >= 1)
    assert.equal(modelsBefore.providers[0].slug, "claude")
    assert.ok(modelsBefore.providers[0].models.includes("default"))

    // Run todo-check to produce a TodoWrite tool call and warm up the session.
    const sessionId = "gots-todos-claude"
    const runId = await postRun(
      rt.connection,
      {
        session_id: sessionId,
        input: [{ role: "user", content: "todo-check\nDetailed second line" }],
      },
      "idem-todos-1",
    )
    const events = []
    await followRun(rt.connection, runId, (ev) => events.push(ev))
    assert.equal(events.at(-1).event, "run.completed")

    // Session title is first non-empty line of opening message.
    const sessionInfo = await (
      await fetch(`${rt.url}/api/sessions/${sessionId}`, {
        headers: { Authorization: `Bearer ${rt.key}` },
      })
    ).json()
    assert.equal(sessionInfo.session.title, "todo-check")

    // Models now include values from warm session's supportedModels().
    const modelsWarm = await readModels(rt.connection)
    assert.ok(modelsWarm.providers[0].models.includes("opus"))

    // Transcript parses through app-next todosOf().
    const rows = await readTranscript(rt.connection, sessionId)
    const parsedTodos = todosOf(rows)
    assert.ok(parsedTodos, "expected todosOf() to parse translated todo_list row")
    assert.equal(parsedTodos.revision, 1)
    assert.equal(parsedTodos.items.length, 3)
    assert.deepEqual(parsedTodos.progress, { done: 1, total: 3 })

    // Plugin todos route returns matching payload.
    const routeTodos = await (
      await fetch(`${rt.url}/api/plugins/gots/sessions/${sessionId}/todos`, {
        headers: { Authorization: `Bearer ${rt.key}` },
      })
    ).json()
    assert.equal(routeTodos.revision, 1)
    assert.equal(routeTodos.todos.length, 3)
    assert.deepEqual(routeTodos.progress, { done: 1, total: 3 })
  } finally {
    await rt.cleanup()
  }
})
