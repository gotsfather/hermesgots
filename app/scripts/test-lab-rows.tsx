/**
 * The two lab switches live in Developer Settings (ADR 0198): GenUI, whose value is the bot's host
 * record, and Meetings, whose value is this device's own key — each wearing the Labs mark, which is
 * a label for a feature still being built rather than a switch that turns one off. The Labs page is
 * gone, so its address lands on the settings menu like any section this build no longer has.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter, Route, Routes } from "react-router"

import { db } from "@/lib/db"
import { SettingsPage } from "@/routes/settings"
import {
  Path,
  absentText,
  botProfile,
  click,
  find,
  findAll,
  mount,
  path,
  seedSettings,
  settle,
  until,
} from "./component-kit.tsx"
import { host } from "./openui-kit.tsx"

const at = (entry: string) => (
  <MemoryRouter initialEntries={[entry]}>
    <Path />
    <Routes>
      <Route path="/settings/:section?/:botId?/:tab?/:sub?" element={<SettingsPage />} />
    </Routes>
  </MemoryRouter>
)

const MEETINGS = "Meetings"
const GENUI = "GenUI (Powered by OpenUI)"
const COMPOSER = "Composer Model Picker"

const rowOf = (title: string) =>
  findAll("label").find((one) => (one.textContent ?? "").includes(title)) ?? null
const switchOf = (title: string) => rowOf(title)?.querySelector('[role="switch"]') ?? null
const checkedOf = (title: string) => switchOf(title)?.getAttribute("aria-checked")

/** The Developer page with a bot whose host answers, which is what GenUI's row reads. */
async function developer(withHost: ReturnType<typeof host>, body: () => Promise<void>) {
  globalThis.fetch = withHost.fetch
  await seedSettings({ developer: true, activeProfileId: "bot-1" })
  await db.profiles.put(botProfile("developer"))
  await mount(at("/settings/developer"), body)
}

test("the Labs page is gone, and its address lands on the settings menu", async () => {
  await seedSettings({ developer: false })
  await mount(at("/settings/lab"), async () => {
    await settle()
    assert.equal(path(), "/settings", "the address is no section this build has")
    assert.equal(
      Boolean(find('a[href="/settings/lab"]')),
      false,
      "and the menu offers no way to it",
    )
    assert.ok(find('a[href="/settings/data"]'), "the menu it landed on is still the menu")
    absentText("p", "Try experimental features")
  })
})

test("Developer holds both lab switches under Composer Model Picker, wearing the pill", async () => {
  const fake = host()
  await developer(fake, async () => {
    await until(async () => Boolean(switchOf(GENUI)), "GenUI's row")
    assert.ok(switchOf(MEETINGS), "and Meetings'")
    for (const title of [GENUI, MEETINGS])
      assert.equal(
        Boolean(rowOf(title)?.textContent?.includes("Labs")),
        true,
        `${title} wears the pill`,
      )
    const order = findAll("label").map((row) => row.textContent ?? "")
    const at = (title: string) => order.findIndex((one) => one.includes(title))
    assert.ok(at(COMPOSER) < at(GENUI), "GenUI stands directly under Composer Model Picker")
    assert.ok(at(GENUI) < at(MEETINGS), "and Meetings under GenUI")
  })
})

test("GenUI is the host's record: read once on open, written once by a press", async () => {
  const fake = host({ enabled: true })
  await developer(fake, async () => {
    await until(async () => checkedOf(GENUI) === "true", "the host's value")
    assert.deepEqual(
      fake.calls.filter((call) => call.path.endsWith("/openui")).map((call) => call.method),
      ["GET"],
      "one read, of the host's switch",
    )
    await click(switchOf(GENUI))
    await until(async () => fake.state.enabled === false, "the write")
    assert.deepEqual(
      fake.calls
        .filter((call) => call.method === "POST" && call.path.endsWith("/openui"))
        .map((call) => [call.path, call.body]),
      [["/api/plugins/gots/openui", { enabled: false }]],
      "one write, of the one field the route takes",
    )
    assert.equal(checkedOf(GENUI), "false", "the row shows what the host now holds")
  })
})

test("the Meetings switch is off until it is switched on, and writes its own key", async () => {
  await developer(host(), async () => {
    await until(async () => checkedOf(MEETINGS) === "false", "off with nothing stored")
    await click(switchOf(MEETINGS))
    assert.equal(checkedOf(MEETINGS), "true", "and on once it is")
    assert.equal((await db.settings.get("settings"))?.meetings, true, "the device kept Meetings")
  })
})
