/**
 * The Chat row's unread badge: the one news the app's sidebar carries once the Bots section is gone
 * (ADR 0182).
 *
 * The row wears the dot an unread chat's row wears — `data-unread`, in the info blue, on the row's
 * mark — when any row the Chat list draws is unread on this device: every enabled bot's chats and the
 * rooms they seat, a run while the bar's switch shows runs, and a Main never, since the list draws
 * none. It is the same rule and the same clock the rest of the app reads a dot by: the record's own
 * `updatedAt`, which an arrival moves, against this device's read mark (`isUnread`), so a chat read up
 * to its newest turn is no news at all, and one this device has never opened holds no mark to be past.
 *
 * Every case draws the sidebar itself over a seeded device, so the row is read where a reader reads
 * it: the table's own Chat row, with nothing else on screen to count.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { act } from "react"
import { MemoryRouter } from "react-router"

import { ConversationList } from "@/components/conversation-list"
import { db, saveAppearance, type Conversation, type Profile } from "@/lib/db"
import { markRead } from "@/lib/read-marks"

import { botProfile, json, mount, seedSettings, until, wordsOf } from "./component-kit.tsx"

const bot = botProfile("sidebar-unread", {
  id: "bot-1",
  name: "Mainly",
  hermesProfile: "main",
})

/** The sidebar over an empty screen, which is the whole of what a case reads. */
const screen = () => (
  <MemoryRouter initialEntries={["/"]}>
    <ConversationList />
  </MemoryRouter>
)

/** The Chat row, by the address the table gives it. */
const chatRow = () => document.querySelector('a[href="/chat"]')
/** The row's unread mark, as the list draws it. */
const dotted = () => Boolean(chatRow()?.querySelector("[data-unread]"))

/** A chat's record: nothing has to have been said in it for the badge's clock to have moved. */
const chatOf = (patch: Partial<Conversation> & { id: string; profileId: string }) =>
  ({
    title: "A chat",
    hermesSessionId: `gots-${patch.id}`,
    createdAt: 1,
    updatedAt: 500,
    changedAt: 1,
    ...patch,
  }) as Conversation

/** A device with these bots and nothing else on it, and a host that answers nothing. */
async function reset(profiles: Profile[] = [bot]) {
  await seedSettings({ activeProfileId: bot.id })
  await db.profiles.clear()
  await db.profiles.bulkPut(profiles)
  await db.conversations.clear()
  await db.messages.clear()
  await db.drafts.clear()
  await db.roomLog.clear()
  globalThis.fetch = async () => json({})
}

test("a drawn chat newer than this device's mark dots the Chat row", async () => {
  await reset()
  await db.conversations.put(chatOf({ id: "chat-1", profileId: bot.id }))
  markRead("chat-1", 100)
  await mount(screen(), async () => {
    await until(async () => Boolean(chatRow()), "the Chat row")
    await until(dotted, "the row's mark")
    const dot = chatRow()?.querySelector("[data-unread]")
    assert.ok(dot, "the row wears the mark")
    assert.ok(dot.classList.contains("bg-info"), "in the blue an unread chat's row wears")
    assert.ok(dot.parentElement?.querySelector("svg"), "on the row's mark")
    assert.equal(dot.getAttribute("aria-hidden"), "true", "the mark is the dot, so words carry it")
    assert.ok(wordsOf(chatRow()).includes("New activity"), "and the words say it")
  })
})

test("a chat read up to its newest turn, never opened here, or never spoken in, draws no dot", async () => {
  await reset()
  await db.conversations.bulkPut([
    chatOf({ id: "read", profileId: bot.id, updatedAt: 500 }),
    // A chat this device has never opened holds no mark, so nothing is behind one.
    chatOf({ id: "unmarked", profileId: bot.id, updatedAt: 600 }),
    // A chat nothing has been said in is no row of the list at all (ADR 0158), so it is no news.
    chatOf({ id: "unstarted", profileId: bot.id, createdAt: 700, updatedAt: 700 }),
  ])
  markRead("read", 500)
  markRead("unstarted", 100)
  await mount(screen(), async () => {
    await until(async () => Boolean(chatRow()), "the Chat row")
    assert.equal(dotted(), false, "activity at or behind the mark is read")
  })
})

test("reading the chat clears the row's dot", async () => {
  await reset()
  await db.conversations.put(chatOf({ id: "clear", profileId: bot.id }))
  markRead("clear", 100)
  await mount(screen(), async () => {
    await until(dotted, "the dot before the chat is read")
    await act(async () => markRead("clear", 500))
    await until(async () => !dotted(), "the dot to clear once the thread is read")
  })
})

test("a disabled bot's chat, and a Main, are no news the Chat row carries", async () => {
  // A bot turned off here draws no rows of the list, so its chats are nothing the Chat row's badge
  // leads to; and a Main is no row of the list at all (ADR 0182), whatever arrived in it.
  await reset([{ ...bot, disabled: true }])
  await db.conversations.put(chatOf({ id: "off-bot", profileId: bot.id }))
  markRead("off-bot", 100)
  await mount(screen(), async () => {
    await until(async () => Boolean(chatRow()), "the Chat row")
    assert.equal(dotted(), false, "a disabled bot's chat is drawn nowhere")
  })

  await reset()
  await db.conversations.put(chatOf({ id: "main", profileId: bot.id, main: true }))
  markRead("main", 100)
  await mount(screen(), async () => {
    await until(async () => Boolean(chatRow()), "the Chat row")
    assert.equal(dotted(), false, "a Main spends no row of the list")
  })
})

test("a run is news while the bar's switch shows runs, and none while it is hidden", async () => {
  await reset()
  await db.conversations.put(
    chatOf({ id: "run-1", profileId: bot.id, routine: true, line: "A routine ran" }),
  )
  markRead("run-1", 100)
  await mount(screen(), async () => {
    await until(dotted, "the dot the run draws while runs are shown")
    await act(async () => saveAppearance({ routineRuns: false }))
    await until(async () => !dotted(), "the dot to go with the runs it counted")
    await act(async () => saveAppearance({ routineRuns: true }))
    await until(dotted, "and to come back with them")
  })
})

test("a room the list draws is news like a chat", async () => {
  await reset()
  await db.conversations.put({
    ...chatOf({ id: "room-1", profileId: bot.id }),
    room: {
      id: "room-1",
      members: [{ memberId: "m1", profile: "main", handle: "main", displayName: "Mainly" }],
    },
    roomNeeds: { at: 500 },
  })
  markRead("room-1", 100)
  await mount(screen(), async () => {
    await until(dotted, "the dot a room's news draws")
  })
})
