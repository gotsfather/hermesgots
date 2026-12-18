import assert from "node:assert/strict"
import test from "node:test"
import { act, useEffect } from "react"

import { renameBot } from "@/lib/bots"
import { db, deleteHostBots, type Profile } from "@/lib/db"
import { readyFace, sameFace } from "@/lib/face"
import { hostBotId } from "@/lib/link-host"
import { linkHostFromInput } from "@/lib/link-host-runtime"
import { legacyImportDone } from "@/lib/legacy-netlify"
import { syncNow, useSyncState } from "@/lib/sync"
import { mount, settle } from "./component-kit"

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

function fakeHost(initial: Record<string, Record<string, unknown>> = {}) {
  const docs = new Map<string, { etag: string; data: Record<string, unknown> }>(
    Object.entries(initial).map(([doc, data]) => [doc, { etag: `e0-${doc}`, data }]),
  )
  const calls: { method: string; url: string; doc?: string; body?: unknown }[] = []
  let etag = 0
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const method = init?.method ?? "GET"
    const body = init?.body ? JSON.parse(String(init.body)) : undefined
    if (url.includes("/.netlify/functions/sync")) {
      calls.push({ method, url, body })
      return json({ error: "Sign in first" }, 401)
    }
    if (url.endsWith("/info")) {
      return json({
        name: "gots",
        profile: "default",
        display_name: "Hermes",
        features: ["sync_host"],
      })
    }
    if (url.endsWith("/sync/group")) {
      return json({ hostId: "host-r", group: "group-1" })
    }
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
      if (method === "POST" || method === "PUT") {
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

    const put = host.calls.find((call) => call.method === "POST" && call.doc === "bots")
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
      ["GET", "POST"],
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

async function seedOldVaultKey() {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, [
    "encrypt",
    "decrypt",
  ])
  const opening = indexedDB.open("gots", 5)
  opening.onupgradeneeded = () => {
    opening.result.createObjectStore("vault", { keyPath: "id" })
  }
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    opening.onsuccess = () => resolve(opening.result)
    opening.onerror = () => reject(opening.error)
  })
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction("vault", "readwrite")
    transaction.objectStore("vault").put({ id: "key", userId: "old-account", key })
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
  })
  database.close()
}

async function dropOldVault() {
  await new Promise<void>((resolve) => {
    const removing = indexedDB.deleteDatabase("gots")
    removing.onsuccess = removing.onerror = removing.onblocked = () => resolve()
  })
}

test("a failing old Netlify session never blocks host sync or shows an error", async () => {
  await clearDevice()
  await dropOldVault()
  useSyncServer()
  localStorage.removeItem("gots-next:legacy-import-done")
  await seedOldVaultKey()
  document.cookie = `nf_jwt=${encodeURIComponent("old-session")}`
  const remote = {
    at: 100,
    value: {
      name: "Remote",
      baseUrl: "https://remote.example/v1",
      apiKey: "remote-key",
      model: "hermes-agent",
      botId: "bubble",
      createdAt: 100,
    },
  }
  const host = fakeHost({ bots: { remote } })
  const realFetch = globalThis.fetch
  const errorRef = { current: undefined as string | undefined }
  function Watch() {
    const sync = useSyncState()
    useEffect(() => {
      errorRef.current = sync.error
    }, [sync.error])
    return null
  }
  try {
    await mount(<Watch />, async () => {
      await act(async () => {
        await syncNow()
      })
      await settle()
      assert.equal(errorRef.current, undefined, "the old Netlify failure is not a sync error")
      assert.ok(
        host.calls.some((call) => call.method === "GET" && call.doc === "bots"),
        "the host bots document was still pulled",
      )
      assert.equal((await db.profiles.get("remote"))?.apiKey, "remote-key")
      assert.equal(legacyImportDone(), false, "the import stays pending for a later pass")
    })
  } finally {
    document.cookie = "nf_jwt=; expires=Thu, 01 Jan 1970 00:00:00 GMT"
    globalThis.fetch = realFetch
    await clearDevice()
    await dropOldVault()
  }
})

test("linking a host refuses when its synced bots cannot be read, leaving the saved bot untouched", async () => {
  await clearDevice()
  const realFetch = globalThis.fetch
  const id = hostBotId("https://sync.example")
  const face = readyFace(2)
  const host = fakeHost({
    bots: {
      [id]: {
        at: 100,
        value: {
          name: "Scout",
          baseUrl: "https://sync.example/v1",
          apiKey: "host-key",
          model: "hermes-agent",
          botId: "bubble",
          hostId: "host-r",
          face,
          vocabulary: ["Gots"],
          createdAt: 100,
        },
      },
    },
  })
  const baseFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if ((init?.method ?? "GET") === "GET" && url.includes("/sync/docs/bots")) {
      return json({ error: { message: "Host is busy" } }, 503)
    }
    return baseFetch(input, init)
  }) as typeof fetch
  try {
    await assert.rejects(
      linkHostFromInput({ url: "https://sync.example", key: "host-key" }),
      /Couldn't read this host's synced bots/,
    )
    assert.equal(
      await db.profiles.get(id),
      undefined,
      "no bare bot row is saved over the synced one",
    )
    const kept = host.docs.get("bots")?.data as
      Record<string, { value?: { name?: string } }> | undefined
    assert.equal(kept?.[id]?.value?.name, "Scout", "the synced bot row keeps its name")
  } finally {
    globalThis.fetch = realFetch
    await clearDevice()
  }
})

test("a new device linking the sync host keeps the bot's name, coin and vocabulary another device saved", async () => {
  await clearDevice()
  const id = hostBotId("https://sync.example")
  const face = readyFace(4)
  const host = fakeHost({
    bots: {
      [id]: {
        at: 100,
        value: {
          name: "Scout",
          baseUrl: "https://sync.example/v1",
          apiKey: "host-key",
          model: "hermes-agent",
          botId: "bubble",
          hostId: "host-r",
          face,
          vocabulary: ["Gots", "Hermes"],
          muted: true,
          createdAt: 100,
        },
      },
    },
  })
  const realFetch = globalThis.fetch
  try {
    await linkHostFromInput({ url: "https://sync.example", key: "host-key" })
    const saved = await db.profiles.get(id)
    assert.equal(saved?.name, "Scout", "the bot keeps the name another device saved")
    assert.ok(saved?.face && sameFace(saved.face, face), "the bot keeps its coin face")
    assert.deepEqual(saved?.vocabulary, ["Gots", "Hermes"], "the bot keeps its vocabulary")
    assert.equal(saved?.muted, true, "the bot keeps its muted choice")
    const kept = host.docs.get("bots")?.data as
      | Record<string, { value?: { name?: string; face?: unknown; vocabulary?: string[] } }>
      | undefined
    assert.equal(kept?.[id]?.value?.name, "Scout", "the bots document keeps the synced name")
    assert.deepEqual(kept?.[id]?.value?.face, face, "the bots document keeps the coin face")
    assert.deepEqual(
      kept?.[id]?.value?.vocabulary,
      ["Gots", "Hermes"],
      "the bots document keeps the synced vocabulary",
    )
  } finally {
    globalThis.fetch = realFetch
    await clearDevice()
  }
})

test("a device that returns after another device linked keeps its bot's coin face", async () => {
  await clearDevice()
  const id = hostBotId("https://sync.example")
  const face = readyFace(6)
  const value = {
    name: "Scout",
    baseUrl: "https://sync.example/v1",
    apiKey: "host-key",
    model: "hermes-agent",
    botId: "bubble",
    hostId: "host-r",
    face,
    vocabulary: ["Gots"],
    createdAt: 100,
  }
  const host = fakeHost({ bots: { [id]: { at: 100, value } } })
  const realFetch = globalThis.fetch
  try {
    useSyncServer()
    await db.profiles.put({ ...value, id, updatedAt: 100 } as Profile)
    await syncNow()

    await clearDevice()
    await linkHostFromInput({ url: "https://sync.example", key: "host-key" })

    await clearDevice()
    useSyncServer()
    await db.profiles.put({ ...value, id, updatedAt: 100 } as Profile)
    await syncNow()

    const back = await db.profiles.get(id)
    assert.ok(back?.face && sameFace(back.face, face), "the returning device keeps the coin face")
    assert.equal(back?.name, "Scout", "the returning device keeps the bot's name")
  } finally {
    globalThis.fetch = realFetch
    await clearDevice()
  }
})

test("re-linking a host clears its bot tombstone and writes a live row", async () => {
  await clearDevice()
  useSyncServer()
  const host = fakeHost()
  const realFetch = globalThis.fetch
  const id = hostBotId("https://relink.example")
  try {
    await db.tombstones.put({ id: `bot:${id}`, profileId: id, deletedAt: 5 })
    await linkHostFromInput({ url: "https://relink.example", key: "relink-key" })
    assert.equal(
      await db.tombstones.get(`bot:${id}`),
      undefined,
      "re-linking clears the bot's tombstone",
    )
    const saved = await db.profiles.get(id)
    assert.ok(saved, "the re-linked bot is saved locally")
    assert.equal(saved.apiKey, "relink-key")
    const bots = host.docs.get("bots")?.data as
      | Record<string, { deleted?: boolean; value?: { apiKey?: string } }>
      | undefined
    assert.ok(bots?.[id]?.value, "the first sync after re-linking carries the live row")
    assert.notEqual(bots?.[id]?.deleted, true)
    assert.equal(bots?.[id]?.value?.apiKey, "relink-key")
  } finally {
    globalThis.fetch = realFetch
    await clearDevice()
  }
})
