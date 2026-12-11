/**
 * The one hand-over: a device that read things before its hosts could keep a read sends what it holds
 * to each host that will, once, and never again.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { db, getSettings, type Conversation } from "@/lib/db"
import { acknowledgeRead, readAt } from "@/lib/read-state"
import { localReads, moveReadsToHosts } from "@/lib/sync"
import { botProfile, json, seedSettings } from "./component-kit.tsx"

interface Call {
  host: string
  path: string
  body?: { reads?: { id: string; kind: string; at: number }[] }
}

const calls: Call[] = []
/** A host that refuses the hand-over, as one that is away does. */
let refuseReads = false

function serve(features: string[]) {
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input), "http://localhost:3000")
    calls.push({
      host: url.host,
      path: url.pathname,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    })
    if (url.pathname.endsWith("/info")) return json({ version: "0.60.0", features })
    if (url.pathname.endsWith("/reads"))
      return refuseReads ? json({ error: "away" }, 500) : json({ object: "gots.reads", reads: [] })
    return json({}, 404)
  }) as typeof fetch
}

const sent = (host: string) => calls.filter((call) => call.host === host && call.path.endsWith("/reads"))

test("a device hands over the statuses it wrote before a host could keep them, once", async () => {
  await seedSettings({})
  const profile = botProfile("moved", { id: "bot-moved", botId: "bot-moved" })
  await db.profiles.clear()
  await db.profiles.put(profile)
  await db.conversations.clear()
  await db.conversations.put({
    id: "old-chat",
    profileId: profile.id,
    title: "Read before the host kept reads",
    createdAt: 1,
    updatedAt: 900,
    changedAt: 1,
  } as Conversation)
  const host = new URL(profile.baseUrl).host

  // A status this build's predecessor wrote: the moment, and no bot with it.
  acknowledgeRead("old-chat", 900)
  assert.equal(readAt("old-chat"), 900, "the device holds the status")
  serve(["chats", "read_sync"])
  calls.length = 0

  await moveReadsToHosts()

  const handed = sent(host)
  assert.equal(handed.length, 1, "one batch to the host that will keep it")
  assert.deepEqual(
    handed[0].body?.reads?.map((read) => [read.id, read.at]),
    [["old-chat", 900]],
    "the chat's own row said whose it was",
  )
  assert.ok((await getSettings()).readsMovedAt, "and the settings row says the hand-over is done")

  // A second pass, as every account sync after it would run: nothing is sent again.
  calls.length = 0
  await moveReadsToHosts()
  assert.deepEqual(sent(host), [], "the hand-over happens once in a device's life")
})

test("a hand-over no host took is not recorded, and the status stays on the document", async () => {
  await seedSettings({})
  const profile = botProfile("moved-away", { id: "bot-moved-away", botId: "bot-moved-away" })
  await db.profiles.clear()
  await db.profiles.put(profile)
  await db.conversations.clear()
  await db.conversations.put({
    id: "away-chat",
    profileId: profile.id,
    title: "Read while the host was away",
    createdAt: 1,
    updatedAt: 700,
    changedAt: 1,
  } as Conversation)
  acknowledgeRead("away-chat", 700)
  serve(["chats", "read_sync"])
  calls.length = 0
  refuseReads = true
  try {
    await moveReadsToHosts()
  } finally {
    refuseReads = false
  }

  assert.equal(
    (await getSettings()).readsMovedAt,
    undefined,
    "the pass is not recorded as done when the host took nothing",
  )
  assert.ok(
    "away-chat" in (await localReads()),
    "and the document still carries the status the host never received",
  )
})
