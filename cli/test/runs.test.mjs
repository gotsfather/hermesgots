import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

import {
  HostRefused,
  followRun,
  postRun,
  readLiveWork,
  readPage,
  readRunState,
  readTranscript,
  stopRun,
  supportsModelOptions,
} from "../../app-next/src/chat-next/api.ts"
import { foldTurns } from "../../app-next/src/chat-next/fold.ts"

import { FakeAgent } from "../src/agents/fake.ts"
import { startServer } from "../src/api/serve.ts"
import { runLink } from "../src/link/link.ts"
import { DEFAULT_KEEPALIVE_MS, EVENT_RETENTION_MS } from "../src/model/runs.ts"
import { HostStore } from "../src/store/host-store.ts"
import { registerAgentConformanceTests } from "./conformance.mjs"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const CLI_MAIN = path.resolve(__dirname, "../src/main.ts")

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function isPidAlive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    return err?.code === "EPERM"
  }
}

async function waitPidDead(pid, timeoutMs = 4000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (!isPidAlive(pid)) return true
    await sleep(50)
  }
  return !isPidAlive(pid)
}

async function createFakeRuntime(extra = {}) {
  const home = await mkdtemp(path.join(os.tmpdir(), "gots-cli-runs-"))
  const linked = await runLink({
    home,
    url: "https://box.example",
    origins: [],
    detectAgents: async () => [
      { kind: "claude", path: "/usr/bin/claude", version: "2.1.346" },
      { kind: "codex", path: "/usr/bin/codex", version: "0.160.0" },
    ],
  })
  const store = await HostStore.open(home)
  const keys = (await store.readKeys()).keys
  const fake = new FakeAgent()
  const server = await startServer({
    store,
    port: 0,
    agents: { claude: fake, codex: fake },
    keepaliveMs: extra.keepaliveMs,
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
    codexKey: keys.codex,
    connection,
    fake,
    async cleanup() {
      await server.close()
      await rm(home, { recursive: true, force: true })
    },
  }
}

registerAgentConformanceTests("fake", () => createFakeRuntime())

async function spawnCliServer(home, port = 0) {
  const proc = spawn(
    process.execPath,
    ["--experimental-strip-types", CLI_MAIN, "serve", "--port", String(port)],
    {
      env: { ...process.env, GOTS_HOME: home, GOTS_FAKE_AGENTS: "1" },
      stdio: ["ignore", "pipe", "pipe"],
    },
  )
  let stderr = ""
  proc.stderr.setEncoding("utf8")
  proc.stderr.on("data", (chunk) => (stderr += chunk))
  const actualPort = await new Promise((resolve, reject) => {
    let out = ""
    const timer = setTimeout(
      () => reject(new Error(`Server start timeout. stderr=${stderr}`)),
      10_000,
    )
    proc.stdout.setEncoding("utf8")
    proc.stdout.on("data", (chunk) => {
      out += chunk
      const match = /listening on http:\/\/127\.0\.0\.1:(\d+)/.exec(out)
      if (match) {
        clearTimeout(timer)
        resolve(Number(match[1]))
      }
    })
    proc.once("exit", (code, sig) => {
      clearTimeout(timer)
      reject(new Error(`CLI exited early (code=${code}, sig=${sig}). stderr=${stderr}`))
    })
  })
  return { proc, port: actualPort, url: `http://127.0.0.1:${actualPort}` }
}

async function readSpawnedChildPid(home, runId, timeoutMs = 5000) {
  const metaPath = path.join(home, "profiles", "default", "runs", runId, "meta.json")
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const meta = JSON.parse(await readFile(metaPath, "utf8"))
      if (typeof meta.childPid === "number" && meta.childPid > 0) return meta.childPid
    } catch {
      // Wait until persisted.
    }
    await sleep(40)
  }
  throw new Error(`Timed out waiting for childPid on run ${runId}`)
}

test("C8: stop ends the run and leaves no child process behind", async () => {
  const home = await mkdtemp(path.join(os.tmpdir(), "gots-cli-c8-"))
  let srv
  try {
    const linked = await runLink({
      home,
      url: "https://box.example",
      origins: [],
      detectAgents: async () => [{ kind: "claude", path: "/usr/bin/claude", version: "2.1.346" }],
    })
    srv = await spawnCliServer(home, 0)
    const connection = { server: `${srv.url}/v1`, key: linked.defaultKey }

    const runId = await postRun(
      connection,
      { session_id: "gots-c8", input: [{ role: "user", content: "spawn-slow" }] },
      "idem-c8",
    )
    const childPid = await readSpawnedChildPid(home, runId)
    assert.equal(isPidAlive(childPid), true, "expected spawned child process to be running")

    await stopRun(connection, runId)
    const state = await readRunState(connection, runId)
    assert.equal(state.status, "cancelled")
    assert.equal(await waitPidDead(childPid, 3000), true, `child PID ${childPid} survived /stop`)
  } finally {
    srv?.proc.kill("SIGTERM")
    await sleep(200)
    await rm(home, { recursive: true, force: true })
  }
})

test("C9: duplicate Idempotency-Key returns same run; busy session gets 409", async () => {
  const rt = await createFakeRuntime()
  try {
    const sessionId = "gots-c9"
    const body = { session_id: sessionId, input: [{ role: "user", content: "slow-stream" }] }
    const run1 = await postRun(rt.connection, body, "idem-same-key")
    const run2 = await postRun(rt.connection, body, "idem-same-key")
    assert.equal(run2, run1)

    await assert.rejects(
      () => postRun(rt.connection, body, "idem-different-key"),
      (err) => err instanceof HostRefused,
    )

    await followRun(rt.connection, run1, () => {})
  } finally {
    await rt.cleanup()
  }
})

test("C11: service killed mid-turn marks run interrupted, kills orphan child, and next turn works", async () => {
  const home = await mkdtemp(path.join(os.tmpdir(), "gots-cli-c11-"))
  let srv1
  let srv2
  try {
    const linked = await runLink({
      home,
      url: "https://box.example",
      origins: [],
      detectAgents: async () => [{ kind: "claude", path: "/usr/bin/claude", version: "2.1.346" }],
    })
    srv1 = await spawnCliServer(home, 0)
    const port = srv1.port
    const connection = { server: `${srv1.url}/v1`, key: linked.defaultKey }

    const run1 = await postRun(
      connection,
      { session_id: "gots-c11", input: [{ role: "user", content: "spawn-slow" }] },
      "idem-c11-1",
    )
    const childPid = await readSpawnedChildPid(home, run1)
    assert.equal(isPidAlive(childPid), true)

    // Hard-kill the service process mid-turn (simulating power loss / crash).
    srv1.proc.kill("SIGKILL")
    await new Promise((resolve) => srv1.proc.once("exit", resolve))
    srv1 = undefined

    // Restart on the same GOTS_HOME and port.
    srv2 = await spawnCliServer(home, port)
    const state1 = await readRunState(connection, run1)
    assert.equal(state1.status, "interrupted")
    assert.equal(
      await waitPidDead(childPid, 3000),
      true,
      `orphan child PID ${childPid} survived restart`,
    )

    const replay = []
    await followRun(connection, run1, (ev) => replay.push(ev))
    assert.equal(replay.at(-1).event, "run.interrupted")

    const turnsAfterCrash = foldTurns(await readTranscript(connection, "gots-c11"))
    assert.equal(turnsAfterCrash.length, 1)
    assert.equal(turnsAfterCrash[0].done, true)

    // Next turn on same session succeeds cleanly.
    const run2 = await postRun(
      connection,
      { session_id: "gots-c11", input: [{ role: "user", content: "Follow-up after crash." }] },
      "idem-c11-2",
    )
    const events2 = []
    await followRun(connection, run2, (ev) => events2.push(ev))
    assert.equal(events2.at(-1).event, "run.completed")
  } finally {
    srv1?.proc.kill("SIGKILL")
    srv2?.proc.kill("SIGTERM")
    await sleep(200)
    await rm(home, { recursive: true, force: true })
  }
})

test("C13: keepalives arrive every 10s by default and prevent idle timeout while agent is quiet", async () => {
  assert.equal(DEFAULT_KEEPALIVE_MS, 10_000)
  // Scale 10s keepalive / 30s idle / 35s quiet down by 100x to 100ms / 250ms / 350ms.
  const rt = await createFakeRuntime({ keepaliveMs: 100 })
  try {
    const runId = await postRun(
      rt.connection,
      { session_id: "gots-c13", input: [{ role: "user", content: "quiet:350" }] },
      "idem-c13",
    )

    // Also count raw `: keepalive` comment lines from the SSE body.
    const rawRes = await fetch(`${rt.url}/v1/runs/${runId}/events?last_seq=-1`, {
      headers: { Authorization: `Bearer ${rt.key}` },
    })
    const rawText = await rawRes.text()
    const keepaliveCount = rawText.split("\n").filter((l) => l.startsWith(": keepalive")).length
    assert.ok(keepaliveCount >= 2, `expected >= 2 keepalives, got ${keepaliveCount}`)

    // Drive a second quiet run through app-next's followRun with idleMs=250 (< quiet 350ms).
    const runId2 = await postRun(
      rt.connection,
      { session_id: "gots-c13-b", input: [{ role: "user", content: "quiet:350" }] },
      "idem-c13-b",
    )
    const events = []
    await followRun(rt.connection, runId2, (ev) => events.push(ev), undefined, 250)
    assert.equal(events.at(-1).event, "run.completed")
  } finally {
    await rt.cleanup()
  }
})

test("C14: attachments are refused clearly on /v1/runs and plugin upload route", async () => {
  const rt = await createFakeRuntime()
  try {
    const cases = [
      {
        session_id: "gots-c14",
        input: [
          {
            role: "user",
            content: [
              { type: "text", text: "look" },
              { type: "image_url", image_url: { url: "data:image/png;base64,AAAA" } },
            ],
          },
        ],
      },
      {
        session_id: "gots-c14",
        input: [{ role: "user", content: [{ type: "input_file", file_id: "f1" }] }],
      },
      {
        session_id: "gots-c14",
        input: [
          {
            role: "user",
            content: 'Read this\n<attachment name="doc.pdf" type="application/pdf" size="10" />',
          },
        ],
      },
    ]

    for (const body of cases) {
      const res = await fetch(`${rt.url}/v1/runs`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${rt.key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      })
      assert.equal(res.status, 400)
      const json = await res.json()
      assert.equal(json.error.code, "unsupported_attachments")
    }

    const uploadRes = await fetch(`${rt.url}/api/plugins/gots/sessions/gots-c14/attachments`, {
      method: "POST",
      headers: { Authorization: `Bearer ${rt.key}`, "Content-Type": "application/octet-stream" },
      body: "bytes",
    })
    assert.equal(uploadRes.status, 400)
    assert.equal((await uploadRes.json()).error.code, "unsupported_attachments")
  } finally {
    await rt.cleanup()
  }
})

test("capabilities, session metadata, pagination, chat cwd, instructions ignored, isolation, and 24h pruning", async () => {
  let nowMs = 1_700_000_000_000
  const rt = await createFakeRuntime({ clock: { now: () => nowMs } })
  try {
    // Capabilities via app-next helper + raw check.
    assert.equal(await supportsModelOptions(rt.connection), false)
    const caps = await (
      await fetch(`${rt.url}/v1/capabilities`, {
        headers: { Authorization: `Bearer ${rt.key}` },
      })
    ).json()
    assert.equal(caps.features.run_submission, true)
    assert.equal(caps.features.run_events_sse, true)

    // Unknown session returns [] via readPage (404 session_not_found).
    assert.deepEqual(await readPage(rt.connection, "missing-session", 0), [])

    // Start a turn with instructions (must be ignored) and check cwd is under chats/<session>/.
    const run1 = await postRun(
      rt.connection,
      {
        session_id: "gots-meta",
        input: [{ role: "user", content: "First line title here\nSecond line details" }],
        instructions: "HERMES_TODO_HINT",
      },
      "idem-meta-1",
    )
    await followRun(rt.connection, run1, () => {})
    assert.equal(rt.fake.lastRequest.instructions, undefined)
    assert.ok(rt.fake.lastRequest.cwd.startsWith(path.join(rt.home, "chats") + path.sep))

    const sessionInfo = await (
      await fetch(`${rt.url}/api/sessions/gots-meta`, {
        headers: { Authorization: `Bearer ${rt.key}` },
      })
    ).json()
    assert.equal(sessionInfo.session.title, "First line title here")

    // Multi-page pagination with limit=2 via readTranscript.
    const allRows = await readTranscript(rt.connection, "gots-meta", undefined, false, 2)
    assert.ok(allRows.length >= 4)
    for (let i = 1; i < allRows.length; i++) {
      assert.ok(allRows[i].id > allRows[i - 1].id)
    }

    // Per-profile isolation: Claude key gets 401 with CORS on Codex runs.
    const cross = await fetch(`${rt.url}/p/codex/v1/runs/${run1}`, {
      headers: {
        Origin: "https://app.hermesgots.dev",
        Authorization: `Bearer ${rt.key}`,
      },
    })
    assert.equal(cross.status, 401)
    assert.equal(cross.headers.get("access-control-allow-origin"), "https://app.hermesgots.dev")

    // Advance clock past 24h and run pruning via supervisor.
    const eventsPath = path.join(rt.home, "profiles", "default", "runs", run1, "events.jsonl")
    assert.ok((await readFile(eventsPath, "utf8")).length > 0)
    nowMs += EVENT_RETENTION_MS + 1000
    await rt.server.pruneOldEvents()
    await assert.rejects(() => readFile(eventsPath, "utf8"))

    // CORS headers on SSE stream itself.
    const run2 = await postRun(
      rt.connection,
      { session_id: "gots-cors-sse", input: [{ role: "user", content: "hi" }] },
      "idem-cors-sse",
    )
    const sseRes = await fetch(`${rt.url}/v1/runs/${run2}/events?last_seq=-1`, {
      headers: {
        Origin: "https://app.hermesgots.dev",
        Authorization: `Bearer ${rt.key}`,
      },
    })
    assert.equal(sseRes.headers.get("access-control-allow-origin"), "https://app.hermesgots.dev")
    await sseRes.text()

    assert.ok((await readLiveWork(rt.connection, "gots-cors-sse")) !== undefined)
  } finally {
    await rt.cleanup()
  }
})
