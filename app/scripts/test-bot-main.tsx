/**
 * A bot's doorway, `/b/<bot>`: it opens the bot's **Main**, and where this device holds none it asks
 * the host for that bot's chat list once — the read that makes the plugin mint a Main — and opens the
 * one that answer names (ADR 0182 left a Main with no door but its address; the Chat list's strip is
 * what presses it).
 *
 * Three cases, and they are the whole of the rule:
 *
 * - a host that answers a list carrying a Main: the door lands on it;
 * - a host that answers with no Main: the door asks once and lands the app's Chat list, which is where
 *   a bot with no Main landed before there was a mint to ask for;
 * - a host the last chat-list pass could not reach: the door asks nothing and lands the list at once,
 *   since a bot known to be away would otherwise stand blank for the merge's own bound.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter } from "react-router"

import { AppRoutes } from "@/App"
import { CHATS_PATH } from "@/lib/chat-layout"
import { db, type Profile } from "@/lib/db"
import { syncChatsOf } from "@/lib/sync"

import { Nav, Path, botProfile, json, mount, path, seedSettings, settle, until } from "./component-kit.tsx"

/** The record a Main is, as the plugin lays it over a list: one chat of the bot's, flagged `main`. */
const mainRecord = (session: string) => ({
  at: 1_700_000_000_000,
  value: {
    title: "Bot Chat",
    hermesSessionId: session,
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_000_000,
    main: true,
  },
})

/** How many times the door has asked a host for its chat list. */
let chats = 0

/**
 * A host answering the one route the merge reads, with `list` as its chat list; `away` answers nothing
 * at all, the way a bot that is not there does.
 */
const host =
  (list: Record<string, unknown>, away = false): typeof fetch =>
  (async (input: RequestInfo | URL) => {
    const url = new URL(String(input))
    if (away) throw new TypeError("fetch failed")
    if (url.pathname.endsWith("/plugins/gots/info"))
      return json({ name: "gots", features: ["chats", "draft_text", "room_marks"] })
    if (url.pathname.endsWith("/plugins/gots/chats")) {
      chats += 1
      return json({ object: "gots.chats", chats: list })
    }
    return json({})
  }) as typeof fetch

/** One bot on a host of its own, and a device holding nothing else. */
async function device(bot: Profile) {
  await seedSettings({ activeProfileId: bot.id })
  await db.profiles.clear()
  await db.profiles.put(bot)
  await db.conversations.clear()
  await db.messages.clear()
  chats = 0
}

const doorway = (bot: Profile) => (
  <MemoryRouter initialEntries={[`/b/${bot.id}`]}>
    <Path />
    <Nav />
    <AppRoutes />
  </MemoryRouter>
)

test("a bot's doorway opens the Main its host answers", async () => {
  const bot = botProfile("minting", {
    id: "bot-mint",
    botId: "crumb",
    name: "Alpha",
    hermesProfile: "alpha",
    createdAt: 1,
  })
  await device(bot)
  globalThis.fetch = host({ "main-mint-1": mainRecord("session-1") })
  await mount(doorway(bot), async () => {
    await until(async () => path() === "/c/main-mint-1", "the bot's Main")
    assert.equal(chats, 1, "the host asked for its list once")
    const main = await db.conversations.get("main-mint-1")
    assert.equal(main?.main, true, "and the record it answered landed as the bot's Main")
  })
})

test("a bot whose host names no Main lands the Chat list", async () => {
  const bot = botProfile("mainless", {
    id: "bot-none",
    botId: "bubble",
    name: "Beta",
    hermesProfile: "beta",
    createdAt: 2,
  })
  await device(bot)
  globalThis.fetch = host({})
  await mount(doorway(bot), async () => {
    await until(async () => path() === CHATS_PATH, "the app's Chat list")
    assert.equal(chats, 1, "asked once, not again for the list it landed on")
  })
})

test("a bot the last pass found away lands the list without asking again", async () => {
  const bot = botProfile("away", {
    id: "bot-away",
    botId: "pixel",
    name: "Gamma",
    hermesProfile: "gamma",
    createdAt: 3,
  })
  await device(bot)
  globalThis.fetch = host({}, true)
  // The pass that finds it away is the one the app makes on its own, asked here directly so the door
  // is opened onto a device that already knows.
  await syncChatsOf([bot.id])
  await settle()
  chats = 0
  await mount(doorway(bot), async () => {
    await until(async () => path() === CHATS_PATH, "the Chat list it lands")
    assert.equal(chats, 0, "and no read of a host the device knows is away")
  })
})
