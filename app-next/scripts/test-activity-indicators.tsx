/**
 * In-app indicators for runs that end elsewhere: another bot's unread finished run shows on the face
 * and in Roster, and this bot's unread threads and code sessions show on the menu, places and Code.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter, Route, Routes } from "react-router"

import { db, type Conversation, type Profile } from "@/lib/db"
import { BotHubScreen } from "@/screens/bot-hub"
import { click, find, mount, settle, until } from "./component-kit"

const T = Date.now()
const HOUR = 3_600_000

const profile = (id: string, name: string, createdAt: number): Profile => ({
  id,
  name,
  baseUrl: `https://${id}.invalid/v1`,
  apiKey: "key-" + id,
  model: "",
  botId: id,
  createdAt,
  updatedAt: createdAt,
})

const chat = (id: string, profileId: string, over: Partial<Conversation> = {}): Conversation => ({
  id,
  profileId,
  hermesSessionId: `s-${id}`,
  title: id,
  createdAt: T - 3 * HOUR,
  updatedAt: T - 2 * HOUR,
  changedAt: T - 2 * HOUR,
  readAt: T - 2 * HOUR,
  ...over,
})

const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  })

/** A host map: each bot's `/health` and `/runs/live`, and a hanging read for everything else. */
function hosts(live: Record<string, unknown>) {
  return (async (input: RequestInfo | URL) => {
    const url = new URL(String(input))
    if (url.pathname === "/health") return json({ ok: true })
    if (url.pathname.endsWith("/runs/live")) {
      const host = url.host.split(".")[0]
      return json(live[host] ?? {})
    }
    return new Promise(() => undefined)
  }) as typeof fetch
}

async function openHub(path: string, body: () => Promise<void>) {
  await mount(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    body,
  )
}

async function openRoster(face: Element | null) {
  assert.ok(face, "the face is on screen")
  face.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }))
  await settle()
}

test("this bot's unread thread and code session count on the menu and mark their Workshop tiles", async () => {
  const realFetch = globalThis.fetch
  globalThis.fetch = hosts({
    p1: { ended: { "s-side": T - 60_000, "s-work": T - 60_000 } },
  })
  try {
    await db.profiles.clear()
    await db.conversations.clear()
    await db.profiles.put(profile("p1", "Hermes", 1))
    await db.conversations.bulkPut([
      chat("side", "p1"),
      chat("work", "p1", { projectId: "gots" }),
    ])
    await openHub("/bot/p1/chat", async () => {
      await until(
        () => Boolean(find('button[aria-label="Menu, 2 unread"]')),
        "the menu button counts the unread runs",
      )
      const menu = find('button[aria-label="Menu, 2 unread"]')
      assert.equal(menu?.parentElement?.textContent, "2", "and wears the count")
      await click(menu)
      await settle()
      const drawer = find('aside[aria-label="Menu"]')
      assert.ok(drawer, "the menu opens")
      assert.ok(
        drawer.querySelector('button[aria-label="Threads: 1 unread"]'),
        "Threads carries its unread line",
      )
      assert.ok(
        drawer.querySelector('button[aria-label="Code: 1 unread"]'),
        "Code carries its unread line",
      )
    })
  } finally {
    globalThis.fetch = realFetch
    await db.profiles.clear()
    await db.conversations.clear()
  }
})

test("an open thread counts unread work elsewhere on its Back button", async () => {
  const realFetch = globalThis.fetch
  globalThis.fetch = hosts({
    p1: { ended: { "s-open": T - 60_000, "s-work": T - 60_000 } },
  })
  try {
    await db.profiles.clear()
    await db.conversations.clear()
    await db.profiles.put(profile("p1", "Hermes", 1))
    await db.conversations.bulkPut([
      chat("open", "p1"),
      chat("work", "p1", { projectId: "gots" }),
    ])
    await openHub("/bot/p1/threads/open", async () => {
      await until(
        () => Boolean(find('button[aria-label="Back to Main chat"]')?.parentElement?.textContent?.includes("1")),
        "the thread bar counts unread work in the other session",
      )
      const back = find('button[aria-label="Back to Main chat"]')
      assert.equal(
        back?.parentElement?.querySelector("span.h-5")?.textContent,
        "1",
        "and wears the count on Back",
      )
      assert.match(
        back?.parentElement?.querySelector('[role="status"]')?.textContent ?? "",
        /1 new elsewhere/,
        "announced for screen readers",
      )
    })
  } finally {
    globalThis.fetch = realFetch
    await db.profiles.clear()
    await db.conversations.clear()
  }
})

test("another bot with an unread finished run counts on the face and reads unread in Roster", async () => {
  const realFetch = globalThis.fetch
  globalThis.fetch = hosts({
    p1: {},
    p2: { ended: { "s-scout": T - 60_000 } },
  })
  try {
    await db.profiles.clear()
    await db.conversations.clear()
    await db.profiles.bulkPut([profile("p1", "Hermes", 1), profile("p2", "Scout", 2)])
    await db.conversations.put(chat("scout", "p2"))
    await openHub("/bot/p1/chat", async () => {
      await until(
        () => /other bot has news/.test(find('button[aria-label^="Hermes,"]')?.getAttribute("aria-label") ?? ""),
        "the face counts the bot with news",
      )
      const face = find('button[aria-label^="Hermes,"]')
      assert.match(face?.getAttribute("aria-label") ?? "", /1 other bot has news/)
      assert.equal(face?.querySelector("span.h-5")?.textContent, "1", "the face wears the count")
      await openRoster(face)
      const roster = find('[role="dialog"][aria-label="Switch bots"]')
      assert.match(roster?.textContent ?? "", /1 unread/, "Roster row says what is unread")
    })
  } finally {
    globalThis.fetch = realFetch
    await db.profiles.clear()
    await db.conversations.clear()
  }
})
