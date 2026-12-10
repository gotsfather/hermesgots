/**
 * Settings names no bot on its menu: its hosts do (ADR 0248). The group between the account and
 * Appearance lists every host the device's bots stand on and links another; a host's page lists its
 * bots, each switched in place and opened by the rest of its row; and with two hosts Connect all
 * hands each host its whole share in one request the host finishes on its own.
 *
 * A bot's page still opens at its address, which its Main chat's header and a host's row lead to.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter, Route, Routes } from "react-router"

import { db } from "@/lib/db"
import { SettingsPage } from "@/routes/settings"

import {
  absent,
  atMode,
  botProfile,
  click,
  find,
  findAll,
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

test("the Settings menu lists hosts, not bots, between the account and Appearance", async () => {
  await seed()
  await atMode(390, false, async () => {
    await mount(screen("/settings"), async () => {
      await until(
        async () => Boolean(find('a[href="/settings/hosts/menu.test"]')),
        "the host's row",
      )
      absent('a[href^="/settings/bots/"]', "no bot's row stands on the menu")
      assert.equal(
        wordsOf(find('a[href="/settings/hosts/menu.test"]')),
        "menu.test2 bots",
        "the host by its name, over how many bots it serves",
      )
      assert.ok(findText("button", "Link a host"), "and a way to link another")
      const groups = findAll("[data-settings-group]")
      const hosts = groups.findIndex((g) => g.querySelector('a[href^="/settings/hosts/"]'))
      const appearance = groups.findIndex((g) => g.querySelector('a[href="/settings/appearance"]'))
      assert.ok(hosts >= 0 && hosts < appearance, "standing above Appearance")
      absent("[data-connect-all]", "one host has nothing to connect")
      absent('a[href="/settings/peers"]', "and the old Hermes peers screen is gone")
    })
  })
})

test("a host's page switches its bots in place and opens each one's profile", async () => {
  await seed()
  const asked: { url: string; method: string; body: string; keepalive?: boolean }[] = []
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    asked.push({
      url: String(input),
      method: init?.method ?? "GET",
      body: String(init?.body ?? ""),
      keepalive: init?.keepalive,
    })
    return json({})
  }) as typeof fetch
  await atMode(390, false, async () => {
    await mount(screen("/settings/hosts/menu.test"), async () => {
      await until(async () => findAll('[role="switch"]').length === 2, "a switch per bot")
      assert.ok(findText("h1", "menu.test"), "titled by the host")
      absent('[aria-label="Sync now"]', "a host of bots added by hand has no plugin to sync")
      await click(find('[aria-label="Beta enabled"]'))
      await until(async () => Boolean((await db.profiles.get("bot-2"))?.disabled), "Beta off")
      const patch = asked.find((one) => one.method === "PATCH" && one.url.includes("route=bots"))
      assert.ok(patch, "the registry told")
      assert.equal(patch?.body, JSON.stringify({ enabled: false }))
      assert.equal(patch?.keepalive, true, "kept alive, so the app closing loses nothing")
      await click(findText("button", "Alpha"))
      await until(async () => Boolean(find("[data-bot-profile]")), "Alpha's profile")
      assert.ok(find('button[aria-label="Back"]'), "with a back, not a close")
    })
  })
})

test("with two hosts, Connect all hands each host its share and Sync now asks the host", async () => {
  await seedSettings({ activeProfileId: "bot-1" })
  await db.profiles.clear()
  await db.profiles.bulkPut([
    botProfile("one", { id: "bot-1", botId: "crumb", name: "Alpha", hostId: "h-one" }),
    botProfile("two", { id: "bot-2", botId: "bubble", name: "Beta", hostId: "h-two" }),
  ])
  const asked: { url: string; method: string; body: string; keepalive?: boolean }[] = []
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    asked.push({
      url,
      method: init?.method ?? "GET",
      body: String(init?.body ?? ""),
      keepalive: init?.keepalive,
    })
    if (url.endsWith("/plugins/gots/info"))
      return json({ name: "gots", features: ["peers_mesh", "link_sync"] })
    if (url.endsWith("/link/sync")) return json({ queued: false }, 202)
    return json({ bots: {} })
  }) as typeof fetch
  await atMode(390, false, async () => {
    await mount(screen("/settings"), async () => {
      await until(async () => Boolean(find("[data-connect-all]")), "Connect all")
      await click(find("#connect-all-hosts"))
      await until(
        async () => asked.filter((one) => one.url.endsWith("/peers/mesh")).length === 2,
        "one request per host",
      )
      const mesh = asked.filter((one) => one.url.endsWith("/peers/mesh"))
      assert.ok(
        mesh.every((one) => one.keepalive),
        "each kept alive",
      )
      assert.deepEqual(
        mesh
          .map((one) => JSON.parse(one.body))
          .sort((a, b) => a.peers[0].name.localeCompare(b.peers[0].name)),
        [
          { connect: true, peers: [{ name: "one.test", url: "http://one.test", key: "test-key" }] },
          { connect: true, peers: [{ name: "two.test", url: "http://two.test", key: "test-key" }] },
        ],
        "each host holding the other",
      )
      assert.equal((await db.settings.get("settings"))?.syncHostPeers, true, "kept on this device")
    })
    await mount(screen("/settings/hosts/h-one"), async () => {
      await until(async () => Boolean(find('[aria-label="Sync now"]')), "a linked host's Sync now")
      await click(find('[aria-label="Sync now"]'))
      await until(
        async () => asked.some((one) => one.url.endsWith("/link/sync") && one.method === "POST"),
        "the host asked for its pass",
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
