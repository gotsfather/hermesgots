/**
 * A bot's profile (ADR 0215): its face, its name and its state over one bar of five tabs, on the
 * address its settings used to be at, with the Hermes settings pages behind its `…`.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter, Route, Routes } from "react-router"

import { db } from "@/lib/db"
import { SettingsPage } from "@/routes/settings"
import {
  Path,
  absent,
  botProfile,
  click,
  find,
  findAll,
  laptop,
  mount,
  path,
  seedSettings,
  wordsOf,
} from "./component-kit.tsx"

const settings = (entry: string) => (
  <MemoryRouter initialEntries={[entry]}>
    <Path />
    <Routes>
      <Route path="/settings/:section?/:botId?/:tab?/:sub?" element={<SettingsPage />} />
    </Routes>
  </MemoryRouter>
)

/** A device holding one bot named *A bot*, and nothing else of its host. */
async function seed(name: string, patch = {}) {
  await seedSettings({ activeProfileId: "bot-1" })
  await db.profiles.clear()
  await db.profiles.put(botProfile(name, { id: "bot-1", seenAt: Date.now(), ...patch }))
}

/** The five tabs as the bar draws them, left to right. */
const tabs = () => findAll("[data-profile-tab]").map((one) => one.getAttribute("data-profile-tab"))
/** The tab the bar says is open. */
const openTab = () =>
  find('[data-profile-tab][aria-current="page"]')?.getAttribute("data-profile-tab") ?? ""
const tabNamed = (segment: string) => find(`[data-profile-tab="${segment}"]`)

test("a bot's address is its profile: its face, its name and its state over its five tabs", async () => {
  await seed("profile-shell")
  await mount(settings("/settings/bots/bot-1"), async () => {
    assert.ok(find("[data-bot-profile]"), "the bot's own address draws its profile")
    assert.deepEqual(tabs(), ["threads", "approvals", "browser", "upcoming", "profile"])
    assert.deepEqual(
      findAll("[data-profile-tab]").map((one) => one.getAttribute("aria-label")),
      ["Threads", "Approvals", "Browser", "Upcoming", "Profile"],
      "each tab says what it is, since the bar holds no words",
    )
    assert.equal(openTab(), "threads", "a bot opens on its threads")
    assert.equal(wordsOf(find("[data-bot-profile-name]")), "A bot", "its name under its face")
    assert.equal(wordsOf(find("[data-bot-profile-state]")), "Online", "and its state under that")
    absent("[data-bot-settings-list]", "no list of settings over it")
  })
})

test("each tab is an address of its own, and the bar says which one stands open", async () => {
  await seed("profile-tabs")
  await mount(settings("/settings/bots/bot-1"), async () => {
    await click(tabNamed("upcoming"))
    assert.equal(path(), "/settings/bots/bot-1/upcoming", "the tab the reader pressed")
    assert.equal(openTab(), "upcoming", "and the bar is told so")
    assert.equal(wordsOf(find("[data-profile-empty]")), "Nothing scheduled yet.")

    await click(tabNamed("threads"))
    assert.equal(path(), "/settings/bots/bot-1", "the first tab is the profile's own address")
    assert.equal(openTab(), "threads")
  })
})

test("the profile's `…` leads to the settings pages, which the address holds under Advanced", async () => {
  await seed("profile-advanced")
  await mount(settings("/settings/bots/bot-1"), async () => {
    const menu = find('button[aria-label="Advanced settings"]')
    assert.ok(menu, "the bar trails a menu")
    await click(menu)
    await click(
      findAll("[role='menuitem'], a, button").find((one) => wordsOf(one) === "Advanced settings") ??
        null,
    )
    assert.equal(path(), "/settings/bots/bot-1/advanced", "the list's own address")
    assert.ok(find("[data-bot-settings-list]"), "the settings pages, listed")
  })
})

test(
  "on a laptop the profile stands in a lane of its own rather than across the pane",
  laptop(async () => {
    await seed("profile-wide")
    await mount(settings("/settings/bots/bot-1"), async () => {
      assert.ok(find("[data-bot-profile]"), "the profile is what the address draws")
      assert.deepEqual(tabs(), ["threads", "approvals", "browser", "upcoming", "profile"])
      absent("[data-bot-settings-list]", "with no settings list forced beside it")
    })
  }),
)
