/**
 * The Chat list: one screen of every enabled bot's chats and rooms, at `/chat`.
 *
 * It is the shared list body (`components/chat/chat-list.tsx`) with the app's own words and pills —
 * "Chat" over the list and nothing leading to a bot, the five pills All, Unread, Archived, Chats and
 * Rooms, and no Routines pill, since a run is not a conversation — and its rows are every enabled
 * bot's chats and the rooms they seat, read as one list. A bot's **Main** is no row of it (G7), and a
 * room two bots seat is one row, drawn once, carrying the first bot asked that seats it. The order is
 * flat: the pins on top in the order they were made, then everything else by when each chat last moved
 * at all — the row's `latest` clock, the Side Chat List's, and not the reply's `at` — with no day
 * heading over them.
 *
 * The first case draws the app's own route table, so the address itself is what is under test: a
 * build without `/chat` lands on the chat screen's fallback and this list is nowhere.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter, Route, Routes } from "react-router"

import { AppRoutes } from "@/App"
import { db } from "@/lib/db"
import { ChatsPage } from "@/routes/chats"

import {
  Nav,
  Path,
  botProfile,
  click,
  find,
  findAll,
  json,
  missing,
  mount,
  nav,
  path,
  seedSettings,
  type,
  until,
  wordsOf,
} from "./component-kit.tsx"

/**
 * Two bots on one host: a room's members are Hermes profiles on the Host that holds the room, so the
 * pair a room seats has to answer at one origin.
 */
const alpha = botProfile("shared", {
  id: "bot-a",
  botId: "bot-a",
  name: "Alpha",
  hermesProfile: "alpha",
  createdAt: 1,
})
const beta = botProfile("shared", {
  id: "bot-b",
  botId: "bot-b",
  name: "Beta",
  hermesProfile: "beta",
  createdAt: 2,
})

/** A chat's rows: what was said in it, oldest first, each dated when it landed. */
interface Said {
  content: string
  at: number
  role?: "assistant" | "user"
}

interface Seed {
  id: string
  profileId: string
  title: string
  /** The record's own clock. */
  at: number
  pinned?: boolean
  /** The bot's own Main thread: permanent, and no row of this list. */
  main?: boolean
  /** A room both bots seat: the Host's record, read once for the list. */
  room?: boolean
  said?: Said[]
}

const MAIN = "main-a"
const ROOM = "den"

async function seed(chats: Seed[]) {
  await seedSettings({ activeProfileId: alpha.id })
  await db.profiles.clear()
  await db.profiles.bulkPut([alpha, beta])
  await db.conversations.clear()
  await db.messages.clear()
  await db.conversations.bulkPut(
    chats.map((one) => ({
      id: one.id,
      profileId: one.profileId,
      title: one.title,
      pinned: one.pinned,
      ...(one.main ? { main: true } : {}),
      ...(one.room
        ? {
            room: {
              id: `room-${one.id}`,
              members: [
                { memberId: "m-alpha", profile: "alpha", handle: "alpha", displayName: "Alpha" },
                { memberId: "m-beta", profile: "beta", handle: "beta", displayName: "Beta" },
              ],
            },
          }
        : {}),
      hermesSessionId: `gots-${one.id}`,
      createdAt: one.at,
      updatedAt: one.at,
      changedAt: one.at,
    })),
  )
  await db.messages.bulkPut(
    chats.flatMap((one) =>
      (one.said ?? []).map((said, index) => ({
        id: `${one.id}-${index}`,
        conversationId: one.id,
        role: said.role ?? ("assistant" as const),
        content: said.content,
        status: "done" as const,
        createdAt: said.at,
      })),
    ),
  )
  globalThis.fetch = (async () => json({})) as typeof fetch
}

/**
 * The device this list is read over: two bots, each with a chat, a bot's Main, a shared room, and a
 * pin on the oldest chat of the second bot. `trip` has the newest *word* (the reader's own, at 400)
 * while `notes` has the newest reply (350), so an order read by the reply's clock and one read by
 * when the chat last moved part ways — and the list is the one that follows the move.
 */
const device = (): Seed[] => [
  {
    id: MAIN,
    profileId: alpha.id,
    title: "Bot Chat",
    at: 900,
    main: true,
    said: [{ content: "Morning", at: 900 }],
  },
  {
    id: "trip",
    profileId: alpha.id,
    title: "Trip to Lisbon",
    at: 300,
    said: [
      { content: "Booked the flights", at: 300 },
      { content: "Lovely, thanks", at: 400, role: "user" },
    ],
  },
  {
    id: "notes",
    profileId: beta.id,
    title: "Notes from the call",
    at: 350,
    said: [{ content: "Move the standup an hour later", at: 350 }],
  },
  {
    id: "recipe",
    profileId: beta.id,
    title: "Recipe",
    at: 100,
    pinned: true,
    said: [{ content: "Salt first, then the stock", at: 100 }],
  },
  { id: ROOM, profileId: alpha.id, title: "The Den", at: 50, room: true },
]

/** The chats the list draws, in the order it draws them. */
const rowIds = () =>
  findAll('[data-slot="chat-rows"] a[href^="/c/"]').map((row) =>
    (row.getAttribute("href") ?? "").slice(3),
  )
const rowOf = (id: string) =>
  findAll('[data-slot="chat-rows"] a[href^="/c/"]').find(
    (row) => row.getAttribute("href") === `/c/${id}`,
  ) ?? null
const filterPill = (label: string) =>
  findAll('[role="group"][aria-label="Filter chats"] button').find(
    (one) => (one.textContent ?? "").trim() === label,
  ) ?? null
const pills = () =>
  findAll('[role="group"][aria-label="Filter chats"] button').map((one) =>
    (one.textContent ?? "").trim(),
  )
const bar = (slot: string) => findAll(`[data-slot="header-${slot}"]`)[0] ?? null

test("every bot's chats and rooms, once, newest first", async () => {
  await seed(device())
  await mount(
    <MemoryRouter initialEntries={["/chat"]}>
      <Path />
      <Nav />
      <AppRoutes />
    </MemoryRouter>,
    async () => {
      await until(async () => rowIds().length > 1, "every bot's chats and rooms")
      assert.deepEqual(
        rowIds(),
        ["recipe", "trip", "notes", ROOM],
        "the pin on top, then by when each chat last moved at all",
      )
      // The order is the one the row's `latest` clock makes: `trip`'s reply (300) is older than
      // `notes`' (350), and the reader's own word in `trip` (400) is what puts it first.
      assert.ok(
        (rowOf("trip")!.compareDocumentPosition(rowOf("notes")!) &
          Node.DOCUMENT_POSITION_FOLLOWING) !==
          0,
        "the chat last moved at all stands above one whose reply is newer",
      )
      // Both bots' chats are rows of the one list.
      assert.ok(rowOf("trip") && rowOf("notes"), "rows of two bots, in one list")
      // A room two bots seat is one row, not one per bot.
      assert.equal(
        rowIds().filter((id) => id === ROOM).length,
        1,
        "a room seated by both bots is drawn once",
      )
      // A bot's Main is not a row of this list, however new it is.
      assert.ok(missing(`a[href="/c/${MAIN}"]`), "and no bot's Main among the rows")
      // No day heading and no group heading: one flat band.
      assert.ok(missing("main h2"), "no heading over the rows")

      // The bar names the list, and nothing on it leads to a bot: no face, no title link, no control.
      assert.equal(wordsOf(bar("title")), "Chat", "the bar's own word")
      assert.ok(missing('[data-slot="header-title"] a'), "and not a link to a bot")
      assert.ok(missing('[data-slot="header-row"] img'), "with no bot's face beside it")
      assert.ok(
        missing('[data-slot="header-actions"] a, [data-slot="header-actions"] button'),
        "and no control trailing it",
      )

      // The five pills this list holds, and no Routines among them.
      assert.deepEqual(pills(), ["All", "Unread", "Archived", "Chats", "Rooms"], "the five, in order")
      await click(filterPill("Rooms"))
      await until(async () => rowIds().length === 1, "the room the pill keeps")
      assert.deepEqual(rowIds(), [ROOM], "and a pill narrows the rows it names")
    },
  )
})

/** The list at its own address, with a stub in the place a chat opens. */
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

test("the search narrows by a title or a line, and a row opens its chat", async () => {
  await seed(device())
  await mount(screen(), async () => {
    await until(async () => rowIds().length === 4, "every bot's chats and rooms")
    // At the one-pane width the field is the foot's: the circle opens it, as it does on a bot's list.
    await click(find('[data-search-toggle]'))
    await until(async () => Boolean(find("#chats-search")), "the foot's field")
    await type(find("#chats-search"), "standup")
    await until(async () => rowIds().length === 1, "the row the line keeps")
    assert.deepEqual(rowIds(), ["notes"], "a line is searched, as a bot's list searches it")
    await type(find("#chats-search"), "recipe")
    await until(async () => rowIds().length === 1, "the row the title keeps")
    assert.deepEqual(rowIds(), ["recipe"], "and so is a title")
    await type(find("#chats-search"), "")

    await until(async () => rowIds().length === 4, "the whole list again")
    await click(rowOf("notes"))
    await until(async () => path() === "/c/notes", "the chat the row opens")
    assert.equal(nav(), "PUSH:/c/notes", "a push: the list stays the rung behind it")
  })
})
