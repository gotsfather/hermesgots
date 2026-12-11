/**
 * A read goes to the host that holds the item: one batched call per host, nothing at all for a host
 * with no place to keep it, and the status held on the device while the host is away.
 *
 * The batch's wait is the product's, so the cases wait it out on the real clock rather than mocking
 * it: `until` polls, and a state a timer moves is what it is for.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { db } from "@/lib/db"
import { acknowledgeRead, readAt } from "@/lib/read-state"
import { FLUSH_MS, flushReads } from "@/lib/read-sync"
import { botProfile, json, until } from "./component-kit.tsx"

interface Call {
  host: string
  method: string
  path: string
  body?: { reads?: { id: string; kind: string; at: number }[] }
  keepalive?: boolean
}

const calls: Call[] = []
/** What the fake host answers for a read, so a case can take it away and give it back. */
let refuseReads = false

/**
 * The fake host, answering `info` with the features this case's plugin advertises. Installed per
 * case, since what a connection's plugin answered is remembered for the whole file.
 */
function serve(features: string[]) {
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input), "http://localhost:3000")
    const method = init?.method ?? "GET"
    const raw = init?.body ? String(init.body) : undefined
    calls.push({
      host: url.host,
      method,
      path: url.pathname,
      body: raw ? JSON.parse(raw) : undefined,
      keepalive: init?.keepalive,
    })
    if (url.pathname.endsWith("/info")) return json({ version: "0.60.0", features })
    if (url.pathname.endsWith("/reads") && method === "POST")
      return refuseReads ? json({ error: "away" }, 500) : json({ object: "gots.reads", reads: [] })
    return json({}, 404)
  }) as typeof fetch
}

/** A bot this case owns: its own id and its own connection, so no other case's answer is read here. */
async function bot(name: string) {
  const profile = botProfile(name, { id: `bot-${name}`, botId: `bot-${name}`, name: `A bot ${name}` })
  await db.profiles.put(profile)
  return { profile, host: new URL(profile.baseUrl).host }
}

const readsTo = (host: string) =>
  calls.filter((call) => call.host === host && call.path.endsWith("/reads") && call.method === "POST")

test("two reads on one host go in one call, with the later one standing", async () => {
  const { profile, host } = await bot("read-batch")
  serve(["chats", "read_sync"])
  calls.length = 0

  acknowledgeRead("chat-a", 1_000, { profileId: profile.id, kind: "chat" })
  acknowledgeRead("chat-b", 2_000, { profileId: profile.id, kind: "chat" })
  // The same chat again inside the wait: the batch carries one moment for it, the later one.
  acknowledgeRead("chat-a", 1_500, { profileId: profile.id, kind: "chat" })
  assert.equal(readsTo(host).length, 0, "nothing is sent the instant a chat opens")

  await until(() => Promise.resolve(readsTo(host).length > 0), "the batched read")

  const sent = readsTo(host)
  assert.equal(sent.length, 1, "one call for the host, not one per read")
  assert.deepEqual(
    sent[0].body?.reads?.map((read) => [read.id, read.at]),
    [
      ["chat-a", 1_500],
      ["chat-b", 2_000],
    ],
    "each chat once, at the moment it was read",
  )
  assert.equal(sent[0].keepalive, true, "the read survives the reader leaving the app")
  assert.equal(readAt("chat-a"), 1_500, "and the status stands on the device too")
})

test("a read is not sent twice once the host has it", async () => {
  const { profile, host } = await bot("read-once")
  serve(["chats", "read_sync"])
  calls.length = 0

  acknowledgeRead("chat-c", 3_000, { profileId: profile.id, kind: "chat" })
  await until(() => Promise.resolve(readsTo(host).length === 1), "the first read")
  await flushReads()
  assert.equal(readsTo(host).length, 1, "a batch that was emptied sends nothing more")
})

test("a host with no place for a read is not asked", async () => {
  const { profile, host } = await bot("read-legacy")
  serve(["chats"])
  calls.length = 0

  acknowledgeRead("chat-d", 4_000, { profileId: profile.id, kind: "chat" })
  // Longer than the batch's wait: a host that cannot take the read is never sent one.
  await new Promise((done) => setTimeout(done, FLUSH_MS + 500))

  assert.deepEqual(readsTo(host), [], "an old plugin is not sent a route it has no answer for")
  assert.equal(readAt("chat-d"), 4_000, "the status stands on the device")
})

test("a host that is away keeps the read for the next pass", async () => {
  const { profile, host } = await bot("read-away")
  serve(["chats", "read_sync"])
  calls.length = 0
  refuseReads = true
  try {
    acknowledgeRead("chat-e", 5_000, { profileId: profile.id, kind: "chat" })
    await until(() => Promise.resolve(readsTo(host).length === 1), "the refused read")
  } finally {
    refuseReads = false
  }

  await flushReads()
  const sent = readsTo(host)
  assert.equal(sent.length, 2, "the batch is tried again rather than dropped")
  assert.deepEqual(
    sent[1].body?.reads?.map((read) => read.id),
    ["chat-e"],
    "and it still carries the read the host did not take",
  )
})

test("a canvas, a meeting and a mission each carry their own kind", async () => {
  const { profile, host } = await bot("read-kinds")
  serve(["chats", "read_sync"])
  calls.length = 0

  acknowledgeRead("canvas-1", 6_000, { profileId: profile.id, kind: "canvas" })
  acknowledgeRead("meeting-1", 6_001, { profileId: profile.id, kind: "meeting" })
  acknowledgeRead("mission-1", 6_002, { profileId: profile.id, kind: "mission" })

  await until(() => Promise.resolve(readsTo(host).length > 0), "the batched read")
  const kinds = Object.fromEntries(
    (readsTo(host)[0].body?.reads ?? []).map((read) => [read.id, read.kind]),
  )
  assert.deepEqual(kinds, {
    "canvas-1": "canvas",
    "meeting-1": "meeting",
    "mission-1": "mission",
  })
})
