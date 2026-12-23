/**
 * The Rooms place over a faked host: the list of the rooms that seat this bot, a room's transcript
 * read from the host, a send that reaches it, and New room only where the host can make one.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter, Route, Routes } from "react-router"

import { db, type Profile } from "@/lib/db"
import { forgetPluginInfo } from "@/lib/plugin-info"
import { BotHubScreen } from "@/screens/bot-hub"
import { find, mount, settle, until } from "./component-kit"

const T = Date.now()

const profile = (id: string, name: string, hermesProfile: string): Profile => ({
  id,
  name,
  baseUrl: "https://host.invalid/v1",
  apiKey: "key",
  model: "",
  botId: id,
  hermesProfile,
  createdAt: T - 10_000,
  updatedAt: T - 10_000,
})

const MEMBERS = [
  { memberId: "m1", profile: "hermes", handle: "hermes", displayName: "Hermes" },
  { memberId: "m2", profile: "scout", handle: "scout", displayName: "Scout" },
]

const room = (id: string, title: string, members = MEMBERS) => ({
  id,
  profileId: "p1",
  hermesSessionId: `room-${id}`,
  title,
  createdAt: T - 120_000,
  updatedAt: T - 60_000,
  changedAt: 1,
  room: { id, members },
})

const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  })

/** A host that seats rooms: its info, one room's page, and every send it was handed. */
function host(features: string[]) {
  const sent: unknown[] = []
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const at = url.indexOf("/api/plugins/gots")
    const path = at >= 0 ? url.slice(at + "/api/plugins/gots".length).split("?")[0] : ""
    if (path === "/info") return json({ features, rooms: { seatable: ["hermes", "scout"] } })
    if (path === "/rooms/r1/send" && init?.method === "POST") {
      sent.push(JSON.parse(String(init.body)))
      return json({ ok: true })
    }
    if (path === "/rooms/r1")
      return json({
        room: { id: "r1", name: "Launch checklist", members: MEMBERS },
        events: [
          { seq: 1, kind: "message.user", eventId: "e1", text: "Split the checklist, please." },
          { seq: 2, kind: "message.member", eventId: "e2", memberId: "m2", text: "I'll take QA." },
        ],
        cursor: 2,
        latestSeq: 2,
        hasMore: false,
        working: false,
        activity: [],
        waiting: [],
        canStop: false,
        canSend: true,
      })
    return new Promise(() => undefined)
  }) as typeof fetch
  return sent
}

async function seed() {
  await db.profiles.bulkPut([
    profile("p1", "Hermes", "hermes"),
    profile("p2", "Scout", "scout"),
    profile("p3", "Ledger", "ledger"),
  ])
  await db.conversations.bulkPut([
    room("r1", "Launch checklist"),
    // A room that seats other bots is not this bot's.
    room("r2", "Budget", [
      { memberId: "m3", profile: "scout", handle: "scout", displayName: "Scout" },
      { memberId: "m4", profile: "ledger", handle: "ledger", displayName: "Ledger" },
    ]),
  ])
}

const at = (path: string) => (
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/bot/:botId/*" element={<BotHubScreen />} />
    </Routes>
  </MemoryRouter>
)

const clear = async () => {
  await db.conversations.clear()
  await db.profiles.clear()
  await db.roomLog.clear()
  forgetPluginInfo()
}

test("Rooms lists the rooms that seat this bot, with their members, and New room", async () => {
  const realFetch = globalThis.fetch
  host(["rooms", "rooms_write"])
  await seed()
  try {
    await mount(at("/bot/p1/rooms"), async () => {
      await until(() => (find("main")?.textContent ?? "").includes("Launch checklist"), "listed")
      const page = find("main")?.textContent ?? ""
      assert.match(page, /Hermes, Scout/, "the members' names in roster order")
      assert.doesNotMatch(page, /Budget/, "a room without this bot is not listed")
      assert.ok(find('button[aria-label="New room"]'), "the host can make a room")
    })
  } finally {
    globalThis.fetch = realFetch
    await clear()
  }
})

test("a host that can't make rooms offers no New room", async () => {
  const realFetch = globalThis.fetch
  host(["rooms"])
  await seed()
  try {
    await mount(at("/bot/p1/rooms"), async () => {
      await until(() => (find("main")?.textContent ?? "").includes("Launch checklist"), "listed")
      await settle()
      assert.equal(find('button[aria-label="New room"]'), null)
    })
  } finally {
    globalThis.fetch = realFetch
    await clear()
  }
})

test("a room reads its transcript from the host, and keeps it on the device", async () => {
  const realFetch = globalThis.fetch
  const sent = host(["rooms", "rooms_write"])
  await seed()
  try {
    await mount(at("/bot/p1/rooms/r1"), async () => {
      await until(() => (document.body.textContent ?? "").includes("I'll take QA."), "the reply")
      const page = document.body.textContent ?? ""
      assert.match(page, /Split the checklist, please\./, "your own words")
      assert.match(page, /Scout/, "the member's name over its reply")
      assert.equal(await db.roomLog.where("roomId").equals("r1").count(), 2, "kept on the device")
      assert.ok(find('textarea[placeholder="Message the room"]'), "the room's box")
    })
    assert.equal(sent.length, 0, "nothing is sent unasked")
  } finally {
    globalThis.fetch = realFetch
    await clear()
  }
})

test("a room that left this device takes the reader back", async () => {
  const realFetch = globalThis.fetch
  host(["rooms", "rooms_write"])
  await seed()
  try {
    await mount(at("/bot/p1/rooms/gone"), async () => {
      await settle()
      await settle()
      assert.ok(!(find("main")?.textContent ?? "").includes("Message the room"))
    })
  } finally {
    globalThis.fetch = realFetch
    await clear()
  }
})
