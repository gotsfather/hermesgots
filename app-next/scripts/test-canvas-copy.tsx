/** A canvas's data copy against a fake host: paging is a keyset, and a write never loses to the sweep. */
import assert from "node:assert/strict"
import test from "node:test"

import { onlineCopy } from "@/lib/canvas-copy"

const HOST = { baseUrl: "https://copy.invalid/v1", apiKey: "own" }
const doc = (id: string, at = 1) => ({ collection: "n", id, doc: { id }, at })

function fake(rows: { id: string }[], hold?: Promise<void>) {
  const calls: string[] = []
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    const path = url.pathname.slice(url.pathname.indexOf("/canvases"))
    calls.push(`${init?.method ?? "GET"} ${path}`)
    if (path === "/canvases/c1/data")
      return new Response(
        JSON.stringify({ collections: [{ collection: "n", count: rows.length }] }),
      )
    if (path === "/canvases/c1/data/n") {
      await hold
      return new Response(JSON.stringify({ documents: rows, next: null, count: rows.length }))
    }
    if (path === "/canvases/c1/call") {
      const body = JSON.parse(String(init?.body))
      return new Response(
        JSON.stringify({ result: { ...doc(body.args.id, 9), doc: body.args.doc } }),
      )
    }
    return new Response("{}", { status: 404 })
  }) as typeof fetch
  return { calls, restore: () => (globalThis.fetch = realFetch) }
}

test("a page after an id that's gone starts after where it would be, not at the top", async () => {
  const host = fake([doc("a"), doc("c")])
  try {
    const copy = onlineCopy(HOST, "c1")
    const page = await copy.page("n", "b", 10)
    assert.deepEqual(
      page.rows.map((r) => r.id),
      ["c"],
    )
    copy.close()
  } finally {
    host.restore()
  }
})

test("a write made while the sweep reads lands after it, once, with the count it moved", async () => {
  let release = () => {}
  const hold = new Promise<void>((r) => (release = r))
  const host = fake([], hold)
  try {
    const copy = onlineCopy(HOST, "c1")
    const wrote = copy.write({ method: "put", collection: "n", id: "x", doc: { id: "x" } })
    await new Promise((r) => setTimeout(r, 10))
    release()
    await wrote
    assert.deepEqual(
      (await copy.docs("n")).map((r) => r.id),
      ["x"],
    )
    assert.equal(await copy.count("n"), 1)
    copy.close()
  } finally {
    host.restore()
  }
})
