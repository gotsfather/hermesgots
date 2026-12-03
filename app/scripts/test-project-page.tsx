/**
 * Project Details' bar and its menu (G5, G7): the header draws the project's description and its
 * archived line and no repository chips, and the title block — the title and the line under it — is
 * the press that opens "Edit project". Edit has left the "…" menu; AFK, Pin, Archive and Delete stay.
 *
 * Mounted at the route over a seeded device and a faked host, because the claim is the page's own
 * wiring. A sheet's content lives in a portal, so a sheet is read off `document`. Geometry — the
 * block's 44px — is the sweep's; a DOM without layout measures nothing.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { MemoryRouter, Route, Routes } from "react-router"

import { ProjectPage } from "@/routes/project"
import { db, type Profile } from "@/lib/db"
import type { HermesProject } from "@/lib/hermes"

import {
  absent,
  botProfile,
  click,
  find,
  findAll,
  labelled,
  mount,
  Path,
  path,
  projectHost,
  seedSettings,
  text,
  until,
  wordsOf,
} from "./component-kit.tsx"

const PROJECT_ID = "p_page"
const REPO = "mock-user/maze"

function project(patch: Partial<HermesProject> = {}): HermesProject {
  return {
    id: PROJECT_ID,
    name: "Maze",
    description: "A maze to solve",
    createdAt: 1,
    status: "ready",
    archived: false,
    folders: [
      { path: `/hermes/projects/${PROJECT_ID}/maze`, label: "maze", git: true, repo: REPO },
    ],
    ...patch,
  }
}

/**
 * The page over its own connection: a bot whose name is the case's, so the plugin's answer and the
 * projects list a case's host gave are never the ones the case before it left remembered. A session
 * is seeded too, since a project's page reads them as it opens.
 */
async function standUp(name: string, patch: Partial<HermesProject> = {}) {
  const bot = botProfile(`project-page-${name}`, { id: `bot-page-${name}`, name: "Page bot" })
  await seedSettings({ developer: true, activeProfileId: bot.id })
  await db.profiles.clear()
  await db.profiles.put(bot)
  await db.conversations.clear()
  await db.conversations.bulkPut([
    {
      id: `s-${name}`,
      profileId: bot.id,
      projectId: PROJECT_ID,
      title: "A session in the project",
      hermesSessionId: `s-${name}-hermes`,
      createdAt: 10,
      updatedAt: 20,
      changedAt: 20,
    },
  ])
  projectHost({ host: `project-page-${name}`, projects: [project(patch)], features: ["afk"] })
  return bot
}

const at = (bot: Profile) => (
  <MemoryRouter initialEntries={[`/projects/${bot.id}/${PROJECT_ID}`]}>
    <Path />
    <Routes>
      <Route path="/projects/:profileId/:projectId" element={<ProjectPage />} />
      <Route path="/projects" element={<p>the projects list</p>} />
    </Routes>
  </MemoryRouter>
)

const sheet = () => find('[role="dialog"]')
const sheetTitle = () => wordsOf(find('[role="dialog"] h2'))
const titlePress = () => find("[data-chat-settings-open]")
const menuRows = () => findAll('[role="menuitem"]').map(wordsOf)
const optionsButton = () => labelled("button", "Project options")

test("the header draws the description and the archived line, and no repository chip", async () => {
  const bot = await standUp("chips", { archived: true })

  await mount(at(bot), async () => {
    await until(() => text().includes("A maze to solve"), "the project's description")

    assert.ok(text().includes("Archived"), "the archived line still stands")
    // The line under the title still names the bot and its repository, which is what narrowing the
    // block's guard had to keep.
    const line = wordsOf(find('[data-slot="header-line"]'))
    assert.ok(line.includes("Page bot"), "the line names the bot")
    assert.ok(line.includes(REPO), "and the repository")

    // A chip is the list item `RepoChips` draws, its words the repository's name. A span reading the
    // same name is the line above, which is why the claim is about the chip and not the words.
    const chips = findAll("li").filter((one) => wordsOf(one) === REPO)
    assert.equal(chips.length, 0, "no repository chip is drawn")
  })
})

test("pressing the title opens Edit project", async () => {
  const bot = await standUp("title")

  await mount(at(bot), async () => {
    await until(() => Boolean(titlePress()), "the header's title as a press")
    await click(titlePress())
    await until(() => Boolean(sheet()), "the Edit project sheet, from the title")
    assert.equal(sheetTitle(), "Edit project", "the sheet names what it edits")
  })
})

test("pressing the line under the title opens it too", async () => {
  const bot = await standUp("line")

  await mount(at(bot), async () => {
    await until(() => Boolean(find('[data-slot="header-line"]')), "the line under the title")
    await click(find('[data-slot="header-line"]'))
    await until(() => Boolean(sheet()), "the Edit project sheet, from the line")
    assert.equal(sheetTitle(), "Edit project", "one block, one press, either line")
  })
})

test("the back control leaves for the projects list and opens nothing", async () => {
  const bot = await standUp("back")

  await mount(at(bot), async () => {
    await until(() => Boolean(labelled("button", "Back to Projects")), "the back control")
    const back = labelled("button", "Back to Projects")
    assert.ok(
      !find('[data-slot="header-middle"]')?.contains(back),
      "the back control is no part of the title's press",
    )

    await click(back)
    await until(() => path() === "/projects", "the projects list")
    absent('[role="dialog"]', "the press opened no sheet")
  })
})

test("the menu holds AFK, Pin, Archive and Delete, and no Edit", async () => {
  const bot = await standUp("menu")

  await mount(at(bot), async () => {
    await until(() => Boolean(optionsButton()), "the project's options")
    await click(optionsButton())
    await until(() => menuRows().length > 0, "the menu open")

    const rows = menuRows()
    assert.ok(!rows.some((one) => one.includes("Edit")), "Edit has left the menu")
    assert.deepEqual(
      rows,
      ["AFK", "Pin", "Archive", "Delete"],
      "what the menu still holds, in its order",
    )
  })
})
