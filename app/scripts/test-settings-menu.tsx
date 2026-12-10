/**
 * Settings names no bot any more: its menu is the app's sections alone, and a bot's own settings open
 * at their address — which is where its Main chat's header leads — rather than from a row here.
 *
 * The second case is what keeps the address honest: the menu stopped listing bots, so nothing but the
 * chat's header and a typed or kept address opens a bot's page, and it must still open.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter, Route, Routes } from "react-router"

import { db } from "@/lib/db"
import { SettingsPage } from "@/routes/settings"

import {
  absent,
  absentText,
  atMode,
  botProfile,
  find,
  findText,
  json,
  mount,
  seedSettings,
  until,
  wordsOf,
} from "./component-kit.tsx"

const screen = (entry: string) => (
  <MemoryRouter initialEntries={[entry]}>
    <Routes>
      <Route path="/settings/:section?/:botId?/:tab?" element={<SettingsPage />} />
    </Routes>
  </MemoryRouter>
)

/** Two bots this device holds, and a host that answers nothing of its own. */
async function seed() {
  await seedSettings({ activeProfileId: "bot-1" })
  await db.profiles.clear()
  await db.profiles.bulkPut([
    botProfile("menu", { id: "bot-1", botId: "crumb", name: "Alpha", createdAt: 1 }),
    botProfile("menu", { id: "bot-2", botId: "bubble", name: "Beta", createdAt: 2 }),
  ])
  globalThis.fetch = (async () => json({})) as typeof fetch
}

test("the Settings menu lists no bots, and no way to link one", async () => {
  await seed()
  await atMode(390, false, async () => {
    await mount(screen("/settings"), async () => {
      await until(async () => Boolean(find('a[href="/settings/appearance"]')), "the menu's rows")
      absent('a[href^="/settings/bots/"]', "no bot's row stands on the menu")
      absentText("a, button", "Link a host")
      assert.ok(
        wordsOf(find('a[href="/settings/appearance"]')).includes("Appearance"),
        "and the app's own sections stand where they did",
      )
    })
  })
})

test("a bot's profile still opens at its own address", async () => {
  await seed()
  await atMode(390, false, async () => {
    await mount(screen("/settings/bots/bot-1"), async () => {
      await until(async () => Boolean(find("[data-bot-profile]")), "the bot's profile")
      assert.ok(findText("h1", "Alpha"), "titled as the bot's own name")
      await mount(screen("/settings/bots/bot-1/advanced"), async () => {
        await until(async () => Boolean(find("[data-bot-settings-list]")), "the pages")
        assert.ok(findText("h1", "Alpha"), "and its settings pages list under Advanced")
      })
    })
  })
})
