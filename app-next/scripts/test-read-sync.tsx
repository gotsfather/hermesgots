/** A chat's read marker travels to its host (`POST reads`, ADR 0254) and its host's statuses come
 * back into this device's chats without moving the chat-list merge clock. */
import assert from "node:assert/strict"
import test from "node:test"

import { db, type Conversation, type Profile } from "@/lib/db"
import { readTrayPresses } from "@/lib/notice-news"
import { flushReads, keepsReads, parseReads, recordRead, sendReads } from "@/lib/read-sync"

const profile = (id: string): Profile => ({
  id,
  name: "Hermes",
  baseUrl: `https://${id}.invalid/v1`,
  apiKey: "key-" + id,
  model: "",
  botId: id,
  createdAt: 1,
  updatedAt: 1,
})

const chat = (id: string, profileId: string, extra: Partial<Conversation> = {}): Conversation => ({
  id,
  profileId,
  hermesSessionId: `s-${id}`,
  title: id,
  createdAt: 1,
  updatedAt: 2,
  changedAt: 2,
  ...extra,
})

const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  })

test("parseReads keeps only valid moments", () => {
  assert.deepEqual(parseReads({ a: 5, b: "later", c: 0, d: -1, e: 2.7, f: null }), { a: 5, e: 2 })
  assert.deepEqual(parseReads(null), {})
  assert.deepEqual(parseReads([]), {})
})

test("a read reaches its host and the host's answer clears a chat read elsewhere", async () => {
  const bot = profile("reads-one")
  await db.profiles.put(bot)
  await db.conversations.bulkPut([
    chat("car", bot.id),
    chat("garden", bot.id, { readAt: 1000 }),
  ])
  const realFetch = globalThis.fetch
  const posts: Record<string, number>[] = []
  const asks: string[] = []
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (url.includes("/api/plugins/gots/info")) {
      asks.push("info")
      return json({ features: ["read_sync"] })
    }
    if (url.includes("/api/plugins/gots/reads")) {
      asks.push("reads")
      const body = JSON.parse(String(init?.body)) as { reads: Record<string, number> }
      posts.push(body.reads)
      return json({ object: "gots.reads", reads: { car: 5000, garden: 4000 } })
    }
    return json({})
  }) as typeof fetch
  try {
    await keepsReads(bot)
    await recordRead("car", 5000)
    const here = await db.conversations.get("car")
    assert.equal(here?.readAt, 5000, "the dot clears here at once")
    assert.equal(here?.changedAt, 2, "a read never moves the chat-list merge clock")
    await new Promise((done) => setTimeout(done, 30))
    await flushReads()
    assert.deepEqual(posts, [{ car: 5000 }])
    assert.equal(asks.filter((one) => one === "reads").length, 1)
    assert.ok((await db.conversations.get("garden"))?.readAt! >= 4000, "the host's status is adopted")
    const after = await db.conversations.get("car")
    assert.equal(after?.readAt, 5000, "a read never moves backwards")
  } finally {
    globalThis.fetch = realFetch
    await flushReads()
    await db.conversations.clear()
    await db.profiles.clear()
  }
})

test("a host without read_sync is sent nothing", async () => {
  const bot = profile("reads-old")
  await db.profiles.put(bot)
  await db.conversations.put(chat("car", bot.id))
  const realFetch = globalThis.fetch
  const asks: string[] = []
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.includes("/api/plugins/gots/info")) {
      asks.push("info")
      return json({ features: [] })
    }
    if (url.includes("/api/plugins/gots/reads")) {
      asks.push("reads")
      return json({ reads: {} })
    }
    return json({})
  }) as typeof fetch
  try {
    await keepsReads(bot)
    await recordRead("car", 3000)
    await new Promise((done) => setTimeout(done, 30))
    await flushReads()
    assert.equal((await db.conversations.get("car"))?.readAt, 3000, "the local read stands")
    assert.deepEqual(asks, ["info"], "no reads route is asked")
  } finally {
    globalThis.fetch = realFetch
    await db.conversations.clear()
    await db.profiles.clear()
  }
})

test("a batch merges forward and one POST carries it", async () => {
  const bot = profile("reads-batch")
  await db.profiles.put(bot)
  await db.conversations.bulkPut([chat("car", bot.id), chat("garden", bot.id)])
  const realFetch = globalThis.fetch
  const bodies: Record<string, number>[] = []
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).includes("/api/plugins/gots/reads")) {
      bodies.push((JSON.parse(String(init?.body)) as { reads: Record<string, number> }).reads)
      return json({ reads: {} })
    }
    return json({})
  }) as typeof fetch
  try {
    sendReads(bot, { car: 5000, garden: 1000 })
    sendReads(bot, { car: 4000, garden: 2000 })
    await flushReads()
    assert.deepEqual(bodies, [{ car: 5000, garden: 2000 }], "the later moment wins in one batch")
  } finally {
    globalThis.fetch = realFetch
    await db.conversations.clear()
    await db.profiles.clear()
  }
})

test("a tray press crosses to the chat's host with the moment its notice covered", async () => {
  const bot = profile("reads-tray")
  await db.profiles.put(bot)
  await db.conversations.put(chat("car", bot.id, { readAt: 1000 }))
  const realFetch = globalThis.fetch
  const posts: Record<string, number>[] = []
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (url.includes("/api/plugins/gots/info")) return json({ features: ["read_sync"] })
    if (url.includes("/api/plugins/gots/reads")) {
      posts.push((JSON.parse(String(init?.body)) as { reads: Record<string, number> }).reads)
      return json({ reads: {} })
    }
    return json({})
  }) as typeof fetch
  try {
    await keepsReads(bot)
    await readTrayPresses([{ chat: "car", at: 1500, through: 2500 }])
    await new Promise((done) => setTimeout(done, 30))
    await flushReads()
    assert.equal((await db.conversations.get("car"))?.readAt, 2500)
    assert.deepEqual(posts, [{ car: 2500 }])
  } finally {
    globalThis.fetch = realFetch
    await flushReads()
    await db.conversations.clear()
    await db.profiles.clear()
  }
})
