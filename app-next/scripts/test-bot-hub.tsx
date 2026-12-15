/**
 * The hub with real bots: it opens on the bot in the address, a tap on the face opens Roster, and a
 * pick there switches bots. Only Chat is built, so no row of places, search or Workshop shows.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter, Route, Routes, useNavigationType } from "react-router"

import { db, type Profile } from "@/lib/db"
import { hubBot } from "@/lib/hub-bots"
import { BotHubScreen } from "@/screens/bot-hub"
import { absent, click, find, mount, settle } from "./component-kit"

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
      absent('nav[aria-label="Places"]', "one place built, so no row of places")
      absent('[aria-label="Search Hermes"]', "search isn't built")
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

test("a host that doesn't answer reads as Offline, with no last-seen time made up", () => {
  assert.equal(hubBot(profile("p1", "Hermes", 1), false).status, "Offline")
  assert.equal(hubBot(profile("p1", "Hermes", 1), true).status, undefined)
})
