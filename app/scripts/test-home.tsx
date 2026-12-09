/**
 * Home's screen (`routes/home.tsx`): the Rooms and Agents headings, a first visit with every agent
 * collapsed, an agent unfolding into its projects alphabetically and then its chats by recent
 * activity, a folder unfolding into its open sessions, the unread dot standing where the activity
 * would, the expansion kept on this device, and a search that opens the branch it matched in and
 * gives the reader's own arrangement back when it is cleared.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter, Route, Routes } from "react-router"

import { HomePage } from "@/routes/home"
import { db } from "@/lib/db"
import { readProjects } from "@/lib/projects"
import { serverConfig } from "@/lib/connection"
import { acknowledgeRead } from "@/lib/read-state"
import { HOME_OPEN_KEY } from "@/lib/home-open"
import { CHATS_SEARCH_FIELD_ID } from "@/components/list-foot"

import {
  atWidth,
  botProfile,
  click,
  find,
  findAll,
  json,
  mount,
  seedChats,
  type,
  until,
  wordsOf,
} from "./component-kit.tsx"

const folder = (path: string) => ({
  path: `/hermes/projects/${path}`,
  label: null,
  is_primary: false,
  git: true,
  repo: `mock-user/${path}`,
  branch: "main",
})

const wire = (id: string, name: string, patch: Record<string, unknown> = {}) => ({
  id,
  name,
  description: null,
  created_at: 1_780_000_000,
  last_active: 1_790_000_000,
  status: "ready",
  error: null,
  archived: false,
  folders: [folder(id)],
  ...patch,
})

const MAZE = wire("p_maze", "Maze")
const HOME = wire("p_home", "Smart Home")

const alpha = botProfile("alpha", { id: "bot-alpha", botId: "crumb", name: "Alpha", createdAt: 1 })
const zeta = botProfile("zeta", { id: "bot-zeta", botId: "pixel", name: "Zeta", createdAt: 2 })

const session = (id: string, owner: string, projectId: string, title: string, at: number) => ({
  id,
  profileId: owner,
  projectId,
  title,
  titleEdited: true,
  hermesSessionId: `gots-${id}`,
  createdAt: at - 10,
  updatedAt: at,
})

const screen = () => (
  <MemoryRouter initialEntries={["/"]}>
    <Routes>
      <Route path="/" element={<HomePage />} />
    </Routes>
  </MemoryRouter>
)

/** One device as these cases need it: two bots, a project or two, chats and one open session. */
async function seed() {
  await seedChats(
    [
      { id: "a-old", profileId: alpha.id, title: "Older chat", at: 100, messages: [{ content: "Old word", at: 100, role: "assistant" }] },
      { id: "a-new", profileId: alpha.id, title: "Newer chat", at: 300, messages: [{ content: "New word", at: 300, role: "assistant" }] },
      { id: "z-chat", profileId: zeta.id, title: "Zeta chat", at: 200, messages: [{ content: "Zeta word", at: 200, role: "assistant" }] },
      { id: "a-main", profileId: alpha.id, title: "Bot Chat", main: true, at: 50 },
    ],
    { bots: [alpha, zeta], active: alpha.id },
  )
  await db.conversations.bulkPut([
    session("s-maze", alpha.id, "p_maze", "Maze work", 500),
    session("s-home", alpha.id, "p_home", "Home work", 400),
  ])
  // A chat read before its newest word is news, which is the dot's place at the row's end.
  acknowledgeRead("a-new", 100)
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input))
    if (url.pathname.endsWith("/projects")) return json({ projects: [MAZE, HOME] })
    return json({})
  }) as typeof fetch
  await readProjects(serverConfig(alpha))
  localStorage.removeItem(HOME_OPEN_KEY)
}

const agents = () => findAll('[data-slot="home-agents"] > li')
const folders = () => findAll('[data-slot="home-folders"] > li')
const threads = () => findAll('[data-slot="home-threads"] > li')
const sessions = () => findAll('[data-slot="home-sessions"] > li')
const agentBody = () => findAll('[data-slot="home-agent-body"]')

test("a first visit draws Rooms and Agents, with every agent collapsed", async () => {
  await seed()
  await mount(screen(), async () => {
    await until(async () => agents().length === 2, "the agents")
    assert.deepEqual(
      agents().map((one) => wordsOf(one.querySelector("a")).replace(/New activity$/, "")),
      ["Alpha", "Zeta"],
    )
    assert.equal(agentBody().length, 0)
    assert.equal(folders().length, 0)
    // A Main is no row of Home: the agent's own row is the way into it.
    assert.equal(
      threads().some((one) => wordsOf(one).includes("Bot Chat")),
      false,
    )
  })
})

test("an agent unfolds into its projects alphabetically, then its chats by recent activity", async () => {
  await seed()
  await mount(screen(), async () => {
    await until(async () => agents().length === 2, "the agents")
    await click(find('button[aria-label="Expand Alpha"]'))
    await until(async () => folders().length > 0, "the folders")
    assert.deepEqual(
      folders().map((one) => wordsOf(one.querySelector("a"))),
      ["Maze", "Smart Home"],
    )
    const names = threads().map((one) => wordsOf(one))
    assert.ok(names[0].startsWith("Newer chat"), names[0])
    assert.ok(names[1].startsWith("Older chat"), names[1])
  })
})

test("the unread dot takes the activity's place at a chat's end", async () => {
  await seed()
  await mount(screen(), async () => {
    await until(async () => agents().length === 2, "the agents")
    await click(find('button[aria-label="Expand Alpha"]'))
    await until(async () => threads().length === 2, "the chats")
    const newer = threads().find((one) => wordsOf(one).includes("Newer chat"))
    const older = threads().find((one) => wordsOf(one).includes("Older chat"))
    assert.ok(newer?.querySelector('[data-slot="row-unread"]'), "the unread dot stands")
    assert.equal(newer?.querySelector('[data-slot="row-when"]'), null)
    assert.ok(older?.querySelector('[data-slot="row-when"]'), "a read row keeps its age")
  })
})

test("a folder opens its project and unfolds only its open sessions", async () => {
  await seed()
  await mount(screen(), async () => {
    await until(async () => agents().length === 2, "the agents")
    await click(find('button[aria-label="Expand Alpha"]'))
    await until(async () => folders().length > 0, "the folders")
    const maze = folders().find((one) => wordsOf(one).includes("Maze"))
    assert.equal(maze?.querySelector("a")?.getAttribute("href"), "/projects/bot-alpha/p_maze")
    await click(find('button[aria-label="Expand Maze"]'))
    await until(async () => sessions().length === 1, "the sessions")
    assert.ok(wordsOf(sessions()[0]).startsWith("Maze work"), wordsOf(sessions()[0]))
    assert.equal(sessions()[0].querySelector("a")?.getAttribute("href"), "/c/s-maze")
  })
})

test("the expansion is kept on this device for the next visit", async () => {
  await seed()
  await mount(screen(), async () => {
    await until(async () => agents().length === 2, "the agents")
    await click(find('button[aria-label="Expand Alpha"]'))
    await until(async () => folders().length > 0, "the folders")
  })
  const kept = JSON.parse(localStorage.getItem(HOME_OPEN_KEY) ?? "{}")
  assert.deepEqual(kept.agents, ["bot-alpha"])
  await mount(screen(), async () => {
    await until(async () => agentBody().length === 1, "the agent left open")
    assert.ok(find('[data-slot="home-folders"]'), "its projects are open too")
  })
})

test("a search opens the branch it matched in and gives the arrangement back", async () => {
  await seed()
  await atWidth(1440, async () => {
    await mount(screen(), async () => {
      await until(async () => agents().length === 2, "the agents")
      await click(find('button[aria-label="Expand Alpha"]'))
      await until(async () => folders().length > 0, "the folders")
      await click(find('button[aria-label="Expand Maze"]'))
      await until(async () => sessions().length === 1, "the sessions")

      await type(find(`#${CHATS_SEARCH_FIELD_ID}`), "maze")
      await until(async () => agents().length === 1, "the one agent")
      assert.deepEqual(
        folders().map((one) => wordsOf(one.querySelector("a"))),
        ["Maze"],
      )
      assert.equal(threads().length, 0)

      await type(find(`#${CHATS_SEARCH_FIELD_ID}`), "")
      await until(async () => agents().length === 2, "the whole tree")
      assert.ok(agentBody().length === 1, "Alpha is open again")
      assert.ok(find('[data-slot="home-sessions"]'), "Maze is open again")
    })
  })
})
