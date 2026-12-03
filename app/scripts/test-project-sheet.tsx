/**
 * The project pill beside the bot's, and the sheet it opens: the chosen bot's projects as the
 * Projects list draws them, a search over them, and a pick that writes the project's name on the
 * pill. Archived projects are absent; a failed or cloning one is drawn with its own line and takes
 * no press; a ready one that can't start a session says why; a bot with none says so and offers New
 * project. Switching bots keeps the project on the same host and empties it on another.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter, Route, Routes } from "react-router"

import { NewSessionScreen } from "@/components/new-session-screen"
import { db } from "@/lib/db"

import {
  Path,
  botProfile,
  click,
  find,
  findAll,
  findText,
  json,
  mount,
  path,
  seedSettings,
  type,
  until,
  wordsOf,
} from "./component-kit.tsx"

const ERROR = "GitHub refused access to mock-user/broken."

const folder = (at: string, git = true) => ({
  path: `/hermes/projects/${at}`,
  label: null,
  is_primary: false,
  git,
  repo: git ? `mock-user/${at}` : null,
  branch: git ? "main" : null,
})

/** A project in the plugin's own wire shape, as `GET /plugins/gots/projects` answers it. */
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

const MAZE = wire("p_maze", "Maze", {
  // The Projects list's own order: a pinned project leads.
  pinned_at: 1_795_000_000,
  folders: [{ ...folder("maze"), is_primary: true }],
})
const HOME = wire("p_home", "Smart Home")
const OLD = wire("p_old", "Old work", { archived: true })
const BROKEN = wire("p_broken", "Broken", {
  status: "failed",
  error: ERROR,
  folders: [{ ...folder("broken"), status: "failed" }],
})
const CLONING = wire("p_clone", "Cloning one", {
  status: "cloning",
  folders: [{ ...folder("clone"), status: "cloning" }],
})
const NO_REPOS = wire("p_empty", "Empty", {
  folders: [{ ...folder("empty", false), status: "done" }],
})

/** Each host's projects, answered where the app asks for them, and nothing else. */
function serve(projectsByHost: Record<string, unknown[]>) {
  const asked: string[] = []
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input))
    if (url.pathname.endsWith("/plugins/gots/projects")) {
      // The fixtures name a host by its test name (`sheet-pick`), not its whole address.
      const host = url.hostname.replace(/\.test$/, "")
      asked.push(host)
      const projects = projectsByHost[host]
      if (!projects) return json({ error: { message: "no route" } }, 404)
      return json({ object: "gots.projects", projects })
    }
    return json({})
  }) as typeof fetch
  return asked
}

async function seed(bots: ReturnType<typeof botProfile>[], active = bots[0]?.id) {
  await seedSettings({ developer: true, activeProfileId: active })
  await db.profiles.clear()
  await db.profiles.bulkPut(bots)
  await db.messages.clear()
  await db.conversations.clear()
  await db.drafts.clear()
}

const screen = () => (
  <MemoryRouter initialEntries={["/code/new"]}>
    <Path />
    <Routes>
      <Route path="/code/new" element={<NewSessionScreen slot="route" />} />
      <Route path="/projects" element={<p data-projects />} />
    </Routes>
  </MemoryRouter>
)

const pill = () => find('[data-slot="composer-slot"] button[aria-label^="Project"]')
const botPill = () => find('[data-slot="composer-slot"] button[aria-label^="Bot: "]')
const sheet = () => find('[role="dialog"]')
const rows = () => findAll('[role="dialog"] li').map(wordsOf)
const rowButton = (label: string) => findText('[role="dialog"] button', label)
const search = () => find('[role="dialog"] input[type="search"]')

async function openSheet() {
  await until(async () => Boolean(pill()), "the project pill")
  await click(pill())
  await until(async () => Boolean(sheet()), "the project sheet")
}

async function switchBot(name: string) {
  await click(botPill())
  await until(
    async () => findAll('[role="menuitemradio"]').some((one) => wordsOf(one) === name),
    `${name} in the bot picker`,
  )
  await click(findAll('[role="menuitemradio"]').find((one) => wordsOf(one) === name) ?? null)
  await until(
    async () => botPill()?.getAttribute("aria-label") === `Bot: ${name}`,
    `${name} picked`,
  )
}

test("the sheet lists the bot's projects, the search narrows them, and a pick names the pill", async () => {
  const host = "sheet-pick"
  const alpha = botProfile(host, { id: "bot-a", botId: "bot-1", name: "Alpha", createdAt: 1 })
  await seed([alpha])
  const asked = serve({ [host]: [HOME, OLD, BROKEN, CLONING, NO_REPOS, MAZE] })

  await mount(screen(), async () => {
    await until(async () => Boolean(pill()), "the project pill")
    assert.equal(pill()?.getAttribute("aria-label"), "Project", "no project picked yet")
    // The screen opens on the bot's remembered project, so it reads the list as it opens.
    assert.deepEqual(asked, [host], "the screen reads the bot's projects as it opens")

    await openSheet()
    await until(async () => rows().length === 5, "the bot's projects")
    assert.deepEqual(asked, [host, host], "the screen opens on a read, and the sheet reads again as it opens")
    assert.equal(
      wordsOf(find('[role="dialog"] h2') as Element),
      "Projects",
      "the sheet names the list it shows, not the one project a reader is about to pick",
    )
    assert.equal(
      sheet()?.querySelectorAll('[data-slot="row-when"]').length,
      0,
      "and a project's row gives no time: when a project was last worked on says nothing to a reader",
    )
    assert.ok(rows()[0].includes("Maze"), "pinned first, as the Projects list orders them")
    const text = sheet()?.textContent ?? ""
    assert.ok(!text.includes("Old work"), "an archived project is not listed at all")

    // The search at the sheet's top narrows the rows, and clearing it brings them back.
    await type(search(), "maze")
    await until(async () => rows().length === 1, "the search's one row")
    assert.ok(rows()[0].includes("Maze"), "the row the search kept")
    await type(search(), "")
    await until(async () => rows().length === 5, "every row again")

    // A failed project says its error and takes no press; a cloning one says how far it has got.
    assert.ok((sheet()?.textContent ?? "").includes(ERROR), "the failed clone's own error")
    assert.ok(rowButton(ERROR)?.hasAttribute("disabled"), "a failed project cannot be picked")
    assert.ok(
      rowButton("Cloning 1 of 1")?.hasAttribute("disabled"),
      "a project still cloning cannot be picked",
    )
    assert.ok(
      rowButton("No repositories")?.hasAttribute("disabled"),
      "a ready project with nowhere to work says so and cannot be picked",
    )

    await click(rowButton("Maze"))
    await until(async () => pill()?.getAttribute("aria-label") === "Project: Maze", "the pick")
    assert.ok(wordsOf(pill()).includes("Maze"), "the pill reads the project's name")
    assert.ok(!sheet(), "the sheet shuts on the pick")

    // Opened again, the row the pill holds is drawn as the picked one.
    await openSheet()
    await until(async () => rows().length === 5, "the sheet's rows again")
    assert.equal(
      rowButton("Maze")?.getAttribute("aria-current"),
      "true",
      "the project the pill holds is the row drawn as picked",
    )
  })
})

test("switching bots keeps the project on the same host and empties it on another", async () => {
  const shared = "sheet-shared"
  const other = "sheet-other"
  const alpha = botProfile(shared, { id: "bot-a", botId: "bot-1", name: "Alpha", createdAt: 1 })
  const beta = botProfile(shared, { id: "bot-b", botId: "bot-2", name: "Beta", createdAt: 2 })
  const gamma = botProfile(other, { id: "bot-c", botId: "bot-3", name: "Gamma", createdAt: 3 })
  await seed([alpha, beta, gamma])
  serve({ [shared]: [MAZE, HOME], [other]: [] })

  await mount(screen(), async () => {
    await openSheet()
    await until(async () => rows().length === 2, "Alpha's projects")
    await click(rowButton("Maze"))
    await until(async () => pill()?.getAttribute("aria-label") === "Project: Maze", "the pick")

    // Two bots on one server share its projects, so the pick survives the switch.
    await switchBot("Beta")
    await until(async () => pill()?.getAttribute("aria-label") === "Project: Maze", "kept on Beta")

    // Another host is another project list: the pill empties, and going back does not restore it.
    await switchBot("Gamma")
    await until(async () => pill()?.getAttribute("aria-label") === "Project", "emptied on Gamma")
    await switchBot("Alpha")
    assert.equal(pill()?.getAttribute("aria-label"), "Project", "the emptied pick is gone")
  })
})

test("a bot with no projects says so and offers New project, which opens the Projects list", async () => {
  const host = "sheet-none"
  const delta = botProfile(host, { id: "bot-d", botId: "bot-4", name: "Delta", createdAt: 1 })
  await seed([delta])
  serve({ [host]: [] })

  await mount(screen(), async () => {
    await openSheet()
    await until(
      async () => (sheet()?.textContent ?? "").includes("No projects on Delta."),
      "the line",
    )
    assert.equal(rows().length, 0, "no row to pick")
    await click(findText('[role="dialog"] button', "New project"))
    await until(async () => path() === "/projects", "the Projects list")
  })
})
