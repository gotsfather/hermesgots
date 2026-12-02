/**
 * New session, from the repositories under the bot's face to the first message that starts it: the
 * project's repositories, every one chosen on a first visit, a tap switching one off and on again,
 * Send disabled with its line while none is chosen — and the first send making one session in the
 * folders still chosen, handed to that session's own screen as a new chat hands its first message
 * over.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter, Route, Routes, useLocation } from "react-router"

import { NewSessionScreen } from "@/components/new-session-screen"
import { db, type Conversation } from "@/lib/db"
import {
  Path,
  botProfile,
  click,
  composerField,
  find,
  findAll,
  findText,
  json,
  mount,
  path,
  seedSettings,
  sendPress,
  type,
  until,
  wordsOf,
} from "./component-kit.tsx"

const bot = botProfile("code-start", { id: "bot-start", name: "Starter" })

const folder = (at: string) => ({
  path: `/hermes/projects/${at}`,
  label: null,
  is_primary: false,
  git: true,
  repo: `mock-user/${at}`,
  branch: "main",
})

/** A project in the plugin's own wire shape, as `GET /plugins/gots/projects` answers it. */
const MAZE = {
  id: "p_maze",
  name: "Maze",
  description: null,
  created_at: 1_780_000_000,
  last_active: 1_790_000_000,
  status: "ready",
  error: null,
  archived: false,
  folders: [{ ...folder("app"), is_primary: true }, folder("site"), folder("docs")],
}

/** The bot's host, answering its projects where the sheet reads them and nothing else. */
function serve() {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input))
    if (url.pathname.endsWith("/plugins/gots/projects"))
      return json({ object: "gots.projects", projects: [MAZE] })
    return json({})
  }) as typeof fetch
}

/** What the session's own screen would read from the address it was handed. */
const Handed = () => {
  const state = useLocation().state as { handover?: { text: string } } | null
  return <p data-handed>{state?.handover?.text ?? ""}</p>
}

const screen = () => (
  <MemoryRouter initialEntries={["/code/new"]}>
    <Path />
    <Routes>
      <Route path="/code/new" element={<NewSessionScreen slot="route" />} />
      <Route path="/c/:id" element={<Handed />} />
    </Routes>
  </MemoryRouter>
)

const pill = () => find('[data-slot="composer-slot"] button[aria-label^="Project"]')
const sheet = () => find('[role="dialog"]')
const rows = () => findAll('[aria-label="Repositories"] li')
const toggles = () => findAll('[aria-label="Repositories"] button')
const sendButton = () => find('button[aria-label="Send"]')

async function seeded() {
  await seedSettings({ developer: true, activeProfileId: bot.id })
  await db.profiles.clear()
  await db.profiles.put(bot)
  await db.messages.clear()
  await db.conversations.clear()
  await db.drafts.clear()
  serve()
}

/** Picks Maze through the sheet, and waits for its repositories to stand under the face. */
async function pickMaze() {
  await until(async () => Boolean(pill()), "the project pill")
  await click(pill())
  await until(async () => Boolean(sheet()), "the project sheet")
  await until(async () => Boolean(findText('[role="dialog"] button', "Maze")), "the project's row")
  await click(findText('[role="dialog"] button', "Maze"))
  await until(async () => pill()?.getAttribute("aria-label") === "Project: Maze", "the pick")
  await until(async () => rows().length === 3, "the project's repositories")
}

test("New session draws a bot pill and a composer, and typing into it writes nothing", async () => {
  await seedSettings({ developer: true, activeProfileId: bot.id })
  await db.profiles.clear()
  await db.profiles.put(bot)
  await db.messages.clear()
  await db.conversations.clear()
  await db.drafts.clear()
  // A bot that answers: its face and line are drawn and its composer is the one to type in.
  globalThis.fetch = async () => json({})
  await mount(screen(), async () => {
    await until(async () => Boolean(composerField()), "the composer")
    const pill = find('[data-slot="composer-slot"] button[aria-label^="Bot:"]')
    assert.equal(
      pill?.getAttribute("aria-label"),
      "Bot: Starter",
      "the composer's own bot pill, naming the bot the session would go to",
    )
    assert.ok(
      find('[data-slot="header-title"]') &&
        wordsOf(find('[data-slot="header-title"]')) === "New session",
      "the bar names the screen an address can be reloaded at",
    )

    await type(composerField(), "Fix the flaky test")
    await sendPress()
    assert.equal(await db.conversations.count(), 0, "typing and a send write no session")
  })
})

test("a project's repositories stand under the face, every one chosen on a first visit", async () => {
  await seeded()
  await mount(screen(), async () => {
    await until(() => Boolean(composerField()), "the composer")
    assert.ok(
      (document.body.textContent ?? "").includes("Pick a project to start."),
      "without a project, the list's place says a project is what it needs",
    )
    assert.equal(rows().length, 0, "and there is no list before one is picked")

    await pickMaze()
    assert.deepEqual(
      rows().map(wordsOf),
      ["mock-user/app", "mock-user/site", "mock-user/docs"],
      "one row per repository, in the project's order",
    )
    assert.deepEqual(
      toggles().map((button) => button.getAttribute("aria-pressed")),
      ["true", "true", "true"],
      "every one chosen on a first visit",
    )
    assert.ok(
      rows().every((row) => row.className.includes("bg-muted")),
      "each chosen row keeps the grey",
    )
    assert.ok(
      rows().every((row) => !row.className.includes("border-dashed")),
      "and none takes the dashed outline",
    )
  })
})

test("a tap switches a repository off and on again", async () => {
  await seeded()
  await mount(screen(), async () => {
    await pickMaze()
    await click(toggles()[1])
    const [app, site] = rows()
    assert.ok(app.className.includes("bg-muted"), "the row left alone keeps its fill")
    assert.ok(!site.className.includes("bg-muted"), "the row switched off loses its grey")
    assert.ok(site.className.includes("border-dashed"), "and takes the dashed outline")
    assert.equal(toggles()[1].getAttribute("aria-pressed"), "false", "and says it is off")

    await click(toggles()[1])
    assert.ok(rows()[1].className.includes("bg-muted"), "a second tap switches it back on")
    assert.ok(!rows()[1].className.includes("border-dashed"), "with the outline gone")
    assert.equal(toggles()[1].getAttribute("aria-pressed"), "true", "and says it is on")
  })
})

test("nothing chosen leaves Send disabled with its line, and the field still takes the words", async () => {
  await seeded()
  await mount(screen(), async () => {
    await pickMaze()
    for (let index = 0; index < 3; index += 1) await click(toggles()[index])
    assert.ok(
      rows().every((row) => row.className.includes("border-dashed")),
      "every repository switched off",
    )
    assert.ok(sendButton()?.hasAttribute("disabled"), "Send is disabled")
    assert.ok(
      (document.body.textContent ?? "").includes("Pick at least one repository."),
      "with a line saying why",
    )
    const field = composerField()
    assert.ok(field && !field.hasAttribute("disabled"), "and the field still takes the words")
    await type(field, "Fix the flaky test")
    assert.equal(composerField()?.value, "Fix the flaky test", "the words stay in the field")
    await sendPress()
    assert.equal(await db.conversations.count(), 0, "and no send is made")
  })
})

test("the first send makes the session in the chosen repositories", async () => {
  await seeded()
  await mount(screen(), async () => {
    await pickMaze()
    // The third repository switched off: the session starts in the two still chosen.
    await click(toggles()[2])
    await type(composerField(), "Fix the flaky test")
    await sendPress()
    await until(async () => (await db.conversations.count()) === 1, "the session")
    const [row] = await db.conversations.toArray()
    assert.equal(row.profileId, bot.id, "the session is the bot's")
    assert.equal(row.projectId, "p_maze", "in the project picked")
    assert.deepEqual(
      row.startRepos,
      ["/hermes/projects/app", "/hermes/projects/site"],
      "in the folders still chosen, by path",
    )
    assert.equal(row.mode, "accept_edits", "with the mode the screen held")
    await until(async () => path().startsWith("/c/"), "the session's own screen")
    assert.equal(path(), `/c/${row.id}`, "the address of the session just made")
    assert.equal(find("[data-handed]")?.textContent, "Fix the flaky test", "handed its first turn")
  })
})

test("a second send while the session is being made makes no second one", async () => {
  await seeded()
  // The session's write waits until the case lets it, so both presses land while it is in flight.
  const add = db.conversations.add
  let release = () => {}
  const held = new Promise<void>((done) => (release = done))
  db.conversations.add = ((row: Conversation) =>
    held.then(() => add.call(db.conversations, row))) as typeof add
  try {
    await mount(screen(), async () => {
      await pickMaze()
      await type(composerField(), "Fix the flaky test")
      await sendPress()
      await type(composerField(), "And again")
      await sendPress()
      assert.equal(await db.conversations.count(), 0, "nothing is written while the write is held")
      release()
      await until(async () => (await db.conversations.count()) === 1, "the one session")
      assert.equal(await db.conversations.count(), 1, "a second press makes no second one")
    })
  } finally {
    db.conversations.add = add
  }
})
