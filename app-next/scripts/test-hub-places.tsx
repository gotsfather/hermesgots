/**
 * A bot's hub runs a place's hook from the place's first visit, not before: opening one chat (as
 * Lineup does, with a fresh hub each time) used to run every place's hook on every draw. A place
 * that has been drawn stays mounted, so what it holds is still there when you come back to it.
 */
import { countRenders } from "./component-renders.mjs"

import assert from "node:assert/strict"
import test from "node:test"
import { act } from "react"
import { MemoryRouter, Route, Routes } from "react-router"

import { setLayout } from "@/lib/layout-choice"
import { db, type Profile } from "@/lib/db"
import { BotHubScreen } from "@/screens/bot-hub"
import { click, find, mount, settle } from "./component-kit"

setLayout("spotlight")

// Hosts that never answer, so a test doesn't wait on the network.
globalThis.fetch = () => new Promise(() => undefined)

const bot: Profile = {
  id: "p1",
  name: "Hermes",
  baseUrl: "https://p1.invalid/v1",
  apiKey: "",
  model: "",
  botId: "p1",
  createdAt: 1,
  updatedAt: 1,
}

async function type(box: HTMLTextAreaElement, words: string) {
  assert.ok(box, "the box is on screen")
  const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set
  await act(async () => {
    set?.call(box, words)
    box.dispatchEvent(new Event("input", { bubbles: true }))
  })
  await settle()
}

const place = (name: string) => find(`nav[aria-label="Places"] button[aria-label="${name}"]`)

test("a place's hook runs from its first visit, and the place stays once drawn", async () => {
  await db.profiles.bulkPut([bot])
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/chat"]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await settle()
      const places = countRenders("Place")
      const hub = countRenders("BotHubFor")

      await type(find('textarea[aria-label="Message Hermes"]') as HTMLTextAreaElement, "/")
      assert.ok(hub() > 0, "the hub drew")
      assert.equal(places(), 0, "no place other than Chat ran while Chat was the page")

      await click(place("Canvas"))
      assert.equal(find("main h1")?.textContent, "Canvas", "Canvas opened")
      assert.ok(places() > 0, "Canvas runs once it is visited")

      // Back on Chat, Canvas stays: it draws with the hub, drawing nothing, and keeps its state.
      await click(place("Chat"))
      const left = places()
      await type(find('textarea[aria-label="Message Hermes"]') as HTMLTextAreaElement, "plan /")
      assert.ok(places() > left, "Canvas is still there, kept, while Chat is the page")
    },
  )
  await db.profiles.clear()
})
