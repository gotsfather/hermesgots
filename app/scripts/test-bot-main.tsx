/**
 * A bot's doorway, `/b/<bot>`: it opens the bot's **Main**, and where this device holds none it asks
 * the host for that bot's chat list once — the read that makes the plugin mint a Main — and opens the
 * one that answer names (ADR 0182 left a Main with no door but its address; the Chat list's strip is
 * what presses it).
 *
 * Three cases, and they are the whole of the rule:
 *
 * - a host that answers a list carrying a Main: the door lands on it;
 * - a host that answers with no Main: the door asks once, says so, and lands the bot's settings — the
 *   page the Settings menu no longer lists, and the one place its address and key can be put right;
 * - a host the last chat-list pass could not reach: the door asks nothing, says so and lands those
 *   settings at once, since a bot known to be away would otherwise stand blank for the merge's own bound.
 *
 * The page a Mainless door lands is the same under either layout, as Main is: ADR 0211's rule is the
 * order — the Main this device holds, else the Main the host answers when asked, else nothing — and
 * one generic sentence for every way it ends, since a reader does not need the door's failures told
 * apart. A chat made by the app would not be the bot's chat, so none is made.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter } from "react-router"

import { AppRoutes } from "@/App"
import { botAdvancedPath } from "@/lib/bot-tabs"
import { db, type Profile } from "@/lib/db"
import { syncChatsOf } from "@/lib/sync"

import {
  Nav,
  Path,
  botProfile,
  json,
  mount,
  path,
  seedSettings,
  settle,
  until,
  withToasts,
} from "./component-kit.tsx"

/** The one sentence a door says when it opens nothing — the same for every way it can happen. */
const NO_CHAT = "This bot's host couldn't make a chat."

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

/** How many times a host was asked for its chat list, counted before it answers, or fails to. */
let chats = 0

/**
 * A host answering the one route the merge reads, with `list` as its chat list; `away` answers nothing
 * at all, the way a bot that is not there does.
 */
const host = (list: Record<string, unknown>, away = false): typeof fetch =>
  (async (input: RequestInfo | URL) => {
    const url = new URL(String(input))
    if (url.pathname.endsWith("/plugins/gots/chats")) chats += 1
    if (away) throw new TypeError("fetch failed")
    if (url.pathname.endsWith("/plugins/gots/info"))
      return json({ name: "gots", features: ["chats", "draft_text", "room_marks"] })
    if (url.pathname.endsWith("/plugins/gots/chats"))
      return json({ object: "gots.chats", chats: list })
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

test("a bot whose host names no Main opens nothing, and lands its settings", async () => {
  const bot = botProfile("mainless", {
    id: "bot-none",
    botId: "bubble",
    name: "Beta",
    hermesProfile: "beta",
    createdAt: 2,
  })
  await device(bot)
  globalThis.fetch = host({})
  await withToasts(async (said) => {
    await mount(doorway(bot), async () => {
      await until(async () => path() === botAdvancedPath(bot.id), "the bot's settings, since there is no chat")
      assert.equal(chats, 1, "after asking its host once")
      assert.deepEqual(said, [NO_CHAT], "and one sentence saying there is no chat")
      assert.equal(
        await db.conversations.count(),
        0,
        "nothing made here: a chat of the app's is not the bot's chat",
      )
    })
  })
})

/**
 * A door whose ask could not reach the host says so rather than landing the list in silence — the same
 * sentence the door says of a bot the last pass already knew was away, since it is the same fact,
 * learned the other way round.
 */
test("a bot whose ask cannot reach its host says why it opened no chat", async () => {
  const bot = botProfile("broken", {
    id: "bot-broken",
    botId: "sunny",
    name: "Delta",
    hermesProfile: "delta",
    createdAt: 4,
  })
  await device(bot)
  globalThis.fetch = host({}, true)
  await withToasts(async (said) => {
    await mount(doorway(bot), async () => {
      await until(async () => path() === botAdvancedPath(bot.id), "the settings it lands")
      assert.equal(chats, 1, "and it did ask, once")
      assert.deepEqual(said, [NO_CHAT], "and says there is no chat to open")
    })
  })
})

test("a bot the last pass found away lands its settings without asking again", async () => {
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
  await withToasts(async (said) => {
    await mount(doorway(bot), async () => {
      await until(async () => path() === botAdvancedPath(bot.id), "the settings it lands")
      assert.equal(chats, 0, "and no read of a host the device knows is away")
      assert.deepEqual(said, [NO_CHAT], "and says there is no chat to open")
    })
  })
})

/**
 * Bot Chat v1 drew a Mainless bot's Side Chat List where the door would land it. The door answers with
 * the bot's settings there too: the page is where a bot is configured, and the layout a device draws
 * cannot decide where a reader whose bot has no chat ends up.
 */
test("a Mainless bot's door lands its settings under Bot Chat v1 too", async () => {
  const bot = botProfile("mainless-v1", {
    id: "bot-v1-none",
    botId: "wink",
    name: "Epsilon",
    hermesProfile: "epsilon",
    createdAt: 5,
  })
  await device(bot)
  await seedSettings({ activeProfileId: bot.id, botChatV1: true })
  globalThis.fetch = host({})
  await withToasts(async (said) => {
    await mount(doorway(bot), async () => {
      await until(async () => path() === botAdvancedPath(bot.id), "the settings it lands")
      assert.equal(chats, 1, "after asking its host once")
      assert.deepEqual(said, [NO_CHAT], "and says there is no chat")
    })
  })
})
