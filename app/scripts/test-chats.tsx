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
 *
 * A row is its bot's: the face stands in the disc at rest and announces the bot's name, a state — a
 * wait's alert, a working run's spinner, a routine's clock — takes the disc and moves the face to the
 * corner, and a room keeps its members' cluster. No row draws the bot's name as words.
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
  botId: "crumb",
  name: "Alpha",
  hermesProfile: "alpha",
  createdAt: 1,
})
const beta = botProfile("shared", {
  id: "bot-b",
  botId: "bubble",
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
  /** A reply that waits on the reader: the question its newest row asked. */
  waits?: "clarify"
  /** The newest reply is still arriving, so the row has a run in flight to draw. */
  streaming?: boolean
  /** The run a routine's delivery is: its record's own line, and the clock that row wears. */
  routine?: string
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
      ...(one.routine ? { routine: true, line: one.routine } : {}),
    })),
  )
  await db.messages.bulkPut(
    chats.flatMap((one) => {
      const said = one.said ?? []
      const newest = said.length - 1
      return said.map((row, index) => ({
        id: `${one.id}-${index}`,
        conversationId: one.id,
        role: row.role ?? ("assistant" as const),
        content: row.content,
        status: (one.streaming && index === newest ? "streaming" : "done") as "streaming" | "done",
        createdAt: row.at,
        ...(one.waits && index === newest
          ? {
              clarify: {
                runId: "run-1",
                clarifyId: "ask-1",
                questions: [{ id: "q1", question: row.content }],
              },
            }
          : {}),
      }))
    }),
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
/** The mark a row wears where a chat's disc stands: the disc, or a room's cluster in its place. */
const markOf = (id: string) =>
  rowOf(id)?.querySelector('[data-slot="row-mark"] > span > :first-child') ?? null
/** The face a mark draws, and the name it announces: the mark itself where it is one picture (a
 * room's cluster), else the face standing inside it (a chat's disc). */
const faceLabel = (element: Element | null | undefined) =>
  (element?.matches('[role="img"]')
    ? element
    : element?.querySelector('[role="img"]')
  )?.getAttribute("aria-label") ?? null
/** The face on the mark's corner: what a row wears while a state has its disc. */
const cornerLabel = (id: string) =>
  rowOf(id)
    ?.querySelector('[data-slot="row-mark"] span.absolute [role="img"]')
    ?.getAttribute("aria-label") ?? null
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
      assert.deepEqual(
        pills(),
        ["All", "Unread", "Archived", "Chats", "Rooms"],
        "the five, in order",
      )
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
    await click(find("[data-search-toggle]"))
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

/**
 * The device the row's identity is read over: a quiet chat of each bot, a wait, a run in flight, a
 * routine's delivery, and the room both bots seat. Their titles and lines name neither bot, so a row's
 * words say nothing the face is saying.
 */
const identity = (): Seed[] => [
  {
    id: "calm",
    profileId: alpha.id,
    title: "Trip to Lisbon",
    at: 400,
    said: [{ content: "Booked the flights", at: 400 }],
  },
  {
    id: "asking",
    profileId: beta.id,
    title: "Notes from the call",
    at: 300,
    waits: "clarify",
    said: [{ content: "Shall I send it?", at: 300 }],
  },
  {
    id: "working",
    profileId: alpha.id,
    title: "Recipe",
    at: 200,
    streaming: true,
    said: [{ content: "Salt first, then the stock", at: 200 }],
  },
  {
    id: "nightly",
    profileId: beta.id,
    title: "Nightly tidy",
    at: 100,
    routine: "Tidied 14 files",
  },
  { id: ROOM, profileId: alpha.id, title: "The Den", at: 50, room: true },
]

test("a row's disc is its bot's face at rest, and its state takes the disc", async () => {
  await seed(identity())
  await mount(screen(), async () => {
    await until(async () => rowIds().length === 5, "every bot's chats and rooms")

    // A chat at rest says which bot it is by the face in its disc, and nothing else: no bubble, and no
    // second copy of the face on the corner.
    assert.equal(faceLabel(markOf("calm")), "Alpha", "the disc wears its bot's face")
    assert.ok(missing("svg.lucide-message-circle"), "and no row draws a chat's bubble")
    assert.equal(cornerLabel("calm"), null, "with nothing on the corner while it is at rest")

    // The three states take the disc, and the face it displaced stands on the corner.
    assert.ok(markOf("asking")?.querySelector("svg.lucide-circle-alert"), "a wait takes the disc")
    assert.equal(cornerLabel("asking"), "Beta", "and its bot's face moves to the corner")
    assert.ok(
      markOf("working")?.querySelector('[data-slot="spinner"]'),
      "a working run takes the disc",
    )
    assert.equal(cornerLabel("working"), "Alpha", "and its bot's face moves to the corner")
    assert.ok(
      markOf("nightly")?.querySelector("svg.lucide-rotate-ccw-clock"),
      "a routine's clock takes the disc",
    )
    assert.equal(
      cornerLabel("nightly"),
      "Beta",
      "and the face of the bot it ran for takes the corner",
    )

    // A room is nobody's bot, so its cluster of members stands where a face would, and the cluster is
    // the row's one named picture.
    assert.equal(
      markOf(ROOM)?.querySelectorAll("[data-room-faces] img").length,
      2,
      "a room keeps its members' faces in the mark's place",
    )
    assert.equal(faceLabel(markOf(ROOM)), "Alpha, Beta", "as one picture named for them")
    assert.equal(cornerLabel(ROOM), null, "and no bot's face on its corner")

    // The face is the name: no row draws the bot's name as words, so nothing says it twice.
    for (const id of ["calm", "asking", "working", "nightly"])
      assert.doesNotMatch(wordsOf(rowOf(id)), /\bAlpha\b|\bBeta\b/, `no bot name in ${id}'s row`)
  })
})
