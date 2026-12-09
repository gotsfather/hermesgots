/**
 * Home's lane (`useHomePane`, ADR 0234): the tree the reader left stays beside the chat it opened.
 *
 * A press in Home is Home's item, not the Chat list's: the row keeps its mark while the chat stands
 * in the item lane, a second press takes the first one's place rather than stacking a second step
 * behind it — so back from either is still Home — and on a phone, where no lane is drawn, the
 * chat's own bar leads back to the tree the press came from.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter, Route, Routes } from "react-router"

import { AppShell } from "@/components/app-shell"
import { db } from "@/lib/db"
import { ChatPage } from "@/routes/chat"
import { ChatsPage } from "@/routes/chats"
import { HomePage } from "@/routes/home"

import {
  atWidth,
  botProfile,
  click,
  find,
  findAll,
  laptop,
  missing,
  mount,
  Nav,
  nav,
  Path,
  path,
  seedChats,
  until,
  wordsOf,
} from "./component-kit.tsx"

const alpha = botProfile("alpha", { id: "bot-alpha", botId: "crumb", name: "Alpha", createdAt: 1 })

const app = (entry: string | { pathname: string; state?: unknown }) => (
  <MemoryRouter initialEntries={[entry]}>
    <Path />
    <Nav />
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<HomePage />} />
        <Route path="chat" element={<ChatsPage />} />
        <Route path="c/:id" element={<ChatPage slot="route" />} />
        <Route path="new" element={<p data-new-start />} />
      </Route>
    </Routes>
  </MemoryRouter>
)

/** One bot, its Main, and two chats, the older read: the tree opens collapsed, its agent folding them out. */
async function seed() {
  await seedChats(
    [
      {
        id: "a-main",
        profileId: alpha.id,
        title: "Main",
        main: true,
        at: 50,
      },
      {
        id: "a-old",
        profileId: alpha.id,
        title: "Older chat",
        at: 100,
        messages: [{ content: "Old word", at: 100, role: "assistant" }],
      },
      {
        id: "a-new",
        profileId: alpha.id,
        title: "Newer chat",
        at: 300,
        messages: [{ content: "New word", at: 300, role: "assistant" }],
      },
    ],
    { bots: [alpha], active: alpha.id },
  )
  globalThis.fetch = (async () => new Response("{}")) as typeof fetch
}

const threadRows = () => findAll('[data-slot="list-lane"] [data-slot="home-threads"] > li')
const fold = () => findAll("[data-slot=\"home-agents\"] button[aria-expanded]")[0]

test(
  "a chat pressed in Home opens beside the tree, and a second replaces the first",
  laptop(async () => {
    localStorage.clear()
    await seed()
    await mount(app("/"), async () => {
      // Home opens the bot's Main beside the tree rather than an empty pane (ADR 0239), so the tree's
      // own item is already open and its agent's row is marked.
      await until(async () => path() === "/c/a-main", "the bot's Main")
      assert.equal(
        wordsOf(find('[data-slot="list-lane"] [data-slot="header-title"]')),
        "Home",
        "the tree stands in the list lane",
      )
      assert.equal(
        find('[data-slot="list-lane"] [data-slot="home-agents"] a[aria-current="page"]')?.getAttribute(
          "href",
        ),
        "/c/a-main",
        "and the agent's row is the item it holds",
      )
      await until(async () => Boolean(fold()), "the agent's fold")
      await click(fold())
      await until(async () => threadRows().length === 2, "the agent's chats")

      const press = async (title: string) => {
        const row = threadRows()
          .map((li) => li.querySelector("a"))
          .find((a) => wordsOf(a).startsWith(title))
        await click(row)
      }

      await press("Older chat")
      await until(async () => path() === "/c/a-old", "the chat's screen")
      assert.equal(
        nav(),
        "REPLACE:/c/a-old",
        "a press beside an open item takes its place, so back is still the tree",
      )
      assert.equal(
        find('[data-slot="list-lane"] [data-slot="home-threads"] a[aria-current="page"]')?.getAttribute(
          "href",
        ),
        "/c/a-old",
        "the row the lane holds is marked",
      )
      assert.equal(
        missing('[data-slot="item-lane"] [data-slot="header-leading"] a[aria-label="Back to Chat"]'),
        true,
        "and the tree beside it draws no way back to a list that is already on screen",
      )

      await press("Newer chat")
      await until(async () => path() === "/c/a-new", "the second chat")
      assert.equal(
        nav(),
        "REPLACE:/c/a-new",
        "a second press takes the first one's place, so back is still the tree",
      )
      assert.equal(
        find('[data-slot="list-lane"] [data-slot="home-threads"] a[aria-current="page"]')?.getAttribute(
          "href",
        ),
        "/c/a-new",
        "the row the lane holds has moved",
      )
      assert.equal(findAll('[data-slot="item-lane"]').length, 1, "and one chat stands beside it")
      assert.equal(await db.conversations.count(), 3, "no chat was written by the presses")
    })
  }),
)

test(
  "a chat opened from Home on a phone leads back to the tree, not to Chat",
  atWidth(390, async () => {
    localStorage.clear()
    await seed()
    await mount(app({ pathname: "/c/a-old", state: { home: true } }), async () => {
      const back = () =>
        find('[data-slot="header-leading"] button[aria-label="Back to Home"]')
      await until(async () => Boolean(back()), "the way back to the tree")
      assert.equal(missing('[data-slot="list-lane"]'), true, "no lane stands at one pane")
      await click(back())
      await until(async () => path() === "/", "the tree the press came from")
    })
  }),
)
