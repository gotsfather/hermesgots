/**
 * The sync function's two batched routes: every document in one read, and the changed ones in one
 * write — each write still over the etag it read, so two devices can't overwrite each other blindly.
 *
 * The store is the memory one the account cases use, so nothing here needs Netlify.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { handleDocs } from "../netlify/lib/docs.ts"
import { memoryStore } from "./netlify-store.mjs"

const USER = "11111111-2222-4333-8444-555555555555"
const DOCS = ["vault", "bots", "prompts", "settings", "reads", "shares", "code"]

const get = (query) =>
  new Request(`https://gots.test/.netlify/functions/sync?${query}`, { method: "GET" })

const post = (query, body) =>
  new Request(`https://gots.test/.netlify/functions/sync?${query}`, {
    method: "POST",
    body: JSON.stringify(body),
  })

/** A store holding one document of the user's, as an earlier pass wrote it. */
async function held(doc, data) {
  const store = memoryStore()
  await store.setJSON(`${USER}/${doc}`, data, { onlyIfNew: true })
  return store
}

test("every document comes back in one read, with its etag", async () => {
  const store = await held("bots", { bot: { at: 1, value: { name: "A bot" } } })
  await store.setJSON(`${USER}/vault`, { v: 1 }, { onlyIfNew: true })

  const response = await handleDocs(get("docs=all"), USER, store)
  assert.equal(response.status, 200)
  const body = await response.json()
  assert.deepEqual(Object.keys(body.docs).sort(), [...DOCS].sort(), "all seven names answer")
  assert.deepEqual(body.docs.bots.data, { bot: { at: 1, value: { name: "A bot" } } })
  assert.ok(body.docs.bots.etag, "the version it was read at comes with it")
  assert.deepEqual(body.docs.vault.data, { v: 1 }, "the vault rides the same answer")
  assert.equal(body.docs.prompts, null, "a document never written is answered as empty")
})

test("the changed documents are written in one call, each over the etag it read", async () => {
  const store = await held("bots", { bot: { at: 1 } })
  const { docs } = await (await handleDocs(get("docs=all"), USER, store)).json()

  const response = await handleDocs(
    post("route=write", {
      writes: [
        { doc: "bots", data: { bot: { at: 2 } }, etag: docs.bots.etag },
        { doc: "prompts", data: { one: { at: 1 } } },
      ],
    }),
    USER,
    store,
  )
  assert.equal(response.status, 200)
  const body = await response.json()
  assert.deepEqual(
    body.writes.map((write) => [write.doc, Boolean(write.etag)]),
    [
      ["bots", true],
      ["prompts", true],
    ],
    "each write answers the version it made",
  )
  assert.deepEqual(store.data.get(`${USER}/bots`), { bot: { at: 2 } }, "the store has the write")
})

test("a stale etag refuses that document and writes the rest", async () => {
  const store = await held("bots", { bot: { at: 1 } })
  // Another device wrote after this one read it.
  await store.setJSON(`${USER}/bots`, { bot: { at: 9 } }, { onlyIfMatch: "e1" })

  const response = await handleDocs(
    post("route=write", {
      writes: [
        { doc: "bots", data: { bot: { at: 2 } }, etag: "e1" },
        { doc: "settings", data: { appearance: { at: 2 } } },
      ],
    }),
    USER,
    store,
  )
  const body = await response.json()
  assert.deepEqual(body.writes[0], { doc: "bots", conflict: true }, "the stale write is refused")
  assert.equal(body.writes[1].doc, "settings", "and the one beside it still lands")
  assert.deepEqual(store.data.get(`${USER}/bots`), { bot: { at: 9 } }, "the other device's write stands")
})

test("a batch naming a document it may not write refuses the whole batch", async () => {
  const store = memoryStore()
  const response = await handleDocs(
    post("route=write", {
      writes: [
        { doc: "bots", data: { bot: { at: 1 } } },
        { doc: "secrets", data: {} },
      ],
    }),
    USER,
    store,
  )
  assert.equal(response.status, 400)
  assert.equal(store.data.size, 0, "nothing was written before the refusal")
})

test("a batch with no name a client may use writes nothing", async () => {
  const store = memoryStore()
  const response = await handleDocs(post("route=write", { writes: [] }), USER, store)
  assert.equal(response.status, 400)
})

test("an older app's own document routes still answer", async () => {
  const store = await held("bots", { bot: { at: 1 } })
  const held01 = await handleDocs(get("doc=bots"), USER, store)
  assert.equal(held01.status, 200)
  assert.deepEqual((await held01.json()).data, { bot: { at: 1 } })

  const written = await handleDocs(
    new Request("https://gots.test/.netlify/functions/sync?doc=bots", {
      method: "PUT",
      body: JSON.stringify({ data: { bot: { at: 2 } }, etag: (await (await handleDocs(get("doc=bots"), USER, store)).json()).etag }),
    }),
    USER,
    store,
  )
  assert.equal(written.status, 200, "a PUT over its etag still answers the new one")
  assert.deepEqual((await (await handleDocs(get("doc=bots"), USER, store)).json()).data, { bot: { at: 2 } })
})
