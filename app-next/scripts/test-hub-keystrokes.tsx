/**
 * A key typed in Chat draws the box and nothing above it. The bot's hub draws every place, so the
 * composer's words held in the hub's state re-ran all of them on every key (32 ms of work a key on a
 * phone-speed CPU). This holds the hub to drawing only when something it shows changes.
 */
import { countRenders } from "./component-renders.mjs"

import assert from "node:assert/strict"
import test from "node:test"
import { act } from "react"
import { MemoryRouter, Route, Routes } from "react-router"

import { db, type Profile } from "@/lib/db"
import { BotHubScreen } from "@/screens/bot-hub"
import { find, mount, settle } from "./component-kit"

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

async function type(words: string) {
  const box = find('textarea[aria-label="Message Hermes"]') as HTMLTextAreaElement
  assert.ok(box, "Hermes's composer is on screen")
  const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set
  for (let at = 1; at <= words.length; at += 1)
    await act(async () => {
      set?.call(box, words.slice(0, at))
      box.dispatchEvent(new Event("input", { bubbles: true }))
    })
  await settle()
}

test("typing in Chat draws the composer, not the hub", async () => {
  await db.profiles.bulkPut([bot])
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/chat"]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await settle()
      const hub = countRenders("BotHubFor")
      const box = countRenders("PromptForm")

      await type("plan")
      assert.equal(
        (find('textarea[aria-label="Message Hermes"]') as HTMLTextAreaElement).value,
        "plan",
        "the box holds what was typed",
      )
      assert.ok(box() >= 4, `the composer drew for each key (${box()} times)`)
      assert.equal(hub(), 0, `the hub drew ${hub()} times for 4 keys`)

      // The count moves when the hub has to draw: a new message box after "/" opens the pick menu,
      // which the hub draws. Without this, a counter that never counts would pass the check above.
      await type("plan /")
      assert.ok(hub() > 0, "the hub draws when what it shows changes")
    },
  )
  await db.profiles.clear()
})
