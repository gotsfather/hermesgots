/**
 * A bot's files, on its profile: three cards that open the file whole, a field that saves what was
 * typed through the bot's host, and a back that asks before it throws unsaved words away.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter, Route, Routes } from "react-router"

import { db } from "@/lib/db"
import { SettingsPage } from "@/routes/settings"
import {
  Path,
  botProfile,
  click,
  find,
  findAll,
  json,
  mount,
  path,
  seedSettings,
  type,
  until,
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

/** A bot whose host answers the profile's files, and records what a save sent it. */
async function seedWithFiles() {
  await seedSettings({ activeProfileId: "bot-1" })
  const bot = botProfile("files", { id: "bot-1", seenAt: Date.now() })
  await db.profiles.clear()
  await db.profiles.put(bot)
  const sent: { id: string; text: string }[] = []
  let files = [
    { id: "soul", path: "SOUL.md", text: "You are Muse.", modified: Date.UTC(2026, 10, 16) },
    { id: "user", path: "memories/USER.md", text: "The reader is Jack.", modified: null },
    { id: "memory", path: "memories/MEMORY.md", text: "", modified: null },
  ]
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input))
    if (!url.pathname.endsWith("/plugins/gots/profile-files"))
      return json({ error: { message: "no route" } }, 404)
    if (init?.method === "POST") {
      const body = JSON.parse(String(init.body)) as { id: string; text: string }
      sent.push(body)
      files = files.map((one) =>
        one.id === body.id ? { ...one, text: body.text, modified: Date.UTC(2026, 11, 7) } : one,
      )
      return json({ files })
    }
    return json({ files })
  }) as unknown as typeof fetch
  return { sent }
}

test("the profile's three file cards open the file whole", async () => {
  await seedWithFiles()
  await mount(settings("/settings/bots/bot-1/profile"), async () => {
    await until(
      async () => findAll("[data-profile-file-card]").length === 3,
      "the three cards",
    )
    assert.deepEqual(
      findAll("[data-profile-file-card]").map((one) => one.getAttribute("data-profile-file-card")),
      ["soul", "user", "memory"],
      "soul, user and memory, in the order the host lists them",
    )
    assert.match(wordsOf(find('[data-profile-file-card="soul"]')), /Soul/)
    assert.match(wordsOf(find('[data-profile-file-card="soul"]')), /11\/16\/2026/)
    assert.match(wordsOf(find('[data-profile-file-card="user"]')), /Not written yet/)

    await click(find('[data-profile-file-card="soul"]'))
    assert.equal(path(), "/settings/bots/bot-1/bot/soul", "the file has an address of its own")
    await until(async () => Boolean(find("#profile-file-soul")), "the field")
    assert.equal(
      (find("#profile-file-soul") as HTMLTextAreaElement).value,
      "You are Muse.",
      "holding its words",
    )
  })
})

test("Save writes the file through the bot's host, and the card says when", async () => {
  const { sent } = await seedWithFiles()
  await mount(settings("/settings/bots/bot-1/bot/soul"), async () => {
    await until(async () => Boolean(find("#profile-file-soul")), "the field")
    await type(find("#profile-file-soul") as HTMLTextAreaElement, "You are Muse, and you are kind.")
    await click(buttonNamed("Save"))
    await until(async () => sent.length === 1, "the write")
    assert.deepEqual(sent[0], {
      id: "soul",
      text: "You are Muse, and you are kind.",
    })
    // The write's own answer is the list the profile draws, so the card says the new date.
    await click(find('[data-profile-tab="profile"]'))
    await until(
      async () => /12\/7\/2026/.test(wordsOf(find('[data-profile-file-card="soul"]'))),
      "the card's new date",
    )
  })
})

test("a back that would throw unsaved words away asks first", async () => {
  await seedWithFiles()
  await mount(settings("/settings/bots/bot-1/bot/soul"), async () => {
    await until(async () => Boolean(find("#profile-file-soul")), "the field")
    await type(find("#profile-file-soul") as HTMLTextAreaElement, "Half a thought")
    await click(find('button[aria-label="Close"]'))
    assert.ok(find("[role='alertdialog']"), "the back asks")
    await click(
      findAll("[role='alertdialog'] button").find((one) => wordsOf(one) === "Keep editing") ?? null,
    )
    assert.equal(path(), "/settings/bots/bot-1/bot/soul", "keeping the edit stays in it")
  })
})

test("a tab press asks before it throws an editor's words away", async () => {
  await seedWithFiles()
  await mount(settings("/settings/bots/bot-1/bot/soul"), async () => {
    await until(async () => Boolean(find("#profile-file-soul")), "the field")
    await type(find("#profile-file-soul") as HTMLTextAreaElement, "Half a thought")
    await click(find('[data-profile-tab="approvals"]'))
    assert.ok(find("[role='alertdialog']"), "the tab press asks first")
    assert.equal(path(), "/settings/bots/bot-1/bot/soul", "and the editor stays where it was")

    await click(
      findAll("[role='alertdialog'] button").find((one) => wordsOf(one) === "Discard") ?? null,
    )
    assert.equal(path(), "/settings/bots/bot-1/approvals", "discarding moves to the tab asked for")
  })
})

test("a host that can't read the files says so rather than opening nothing", async () => {
  await seedSettings({ activeProfileId: "bot-1" })
  await db.profiles.clear()
  await db.profiles.put(botProfile("files-away", { id: "bot-1" }))
  globalThis.fetch = (async () => json({ error: { message: "no route" } }, 404)) as unknown as typeof fetch
  await mount(settings("/settings/bots/bot-1/profile"), async () => {
    await until(
      async () => Boolean(find('[data-profile-empty="profile"]')),
      "the sentence",
    )
    assert.equal(
      wordsOf(find('[data-profile-empty="profile"]')),
      "This bot's host can't open its files.",
    )
    assert.equal(findAll("[data-profile-file-card]").length, 0, "and no card to press")
  })
})

/** A button by the words it shows. */
function buttonNamed(name: string) {
  return findAll("button").find((one) => wordsOf(one) === name) ?? null
}
