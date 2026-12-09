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
import { serverConfig } from "@/lib/connection"
import { db } from "@/lib/db"
import { HOME_OPEN_KEY } from "@/lib/home-open"
import { projectKey } from "@/lib/project-list"
import { readProjects } from "@/lib/projects"
import { ChatPage } from "@/routes/chat"
import { ChatsPage } from "@/routes/chats"
import { HomePage } from "@/routes/home"

import {
  atWidth,
  botProfile,
  click,
  find,
  findAll,
  json,
  laptop,
  missing,
  mount,
  Nav,
  nav,
  Path,
  path,
  projectWire,
  seedChats,
  until,
  wordsOf,
} from "./component-kit.tsx"

const alpha = botProfile("alpha", { id: "bot-alpha", botId: "crumb", name: "Alpha", createdAt: 1 })

/** One project of Alpha's, as the host lists it: the folder a press can unfold. */
const MAZE = projectWire("p_maze", "Maze")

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
        <Route path="projects/:profileId/:projectId" element={<p data-project-screen />} />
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

/**
 * The same device with one project under Alpha: a folder stands under the bot, drawn whether or not
 * a session works in it, so a press on it has the project's own screen to open.
 */
async function seedProjects() {
  await seed()
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input))
    if (url.pathname.endsWith("/projects")) return json({ projects: [MAZE] })
    return json({})
  }) as typeof fetch
  await readProjects(serverConfig(alpha))
}

/** The folder rows of the tree, over every fold it has opened. */
const folderRows = () => findAll('[data-slot="home-folders"] > li')
const folderLink = () => find('[data-slot="home-folders"] a')
const folderFold = () => find('[data-slot="home-folders"] button[aria-expanded]')
const kept = () => JSON.parse(localStorage.getItem(HOME_OPEN_KEY) ?? "{}") as {
  agents?: string[]
  projects?: string[]
}

test(
  "a chat pressed in Home opens beside the tree, and a second replaces the first",
  laptop(async () => {
    localStorage.clear()
    await seed()
    await mount(app("/"), async () => {
      // Home opens the bot's Main beside the tree rather than an empty pane (ADR 0240), so the tree's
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

test(
  "a project's press opens it and unfolds it where the tree stands beside it",
  laptop(async () => {
    localStorage.clear()
    await seedProjects()
    await mount(app("/"), async () => {
      await until(async () => Boolean(fold()), "the agent's fold")
      await click(fold())
      await until(async () => folderRows().length === 1, "the folder")
      assert.equal(folderLink().getAttribute("href"), "/projects/bot-alpha/p_maze")
      assert.equal(folderFold().getAttribute("aria-expanded"), "false", "the folder starts folded")

      await click(folderLink())
      await until(async () => path() === "/projects/bot-alpha/p_maze", "the project's screen")
      assert.equal(
        folderFold().getAttribute("aria-expanded"),
        "true",
        "the press unfolded the folder it opened",
      )
      assert.equal(
        wordsOf(find('[data-slot="list-lane"] [data-slot="header-title"]')),
        "Home",
        "and the tree still stands in the lane beside the project",
      )
      assert.deepEqual(kept().projects, [projectKey(serverConfig(alpha), "p_maze")])

      // A press on the folder it already opened leaves it open: the arrow is what folds it away.
      await click(folderLink())
      await until(async () => path() === "/projects/bot-alpha/p_maze", "the project again")
      assert.equal(folderFold().getAttribute("aria-expanded"), "true", "still open")
    })
  }),
)

test(
  "a project's press on a phone opens it and unfolds nothing",
  atWidth(390, async () => {
    localStorage.clear()
    await seedProjects()
    await mount(app("/"), async () => {
      await until(async () => Boolean(fold()), "the agent's fold")
      await click(fold())
      await until(async () => folderRows().length === 1, "the folder")
      await click(folderLink())
      await until(async () => Boolean(find("[data-project-screen]")), "the project's screen")
      assert.equal(
        kept().projects?.length ?? 0,
        0,
        "the press left the arrangement alone, since the tree it would unfold is gone",
      )
    })
  }),
)
