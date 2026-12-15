/**
 * Meetings with a real bot: the host's meetings on the home (in progress, every open to-do, then by
 * week), a meeting's page with its summary and topics, and only the controls the host offers: ticking
 * a to-do needs `meeting_todo_done`, asking needs `meetings_ask`.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter, Route, Routes } from "react-router"

import { db, type Profile } from "@/lib/db"
import { BotHubScreen } from "@/screens/bot-hub"
import { click, find, mount, settle } from "./component-kit"

const T = Date.now()
const profile = (base: string): Profile => ({
  id: "p1",
  name: "Hermes",
  baseUrl: `https://${base}.invalid/v1`,
  apiKey: "own",
  model: "",
  botId: "p1",
  createdAt: 1,
  updatedAt: 1,
})

const row = (more: Record<string, unknown>) => ({
  id: "m1",
  title: "Pricing review",
  project_id: "",
  kind: "audio",
  stage: "ready",
  parts: 3,
  parts_stored: 3,
  parts_done: 3,
  error: "",
  duration: 1800,
  created_at: T - 3_600_000,
  updated_at: T - 3_000_000,
  done_items: [],
  audio: false,
  ...more,
})
const READY = row({})
const GOING = row({
  id: "m2",
  title: "Standup",
  stage: "transcribing",
  parts_done: 1,
  created_at: T - 600_000,
})
const DETAIL = {
  ...READY,
  transcript: [
    { at: 5, text: "Let's start with the price." },
    { at: 700, text: "The launch moves a week." },
  ],
  notes: {
    summary: "We kept the price and moved the launch a week.",
    key_points: [],
    decisions: [{ text: "Keep the price", cites: ["00:05"] }],
    action_items: [
      { text: "Email the partners", owner: "Sam", cites: ["11:40"] },
      { text: "Check the numbers", owner: "Owner not stated", cites: [] },
    ],
    open_questions: [],
    topics: [
      { title: "Price", start: 0, end: 600, summary: "Kept as it is" },
      { title: "Launch", start: 600, end: 1800, summary: "Moved a week" },
    ],
  },
  chat: [],
}

const main = () => find("main")?.textContent ?? ""
const button = (words: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === words) ?? null
const labelled = (label: string) => find(`button[aria-label="${label}"]`)

function host(features: string[], wrote: { url: string; body: unknown }[]) {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const at = url.indexOf("/api/plugins/gots")
    const path = at >= 0 ? url.slice(at + "/api/plugins/gots".length) : new URL(url).pathname
    if (init?.method === "POST" || init?.method === "DELETE") {
      wrote.push({ url: path, body: JSON.parse(String(init?.body ?? "{}")) })
      return new Response(JSON.stringify({ meeting: DETAIL }))
    }
    if (path === "/info") return new Response(JSON.stringify({ features }))
    if (path === "/meetings")
      return new Response(JSON.stringify({ meetings: [READY, GOING], unavailable: "" }))
    if (path === "/meetings/m1") return new Response(JSON.stringify({ meeting: DETAIL }))
    if (path === "/meetings/m2") return new Response(JSON.stringify({ meeting: GOING }))
    return new Promise(() => undefined)
  }) as typeof fetch
}

async function on(address: string, body: () => Promise<void>) {
  await mount(
    <MemoryRouter initialEntries={[address]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    body,
  )
}

async function withHost(
  base: string,
  features: string[],
  body: (wrote: { url: string; body: unknown }[]) => Promise<void>,
) {
  const wrote: { url: string; body: unknown }[] = []
  const realFetch = globalThis.fetch
  globalThis.fetch = host(features, wrote)
  try {
    await db.profiles.bulkPut([profile(base)])
    await body(wrote)
  } finally {
    globalThis.fetch = realFetch
    await db.profiles.clear()
  }
}

const settled = async () => {
  for (let i = 0; i < 4; i++) await settle()
}

test("Meetings draws what is on its way, every open to-do and the meetings by week", async () => {
  await withHost("home", ["meetings", "meeting_todo_done"], async (wrote) => {
    await on("/bot/p1/meetings", async () => {
      await settled()
      assert.match(main(), /2 to-dos from your meetings\./)
      const going = find('section[aria-label="In progress"]')?.textContent ?? ""
      assert.match(going, /Standup/)
      assert.match(going, /Transcribing · 2 of 3/)
      const todos = find('section[aria-label="To do from your meetings"]')?.textContent ?? ""
      assert.match(todos, /Email the partners/)
      assert.match(todos, /Check the numbers/)
      assert.match(find('section[aria-label="This week"]')?.textContent ?? "", /Pricing review/)
      await click(labelled("Mark done: Email the partners"))
      await settle()
      assert.deepEqual(wrote.at(-1), { url: "/meetings/m1/done", body: { item: 0, done: true } })
    })
  })
})

test("a host that can't keep a done mark shows no tick", async () => {
  await withHost("notick", ["meetings"], async () => {
    await on("/bot/p1/meetings", async () => {
      await settled()
      assert.match(main(), /Email the partners/)
      assert.equal(labelled("Mark done: Email the partners"), null)
    })
  })
})

test("a host without Meetings says to update its plugin", async () => {
  await withHost("none", [], async () => {
    await on("/bot/p1/meetings", async () => {
      await settled()
      assert.match(main(), /doesn’t have Meetings yet/)
      assert.equal(button("Record"), null)
    })
  })
})

test("a meeting's page leads with its summary, and asks about it", async () => {
  await withHost("page", ["meetings", "meetings_ask"], async (wrote) => {
    await on("/bot/p1/meetings/m1", async () => {
      await settled()
      assert.match(
        find('section[aria-label="Summary"]')?.textContent ?? "",
        /kept the price and moved the launch/,
      )
      const topics = find('section[aria-label="Topics"]')?.textContent ?? ""
      assert.match(topics, /Price.*Launch/)
      await click(button("What did we decide?"))
      await settle()
      assert.deepEqual(wrote.at(-1), {
        url: "/meetings/m1/ask",
        body: { question: "What did we decide?" },
      })
    })
  })
})
