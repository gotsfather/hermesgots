/** A bot rename and a host removal travel in the bots document, with no registry call. */
import assert from "node:assert/strict"
import test from "node:test"

import { renameBot } from "@/lib/bots"
import { db, deleteHostBots, type Profile } from "@/lib/db"
import { syncNow } from "@/lib/sync"

const profile = (id: string, name: string, hostId?: string): Profile => ({
  id,
  name,
  baseUrl: `https://${hostId ?? id}.example/v1`,
  apiKey: "key",
  model: "hermes-agent",
  botId: "bubble",
  ...(hostId ? { hostId } : {}),
  hermesProfile: "default",
  createdAt: 1,
  updatedAt: 1,
})

async function clearDevice() {
  localStorage.clear()
  await db.profiles.clear()
  await db.conversations.clear()
  await db.tombstones.clear()
  await db.settings.clear()
}

function useSyncServer() {
  localStorage.setItem(
    "gots-next:sync-server",
    JSON.stringify({ url: "https://sync.example", key: "sync-key", group: "group-1" }),
  )
  localStorage.setItem("gots-next:legacy-import-done", "1")
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })

/** The host's plugin: profile rename and the five plaintext documents with an etag. */
function fakeHost() {
  const docs = new Map<string, { etag: string; data: Record<string, unknown> }>()
  const calls: { method: string; url: string; doc?: string; body?: unknown }[] = []
  let etag = 0
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const method = init?.method ?? "GET"
    const body = init?.body ? JSON.parse(String(init.body)) : undefined
    if (url.endsWith("/profiles/rename")) {
      calls.push({ method, url, body })
      return json({ name: body.name, display_name: body.new_name })
    }
    const match = /\/sync\/docs\/([^?]+)/.exec(url)
    if (match) {
      const doc = decodeURIComponent(match[1])
      calls.push({ method, url, doc, body })
      if (method === "GET") {
        const held = docs.get(doc)
        return held ? json(held) : new Response(null, { status: 404 })
      }
      if (method === "PUT") {
        const next = `e${++etag}`
        docs.set(doc, { etag: next, data: body.data })
        return json({ etag: next })
      }
    }
    calls.push({ method, url, body })
    return new Response("{}", { status: 404 })
  }) as typeof fetch
  return { docs, calls }
}

test("a bot rename updates the profile and the bots document with no registry call", async () => {
  await clearDevice()
  useSyncServer()
  const host = fakeHost()
  const realFetch = globalThis.fetch
  try {
    await db.profiles.put(profile("p1", "Hermes", "host-a"))
    await renameBot((await db.profiles.get("p1"))!, "Scout")

    const saved = await db.profiles.get("p1")
    assert.equal(saved?.name, "Scout", "the local profile carries the new name")
    assert.ok(saved && saved.updatedAt > 1, "the bot's merge clock moved")

    const put = host.calls.find((call) => call.method === "PUT" && call.doc === "bots")
    assert.ok(put, "the rename writes the bots document")
    const remote = host.docs.get("bots")?.data as
      | Record<string, { value: { name: string } }>
      | undefined
    assert.equal(remote?.p1.value.name, "Scout")
    assert.equal(
      host.calls.some((call) => /registry|\.netlify\/functions/.test(call.url)),
      false,
      "the rename makes no registry call",
    )
  } finally {
    globalThis.fetch = realFetch
    await clearDevice()
  }
})

test("host removal deletes the host's bots and leaves bot tombstones for the bots document", async () => {
  await clearDevice()
  useSyncServer()
  const host = fakeHost()
  const realFetch = globalThis.fetch
  try {
    await db.profiles.bulkPut([
      profile("a1", "Alpha", "host-a"),
      profile("a2", "Beta", "host-a"),
      profile("b1", "Other", "host-b"),
    ])

    await deleteHostBots("host-a")

    assert.deepEqual(
      (await db.profiles.toArray()).map((one) => one.id),
      ["b1"],
      "only the removed host's bots are deleted",
    )
    assert.deepEqual(
      (await db.tombstones.toArray()).map((one) => one.id).sort(),
      ["bot:a1", "bot:a2"],
      "each deleted bot leaves its tombstone",
    )

    await syncNow()

    assert.deepEqual(
      host.calls
        .filter((call) => call.doc === "bots")
        .map(({ method }) => method)
        .slice(0, 2),
      ["GET", "PUT"],
      "the tombstones reach the bots document",
    )
    const remote = host.docs.get("bots")!.data as Record<
      string,
      { deleted?: boolean; value?: { name: string } }
    >
    assert.equal(remote.a1.deleted, true)
    assert.equal(remote.a2.deleted, true)
    assert.equal(remote.b1.value?.name, "Other")
    assert.equal(await db.tombstones.count(), 0, "the pushed tombstones are cleared")
    assert.equal(
      host.calls.some((call) => /registry|\.netlify\/functions/.test(call.url)),
      false,
      "no registry call is made",
    )
  } finally {
    globalThis.fetch = realFetch
    await clearDevice()
  }
})
