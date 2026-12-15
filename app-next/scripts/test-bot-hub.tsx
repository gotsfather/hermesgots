/**
 * The hub with real bots: it opens on the bot in the address, a tap on the face opens Roster, and a
 * pick there switches bots. Only Chat is built, so no row of places, search or Workshop shows.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter, Route, Routes } from "react-router"

import { db, type Profile } from "@/lib/db"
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
