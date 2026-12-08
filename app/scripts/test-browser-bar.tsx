/**
 * The browser screen's bar is a browser's (ADR 0228): back, the page's address with the refresh
 * inside it, and the `…` menu that holds what a browser keeps behind it.
 *
 * The address and the refresh are one control, which is the point — the field that moves the page is
 * the one place a reader looks for it, and the reload sits at its end where a browser puts it. The
 * page back a browser's arrow would send is the menu's, because the screen's own back control leaves
 * for the bot's Browser tab (ADR 0226) and a thumb must not lose the way out.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter, Route, Routes } from "react-router"

import { db, type Profile } from "@/lib/db"
import { BrowserPage } from "@/routes/browser"

import {
  botProfile,
  click,
  find,
  findAll,
  json,
  mount,
  Path,
  path,
  seedSettings,
  until,
  withToasts,
  wordsOf,
} from "./component-kit.tsx"

/** What the host answers: a live page, 16:9 as the pump now pins it, with nothing painted. */
const page = () => ({
  object: "gots.browser",
  alive: true,
  url: "about:blank",
  title: "Example",
  viewport: { w: 1280, h: 720 },
  control: "bot",
  frame_url: "",
})

/** A bot on a host of its own, answering the browser's routes and recording every input sent. */
async function device(bot: Profile) {
  await seedSettings({ activeProfileId: bot.id })
  await db.profiles.clear()
  await db.profiles.put(bot)
  const sent: unknown[] = []
  let holder: "bot" | "human" = "bot"
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    if (url.pathname.endsWith("/plugins/gots/info"))
      return json({ name: "gots", features: ["browser"] })
    if (url.pathname.endsWith("/browser/input")) {
      sent.push((JSON.parse(String(init?.body ?? "{}")) as { action?: unknown }).action)
      return json({ object: "gots.browser.input", type: null, control: holder })
    }
    if (url.pathname.endsWith("/browser/control")) {
      // The host keeps the holder it was given and answers it, as the plugin's own route does.
      const body = JSON.parse(String(init?.body ?? "{}")) as { control?: string }
      holder = body.control === "human" ? "human" : "bot"
      sent.push({ control: holder })
      return json({ object: "gots.browser.control", control: holder })
    }
    return json({ ...page(), control: holder })
  }) as typeof fetch
  return sent
}

const screen = (bot: Profile) => (
  <MemoryRouter initialEntries={[`/browser?bot=${bot.id}`]}>
    <Routes>
      <Route path="/browser" element={<BrowserPage botId={bot.id} />} />
      <Route path="*" element={<Path />} />
    </Routes>
  </MemoryRouter>
)

const bar = () => find("header") as HTMLElement | null
const address = () => find('input[aria-label="Address"]')
const reload = () => find('button[aria-label="Reload"]')
const menuTrigger = () => find('button[aria-label="Browser options"]')
const fab = () => find("[data-browser-mode]")
const mode = () => fab()?.getAttribute("data-browser-mode")

/** The page's address in the field, which is how a test knows the bar has read the host. */
async function read() {
  await until(
    async () => (address() as HTMLInputElement | null)?.value === "about:blank",
    "the page's address in the bar",
  )
}

test("the address holds the refresh inside the bar", async () => {
  const bot = botProfile("browsed", { id: "bot-bar", botId: "crumb", createdAt: 5 })
  const sent = await device(bot)

  await mount(screen(bot), async () => {
    await read()
    assert.ok(bar()?.contains(address()), "the address stands on the bar, not under it")
    assert.ok(bar()?.contains(reload()), "the refresh stands inside the bar too")
    assert.ok(
      address()?.parentElement?.contains(reload()),
      "the refresh sits in the address's own field, at its end",
    )

    await click(reload())
    await until(async () => sent.length === 1, "the reload posted")
    assert.deepEqual(sent[0], { type: "reload" })
  })
})

test("the menu holds a page back, and that is what it sends", async () => {
  const bot = botProfile("browsed", { id: "bot-bar", botId: "crumb", createdAt: 6 })
  const sent = await device(bot)

  await mount(screen(bot), async () => {
    await read()
    await until(async () => Boolean(menuTrigger()), "the bar's `…`")
    await click(menuTrigger())
    await until(async () => findAll('[role="menuitem"]').length > 0, "the menu to open")
    const rows = findAll('[role="menuitem"]')
    assert.equal(wordsOf(rows[0]), "Back a page")

    await click(rows[0])
    await until(async () => sent.length === 1, "the page back posted")
    assert.deepEqual(sent[0], { type: "back" })
  })
})

test("the bar's back control still leaves for the bot's Browser tab", async () => {
  const bot = botProfile("browsed", { id: "bot-bar", botId: "crumb", createdAt: 7 })
  await device(bot)

  await mount(screen(bot), async () => {
    await read()
    await click(find('button[aria-label="Back"]'))
    await until(async () => path() === `/settings/bots/${bot.id}/browser`, "the way out")
  })
})

test("the FAB hands the browser over, and says which way it went", async () => {
  const bot = botProfile("browsed", { id: "bot-bar", botId: "crumb", createdAt: 8 })
  const sent = await device(bot)

  await withToasts(async (said) => {
    await mount(screen(bot), async () => {
      await read()
      await until(async () => mode() === "bot", "the FAB saying the bot drives")
      assert.match(
        fab()?.getAttribute("aria-label") ?? "",
        /take the browser over/,
        "the FAB says what pressing it does",
      )

      await click(fab())
      await until(async () => mode() === "human", "the FAB saying you drive")
      assert.deepEqual(sent.at(-1), { control: "human" }, "the takeover reaches the host")
      await until(async () => said.includes("You have control"), "the toast saying so")

      await click(fab())
      await until(async () => mode() === "bot", "the FAB handed back")
      assert.deepEqual(sent.at(-1), { control: "bot" }, "the hand-back reaches the host")
      await until(async () => said.includes("The bot is in control"), "the toast saying it is back")
    })
  })
})
