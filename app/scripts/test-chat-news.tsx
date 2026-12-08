/**
 * A chat's dot is news, not activity: the bot's words, a question or approval it asks, or its run's
 * end. A run that is still working over its calls has nothing to read, so the row stays bare — and
 * a session leaving `runs/live` is not an end, since the host's own answer says when one landed
 * (`runs/live`'s `ended`, ADR 0220).
 *
 * The two clocks a dot was ever read from are the ones under test: the chat's own record (`updatedAt`,
 * which every dot and every sidebar badge compares against a read point) and the host's answer.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter, Route, Routes } from "react-router"

import { noteArrivals, noteChatNews, noteRunNews } from "@/lib/chat-news"
import { connectionKey } from "@/lib/connection"
import { db } from "@/lib/db"
import type { LiveRuns } from "@/lib/hermes"
import { acknowledgeRead } from "@/lib/read-state"
import { storeFor } from "@/chat-next/store"
import type { ThreadEvent } from "@/chat-next/state"
import { ChatsPage } from "@/routes/chats"

import {
  Nav,
  Path,
  botProfile,
  findAll,
  mount,
  seedChats,
  until,
} from "./component-kit.tsx"

const bot = botProfile("news")
const CHAT = "news-chat"
const SESSION = `gots-${CHAT}`

/** One `runs/live` answer: the maps the poll reads, and nothing else. */
const answer = (maps: Partial<LiveRuns> = {}): LiveRuns => ({
  sessions: {},
  runIds: {},
  waiting: {},
  subagents: {},
  waking: {},
  ended: {},
  ...maps,
})

const screen = () => (
  <MemoryRouter initialEntries={["/chat"]}>
    <Path />
    <Nav />
    <Routes>
      <Route path="chat" element={<ChatsPage />} />
      <Route path="c/:id" element={<p data-chat />} />
    </Routes>
  </MemoryRouter>
)

const rowOf = (id: string) =>
  findAll('[data-slot="chat-rows"] a[href^="/c/"]').find(
    (row) => row.getAttribute("href") === `/c/${id}`,
  ) ?? null

const dotted = () => Boolean(rowOf(CHAT)?.querySelector("[data-unread]"))
const clockOf = () => db.conversations.get(CHAT).then((chat) => chat?.updatedAt)

/**
 * A device with one chat at rest: its clock level with the reader's last look, so nothing is news
 * until something arrives. The read mark is this device's and monotonic, so every case seeds the
 * same pair and starts bare.
 */
async function seed() {
  await seedChats([{ id: CHAT, title: "Working", at: 500 }], { bots: [bot] })
  // A chat on the screen chat-next writes: its record is its only clock (its rows are the session's,
  // and none is held here), and it has been sent in, so it is a row of the list.
  await db.conversations.update(CHAT, { createdAt: 100 })
  acknowledgeRead(CHAT, 500)
}

test("a run still working over its calls is no news, even as the run map drops it", async () => {
  await seed()
  const before = await clockOf()
  await mount(screen(), async () => {
    await until(async () => Boolean(rowOf(CHAT)), "the chat's row")
    // The answer before held the run; this one doesn't, and the host reports no end: this is what a
    // run working through its tool calls looks like from the app, and it is not a dot.
    await noteRunNews(answer({ sessions: { [SESSION]: "running" } }), answer())
    assert.equal(await clockOf(), before, "the chat's clock has not moved")
    assert.equal(dotted(), false, "and the row wears no dot")
  })
})

test("a run the host says ended is news, and the same end is news once", async () => {
  await seed()
  await mount(screen(), async () => {
    await until(async () => Boolean(rowOf(CHAT)), "the chat's row")
    const end = Date.now()
    await noteRunNews(answer(), answer({ ended: { [SESSION]: end } }))
    await until(dotted, "the dot a run's end earns")
    const moved = await clockOf()
    assert.ok(moved! >= end, "the chat's clock moved to the end it was told")
    // The host answers the same end on the next poll: nothing more to say.
    await noteRunNews(answer({ ended: { [SESSION]: end } }), answer({ ended: { [SESSION]: end } }))
    assert.equal(await clockOf(), moved, "and it is not news a second time")
  })
})

test("an end the app never watched still lands when it comes back", async () => {
  await seed()
  await mount(screen(), async () => {
    await until(async () => Boolean(rowOf(CHAT)), "the chat's row")
    // Nothing answered before: the run ended while the app was closed, and the host's answer is the
    // first this device sees of it.
    await noteRunNews(undefined, answer({ ended: { [SESSION]: Date.now() } }))
    await until(dotted, "the dot the missed end earns")
  })
})

test("a session that starts waiting on the reader is news", async () => {
  await seed()
  await mount(screen(), async () => {
    await until(async () => Boolean(rowOf(CHAT)), "the chat's row")
    assert.equal(dotted(), false, "bare until something is asked")
    await noteRunNews(
      answer(),
      answer({ waiting: { [SESSION]: { kind: "question", count: 1 } } }),
    )
    await until(dotted, "the dot a question earns")
  })
})

test("the turn's first words are news before the run is over", async () => {
  await seed()
  await mount(screen(), async () => {
    await until(async () => Boolean(rowOf(CHAT)), "the chat's row")
    await noteChatNews(SESSION, Date.now())
    await until(dotted, "the dot its words earn")
  })
})

test("a closed chat is left alone: nothing it says is news any more", async () => {
  await seedChats([{ id: CHAT, title: "Done", at: 500 }], { bots: [bot] })
  await db.conversations.update(CHAT, { createdAt: 100 })
  await db.conversations.update(CHAT, { resolvedAt: 600 })
  acknowledgeRead(CHAT, 500)
  const before = await clockOf()
  await mount(screen(), async () => {
    await until(async () => Boolean(rowOf(CHAT)), "the chat's row")
    await noteRunNews(answer(), answer({ ended: { [SESSION]: Date.now() } }))
    assert.equal(await clockOf(), before, "a resolved session's clock stays where it is")
  })
})

test("the thread's writer notes the turn's words once, so the row dots mid-run", async () => {
  // A turn this page follows — one started elsewhere, whose send never moved this device's clock.
  await seed()
  await db.conversations.update(CHAT, { updatedAt: 100 })
  const store = storeFor(db, SESSION)
  await store.loaded()
  const words = (delta: string) =>
    ({ type: "run", event: { event: "message.delta", delta } }) as unknown as ThreadEvent
  await store.apply({ type: "sent", user: "a turn started elsewhere", at: 100 })
  await store.apply(words("Working on it"))
  await until(async () => (await clockOf())! > 100, "the clock the words move")
  const noted = await clockOf()
  await store.apply(words(" and more"))
  await new Promise((done) => setTimeout(done, 600))
  assert.equal(await clockOf(), noted, "one turn is one piece of news, however many words arrive")
})

test("a notice the phone took while the app was closed is the news, with no host at all", async () => {
  await seed()
  await mount(screen(), async () => {
    await until(async () => Boolean(rowOf(CHAT)), "the chat's row")
    // The host has restarted and answers no end for this run; the phone kept the notice it received,
    // and that is the record the dot is dated by (ADR 0220).
    const landed = Date.now()
    await noteArrivals([{ session: SESSION, at: landed }])
    await until(dotted, "the dot the phone's own record earns")
    assert.equal(await clockOf(), landed, "dated by when the notice landed, not when it was read")
  })
})

test("a poll of one server never moves another server's chat", async () => {
  await seed()
  await mount(screen(), async () => {
    await until(async () => Boolean(rowOf(CHAT)), "the chat's row")
    const other = botProfile("elsewhere")
    await db.profiles.put(other)
    await db.conversations.update(CHAT, { profileId: other.id })
    const before = await clockOf()
    // A session id is one host's: this server answered an end naming it, and the chat that holds it
    // is another server's — its row is not this answer's to lift.
    await noteRunNews(undefined, answer({ ended: { [SESSION]: Date.now() } }), connectionKey(bot))
    assert.equal(await clockOf(), before, "nothing moved for a chat its answer doesn't own")
    await noteRunNews(undefined, answer({ ended: { [SESSION]: Date.now() } }), connectionKey(other))
    await until(dotted, "the dot its own server's end earns")
  })
})

test("an end the phone took as a notice is not news again when the host reports it", async () => {
  await seed()
  await mount(screen(), async () => {
    await until(async () => Boolean(rowOf(CHAT)), "the chat's row")
    const landed = Date.now()
    await noteArrivals([{ session: SESSION, at: landed, kind: "run_done" }])
    await until(dotted, "the dot the notice earns")
    // The reader opens it, and only then does a poll carry the same end — still in `runs/live`.
    acknowledgeRead(CHAT, landed + 1)
    await noteRunNews(undefined, answer({ ended: { [SESSION]: landed } }))
    await new Promise((resolve) => setTimeout(resolve, 50))
    assert.equal(await dotted(), false, "the end the notice already carried is not news twice")
  })
})
