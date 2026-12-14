/**
 * The page a run's push kept, read instead of the host's (ADR 0262).
 *
 * A phone that was told a run ended holds nothing of what it said, so the browser's worker reads the
 * transcript's newest page while the notice is still in the tray. The screen that opens on the tap
 * takes that page and asks the host for nothing, so the chat is final at the first paint; a page the
 * worker read too long ago is not news, and the screen reads the host as it always did.
 *
 * The worker's own half is driven in `test-push-tray.mjs`; this is the read on the other side.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter, Route, Routes } from "react-router"

import { ChatNextPage } from "@/chat-next/page"
import { KEEP_MS } from "@/lib/push-prefetch"
import { recorded } from "./chat-next-fixtures.ts"
import { find, json, mount, settle } from "./component-kit.tsx"

const transcript = recorded("sky-blue.transcript.json")
const SESSION = transcript.data[0].session_id
/** The rows the worker keeps, in the shape a read answers: numeric ids, as Hermes writes them. */
const ROWS = transcript.data.map((row: { id: string | number }, index: number) => ({
  ...row,
  id: typeof row.id === "number" ? row.id : Number(row.id) || index + 1,
}))

const screen = () => (
  <MemoryRouter initialEntries={[`/next?${query}`]}>
    <Routes>
      <Route path="/next" element={<ChatNextPage />} />
    </Routes>
  </MemoryRouter>
)
const query = `server=${encodeURIComponent("http://hermes.test")}&key=secret&session=${SESSION}`

/** A cache storage holding one page under this session, as the worker leaves it. */
function kept(rows: unknown, at = Date.now()) {
  const key = `/gots-prefetch/${encodeURIComponent(SESSION)}`
  const held = new Map([[key, JSON.stringify({ at, limit: 50, rows })]])
  return {
    held,
    storage: {
      open: async () => ({
        match: async (request: string) =>
          held.has(request) ? new Response(held.get(request)) : undefined,
        delete: async (request: string) => held.delete(request),
      }),
    } as unknown as CacheStorage,
  }
}

/** Every read of a session's transcript this mount made, so a case can hold the wire to what it did. */
function host() {
  const asked: URL[] = []
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input))
    if (url.pathname === "/health")
      return json({ status: "ok", platform: "hermes-agent", version: "0.22.5" })
    if (url.pathname.startsWith("/api/plugins/")) return json({ error: {} }, 404)
    asked.push(url)
    return json(transcript)
  }) as typeof fetch
  return asked
}

test("a chat opens on the page the push kept, and asks the host for nothing", async () => {
  const cache = kept(ROWS)
  globalThis.caches = cache.storage
  const asked = host()
  try {
    await mount(screen(), async () => {
      for (let tries = 0; !find("[data-user]") && tries < 40; tries++) await settle()
      assert.match(
        find("[data-user]")?.textContent ?? "",
        /^Do these steps in order/,
        "the run's own request, from the page the worker read",
      )
      assert.ok(find("[data-text]"), "and the words it answered with")
      assert.deepEqual(asked, [], "the screen read the host for nothing")
    })
  } finally {
    delete (globalThis as { caches?: CacheStorage }).caches
  }
})

test("a page the worker read too long ago is no news, and the host is read", async () => {
  const cache = kept(ROWS, Date.now() - KEEP_MS - 1000)
  globalThis.caches = cache.storage
  const asked = host()
  try {
    await mount(screen(), async () => {
      for (let tries = 0; !find("[data-user]") && tries < 40; tries++) await settle()
      assert.ok(find("[data-user]"), "the chat is drawn, from the host's own answer")
      assert.equal(asked.length, 1, "one read of the newest page")
      assert.equal(asked[0].pathname, `/api/sessions/${SESSION}/messages`)
      assert.deepEqual([...cache.held.keys()], [], "and the stale page was let go")
    })
  } finally {
    delete (globalThis as { caches?: CacheStorage }).caches
  }
})
