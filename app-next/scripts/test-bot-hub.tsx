/**
 * The hub with real bots: it opens on the bot in the address, a tap on the face opens Roster, and a
 * pick there switches bots. Only Chat is built, but the whole shell is there: the row of places,
 * search and Workshop each open a page that says it isn't built yet.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { act } from "react"
import { MemoryRouter, Route, Routes, useNavigationType } from "react-router"

import { db, type Profile } from "@/lib/db"
import { hubBot } from "@/lib/hub-bots"
import { BotHubScreen } from "@/screens/bot-hub"
import { absent, click, find, leave, mount, settle } from "./component-kit"

const profile = (id: string, name: string, createdAt: number): Profile => ({
  id,
  name,
  baseUrl: `https://${id}.invalid/v1`,
  apiKey: "",
  model: "",
  botId: id,
  createdAt,
  updatedAt: createdAt,
})

// Hosts that never answer, so a test doesn't wait on the network.
globalThis.fetch = () => new Promise(() => undefined)

test("switches bots from Roster on a phone", async () => {
  await db.profiles.bulkPut([profile("p1", "Hermes", 1), profile("p2", "Scout", 2)])
  await mount(
    // No layout here, so the hub measures 0 px wide and draws a phone.
    <MemoryRouter initialEntries={["/bot/p1/chat"]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await settle()
      assert.ok(find('input[aria-label="Message Hermes"]'), "Hermes's chat is open")
      assert.ok(find('nav[aria-label="Places"]'), "the row of places is there")
      assert.ok(find('[aria-label="Search Hermes"]'), "so is search")
      const face = find('[aria-label^="Hermes,"]')
      assert.match(face?.getAttribute("aria-label") ?? "", /Tap, hold or press the menu key/)
      await click(face)
      assert.ok(find('[role="dialog"][aria-label="Switch bots"]'), "Roster opens")
      const words = [...document.querySelectorAll('[role="dialog"] button')].map(
        (b) => b.textContent,
      )
      assert.ok(!words.includes("Profile") && !words.includes("Manage"), "neither is built yet")
      await click(find('[data-bot-id="p2"]'))
      await settle()
      assert.ok(find('input[aria-label="Message Scout"]'), "Scout's chat is open")
      await leave()
      absent('[role="dialog"][aria-label="Switch bots"]', "Roster closes on a pick")
    },
  )
  await db.profiles.clear()
})

/** Writes how the address last changed, so a test can tell a push from a replace. */
function NavigationType() {
  return <output data-nav={useNavigationType()} />
}

test("a switch replaces the address, so back leaves the app rather than stepping bots", async () => {
  await db.profiles.bulkPut([profile("p1", "Hermes", 1), profile("p2", "Scout", 2)])
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/chat"]}>
      <NavigationType />
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await click(find('[aria-label^="Hermes,"]'))
      await click(find('[data-bot-id="p2"]'))
      await settle()
      assert.ok(find('input[aria-label="Message Scout"]'), "Scout's chat is open")
      assert.equal(find("[data-nav]")?.getAttribute("data-nav"), "REPLACE")
    },
  )
  await db.profiles.clear()
})

test("a place not built yet opens and says so, and Chat is back where it was", async () => {
  await db.profiles.bulkPut([profile("p1", "Hermes", 1)])
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/chat"]}>
      <NavigationType />
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await settle()
      await click(find('nav[aria-label="Places"] button[aria-label="Threads"]'))
      assert.match(find("main")?.textContent ?? "", /ThreadsNot in this build yet\./)
      assert.equal(find("[data-nav]")?.getAttribute("data-nav"), "PUSH", "pushed over Chat")
      absent('input[aria-label="Message Hermes"]', "no box on a page that isn't Chat")
      await click(find('nav[aria-label="Places"] button[aria-label="Canvas"]'))
      assert.match(find("main")?.textContent ?? "", /Canvas/)
      assert.equal(find("[data-nav]")?.getAttribute("data-nav"), "REPLACE")
      await click(find('nav[aria-label="Places"] button[aria-label="Chat"]'))
      await settle()
      assert.ok(find('input[aria-label="Message Hermes"]'), "back on Hermes's chat")
      assert.equal(find("[data-nav]")?.getAttribute("data-nav"), "POP", "by going back")
    },
  )
  await db.profiles.clear()
})

test("the phone's menu has search and Workshop, and a tile opens its page", async () => {
  await db.profiles.bulkPut([profile("p1", "Hermes", 1)])
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/chat"]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await settle()
      await click(find('button[aria-label="Menu"]'))
      const menu = find('aside[aria-label="Menu"]')
      assert.ok(menu, "the menu opens")
      assert.match(menu?.textContent ?? "", /Search Hermes/)
      const tiles = [...(menu?.querySelectorAll('[aria-label="Workshop"] button') ?? [])]
      assert.deepEqual(
        tiles.map((t) => t.getAttribute("aria-label")),
        ["Projects", "Code", "Routines", "Rooms"],
        "four quiet tiles, with no counts made up",
      )
      await click(tiles[0])
      await leave()
      absent('aside[aria-label="Menu"]', "the menu goes")
      assert.match(find("main")?.textContent ?? "", /ProjectsNot in this build yet\./)
      absent('nav[aria-label="Places"]', "a Workshop screen sits off the hub, with no row")
    },
  )
  await db.profiles.clear()
})

test("a host that doesn't answer reads as Offline, with no last-seen time made up", () => {
  assert.equal(hubBot(profile("p1", "Hermes", 1), false).status, "Offline")
  assert.equal(hubBot(profile("p1", "Hermes", 1), true).status, undefined)
})

/** The hub on Hermes, with Roster's New bot pressed. */
function newBotHub() {
  return (
    <MemoryRouter initialEntries={["/bot/p1/chat"]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>
  )
}

test("New bot makes a bot on one of your linked hosts, as today's app does", async () => {
  const keyed = (p: Profile) => ({ ...p, apiKey: "k" })
  await db.profiles.bulkPut([
    keyed(profile("p1", "Hermes", 1)),
    keyed({ ...profile("p2", "Scout", 2), baseUrl: "https://p1.invalid/p/scout/v1" }),
    keyed(profile("p3", "Ada", 3)),
  ])
  const asked: { url: string; body: unknown }[] = []
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (init?.method === "POST" && url.endsWith("/api/plugins/gots/profiles")) {
      asked.push({ url, body: JSON.parse(String(init.body)) })
      return new Response(JSON.stringify({ name: "researcher", linked: true }))
    }
    return new Promise(() => undefined)
  }) as typeof fetch
  try {
    await mount(newBotHub(), async () => {
      await click(find('[aria-label^="Hermes,"]'))
      await click(find("[data-new-bot]"))
      await settle()
      const sheet = find('[role="dialog"][aria-label="New bot"]')
      assert.ok(sheet, "New bot opens")
      assert.doesNotMatch(sheet?.textContent ?? "", /npx|Run this/, "no bot is linked on its own")
      const hosts = [...document.querySelectorAll('[role="radio"]')].map((one) => one.textContent)
      assert.deepEqual(hosts, ["p1.invalid", "p3.invalid"], "one row a host, not a bot")
      const name = sheet!.querySelector("input") as HTMLInputElement
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
          name,
          "researcher",
        )
        name.dispatchEvent(new Event("input", { bubbles: true }))
      })
      await click(find('[role="radio"]:nth-of-type(2)'))
      await act(async () => {
        find('[role="dialog"] form')!.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true }),
        )
      })
      await settle()
      assert.deepEqual(asked, [
        { url: "https://p3.invalid/api/plugins/gots/profiles", body: { name: "researcher" } },
      ])
    })
  } finally {
    globalThis.fetch = realFetch
  }
  await db.profiles.clear()
})

test("with no linked host, New bot shows how to link one", async () => {
  await db.profiles.bulkPut([profile("p1", "Hermes", 1)])
  await mount(newBotHub(), async () => {
    await click(find('[aria-label^="Hermes,"]'))
    await click(find("[data-new-bot]"))
    await settle()
    assert.ok(find('[role="dialog"][aria-label="Link a host"]'), "it offers to link a host")
  })
  await db.profiles.clear()
})

test("on a Workshop page, the menu's bot card still opens Roster", async () => {
  await db.profiles.bulkPut([profile("p1", "Hermes", 1), profile("p2", "Scout", 2)])
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/chat"]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await settle()
      await click(find('[aria-label="Menu"]'))
      await click(find('[aria-label^="Projects"]'))
      await leave()
      assert.equal(find('input[aria-label="Message Hermes"]'), null, "Projects is open")
      await click(find('[aria-label="Menu"]'))
      await click(find('[aria-label$="Switch bots"]'))
      await leave()
      assert.ok(find('[role="dialog"][aria-label="Switch bots"]'), "Roster opens")
      await click(find('[data-bot-id="p2"]'))
      await settle()
      await leave()
      absent('[role="dialog"][aria-label="Switch bots"]', "Roster closes on a pick")
      absent('button[aria-label="Close"]', "nothing is left over the page")
    },
  )
  await db.profiles.clear()
})
