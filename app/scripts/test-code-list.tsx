/**
 * The Code list drawn as a bot's chat list is: one flat band of rows, what the reader pinned first, a
 * foot whose round button starts a session, and no headings that group the rows by state. The pill
 * this device pressed is the pill it opens on, while a project's chip is that visit's alone.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter } from "react-router"

import { connectionKey } from "@/lib/connection"
import { db, type Conversation } from "@/lib/db"
import type { HermesProject } from "@/lib/hermes"
import { CodePage } from "@/routes/code"
import {
  botProfile,
  click,
  findAll,
  find,
  json,
  mount,
  seedSettings,
  until,
} from "./component-kit.tsx"

const bot = botProfile("code-list", { id: "bot-code", name: "Lister" })

const session = (id: string, patch: Partial<Conversation>): Conversation => ({
  id,
  profileId: bot.id,
  projectId: "p-1",
  title: `Session ${id}`,
  hermesSessionId: `${id}-hermes`,
  createdAt: 10,
  updatedAt: 20,
  changedAt: 20,
  prs: [],
  ...patch,
})

test("Code is one flat band, pinned first, under the shared foot", async () => {
  await seedSettings({ developer: true, activeProfileId: bot.id })
  await db.profiles.clear()
  await db.profiles.put(bot)
  await db.messages.clear()
  await db.conversations.clear()
  await db.conversations.bulkPut([
    session("newer", { createdAt: 30, updatedAt: 40 }),
    session("older", { createdAt: 5, updatedAt: 40, pinned: true }),
    session("done", { createdAt: 1, updatedAt: 40, resolvedAt: 50 }),
  ])
  globalThis.fetch = async () => json({})
  await mount(
    <MemoryRouter>
      <CodePage />
    </MemoryRouter>,
    async () => {
      await until(async () => findAll("[data-slot=session-rows] li").length === 2, "the open rows")
      const titles = findAll("[data-slot=session-rows] li").map((li) => li.textContent ?? "")
      assert.ok(titles[0].includes("Session older"), "the pinned session leads")
      assert.ok(titles[1].includes("Session newer"), "then newest created")
      const text = document.body.textContent ?? ""
      for (const heading of ["Waiting for You", "Working", "Idle", "Closed"])
        assert.ok(!text.includes(heading), `no "${heading}" heading groups the rows`)
      assert.ok(find('[data-slot="list-foot"] button[aria-label="New session"]'), "the foot's +")
      assert.equal(findAll('header [aria-label="Search"]').length, 0, "no search button in the bar")
      assert.ok(find('[data-slot="list-foot"] [aria-label^="Search"]'), "the search is the foot's")
    },
  )
})

test("the pills are All, AFK, Resolved, Discarded, then a project each, and put-away sessions hide", async () => {
  await seedSettings({ developer: true, activeProfileId: bot.id })
  await db.profiles.clear()
  await db.profiles.put(bot)
  await db.messages.clear()
  await db.conversations.clear()
  await db.conversations.bulkPut([
    session("plain", { createdAt: 30, updatedAt: 40 }),
    session("robot", { createdAt: 29, updatedAt: 40, afk: true }),
    session("done", { createdAt: 28, updatedAt: 40, resolvedAt: 50, afk: true }),
    session("gone", { createdAt: 27, updatedAt: 40, discardedAt: 50 }),
  ])
  globalThis.fetch = async () => json({})
  await mount(
    <MemoryRouter>
      <CodePage />
    </MemoryRouter>,
    async () => {
      const rows = () => findAll("[data-slot=session-rows] li").map((li) => li.textContent ?? "")
      const pill = (name: string) =>
        findAll('[aria-label="Filter sessions"] button').find((b) => b.textContent === name)!
      await until(async () => rows().length === 2, "only open sessions under All")
      assert.deepEqual(
        findAll('[aria-label="Filter sessions"] button')
          .map((b) => b.textContent)
          .slice(0, 4),
        ["All", "AFK", "Resolved", "Discarded"],
      )
      pill("AFK").click()
      await until(async () => rows().length === 1 && rows()[0].includes("Session robot"), "AFK")
      pill("Resolved").click()
      await until(async () => rows().length === 1 && rows()[0].includes("Session done"), "Resolved")
      pill("Discarded").click()
      await until(
        async () => rows().length === 1 && rows()[0].includes("Session gone"),
        "Discarded",
      )
    },
  )
})

/** The rows the band draws, in the order they stand. */
const codeRows = () => findAll("[data-slot=session-rows] li").map((li) => li.textContent ?? "")

/** A chip of `ChipRow` — a named pill or a project's — by the words it wears. */
const filterChip = (name: string) =>
  findAll('[aria-label="Filter sessions"] button').find((b) => b.textContent === name)!

/** The project a chip names, as this device keeps it and as the plugin hands one over. */
const chipProject: HermesProject = {
  id: "p-1",
  name: "Project one",
  description: null,
  createdAt: 1,
  status: "ready",
  archived: false,
  folders: [
    { path: "/hermes/projects/p-1", label: "p-1", git: true, repo: "gots/p-1", branch: null },
  ],
}

test("Code opens on the pill this device kept, and a project chip is not remembered", async () => {
  // A bot of its own: the projects store keeps each connection's list for the page, so this case
  // reads a copy it seeded rather than one an earlier case left behind.
  const keeper = botProfile("code-kept-pill", { id: "bot-kept", name: "Keeper" })
  await seedSettings({ developer: true, activeProfileId: keeper.id })
  await db.profiles.clear()
  await db.profiles.put(keeper)
  await db.messages.clear()
  await db.conversations.clear()
  await db.hostCache.clear()
  await db.conversations.bulkPut([
    session("plain", { profileId: keeper.id, createdAt: 30, updatedAt: 40 }),
    session("robot", { profileId: keeper.id, createdAt: 29, updatedAt: 40, afk: true }),
  ])
  // The chip's project is the copy this device kept, so it stands with the host away: every read but
  // the projects' is an empty answer, and that one is refused rather than read as an empty list.
  await db.hostCache.put({ key: `${connectionKey(keeper)}\nprojects`, value: [chipProject] })
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input))
    if (url.pathname.endsWith("/plugins/gots/projects"))
      return json({ error: { message: "The host is away." } }, 503)
    return json({})
  }) as unknown as typeof fetch
  const screen = () => (
    <MemoryRouter>
      <CodePage />
    </MemoryRouter>
  )

  await mount(screen(), async () => {
    await until(async () => codeRows().length === 2, "the open sessions under All")
    assert.equal(
      filterChip("All").getAttribute("aria-pressed"),
      "true",
      "a device that pressed no pill opens on All",
    )
    await click(filterChip("AFK"))
    await until(
      async () => codeRows().length === 1 && codeRows()[0].includes("Session robot"),
      "AFK",
    )
  })

  // The pill is this device's, so opening the page again reads the one it was left on.
  await mount(screen(), async () => {
    await until(async () => codeRows().length === 1, "the AFK pill's sessions")
    assert.ok(codeRows()[0].includes("Session robot"), "only the AFK session is drawn")
    assert.equal(
      filterChip("AFK").getAttribute("aria-pressed"),
      "true",
      "the AFK pill is the one it opens on",
    )
    // A project's chip narrows the band beside the pill, and writes nothing.
    await click(filterChip("Project one"))
    await until(async () => codeRows().length === 2, "the chip's project")
    assert.equal(
      filterChip("Project one").getAttribute("aria-pressed"),
      "true",
      "the chip is pressed",
    )
    assert.equal(
      filterChip("AFK").getAttribute("aria-pressed"),
      "false",
      "and the pill stands down",
    )
  })

  // The chip was this visit's alone: the next open is on the pill, not on the project it named.
  await mount(screen(), async () => {
    await until(async () => codeRows().length === 1, "the pill the chip left alone")
    assert.ok(codeRows()[0].includes("Session robot"), "the AFK session alone is drawn")
    assert.equal(
      filterChip("AFK").getAttribute("aria-pressed"),
      "true",
      "the pill this device kept is the one it opens on",
    )
    assert.equal(
      filterChip("Project one").getAttribute("aria-pressed"),
      "false",
      "and the chip is remembered nowhere",
    )
  })
})
