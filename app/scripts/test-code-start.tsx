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
import { projectKey } from "@/lib/project-list"
import { projectRecordKey, reposRecordKey } from "@/lib/code-choice"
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
  withNotes,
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

/** A second project of the same bot, for a route that names one the memory doesn't. */
const ATLAS = {
  ...MAZE,
  id: "p_atlas",
  name: "Atlas",
  folders: [{ ...folder("atlas"), is_primary: true }],
}

/** A project a chip keeps because a session of it is open, though it can take no new one. */
const OLD = { ...MAZE, id: "p_old", name: "Old", archived: true }

/** The bot's host, answering its projects where the sheet reads them and nothing else. */
function serve() {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input))
    if (url.pathname.endsWith("/plugins/gots/projects"))
      return json({ object: "gots.projects", projects: [MAZE, ATLAS, OLD] })
    return json({})
  }) as typeof fetch
}

/** What the session's own screen would read from the address it was handed. */
const Handed = () => {
  const state = useLocation().state as { handover?: { text: string } } | null
  return <p data-handed>{state?.handover?.text ?? ""}</p>
}

const screen = (state?: { project?: string }) => (
  <MemoryRouter initialEntries={[{ pathname: "/code/new", state }]}>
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
  await db.codeChoices.clear()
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

test("nothing chosen says so in passing and leaves Send disabled, and the field takes the words", async () => {
  await seeded()
  await withNotes(async (said) => {
    await mount(screen(), async () => {
      await pickMaze()
      for (let index = 0; index < 3; index += 1) await click(toggles()[index])
      assert.ok(
        rows().every((row) => row.className.includes("border-dashed")),
        "every repository switched off",
      )
      assert.deepEqual(
        said,
        ["Select a repository to start a session."],
        "the last one switched off says what to do, once",
      )
      assert.ok(sendButton()?.hasAttribute("disabled"), "Send is disabled")
      const field = composerField()
      assert.ok(field && !field.hasAttribute("disabled"), "and the field still takes the words")
      await type(field, "Fix the flaky test")
      assert.equal(composerField()?.value, "Fix the flaky test", "the words stay in the field")
      await sendPress()
      assert.equal(await db.conversations.count(), 0, "and no send is made")
    })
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

test("the screen opens on the remembered project, with its remembered repositories", async () => {
  await seeded()
  // A start made on another device, pulled with the account's `code` document: two of Maze's three
  // repositories, the third left out.
  await db.codeChoices.put({ id: projectRecordKey(bot.id), at: 1, projectId: "p_maze" })
  await db.codeChoices.put({
    id: reposRecordKey(bot.id, "p_maze"),
    at: 2,
    paths: ["/hermes/projects/app", "/hermes/projects/site"],
  })
  await mount(screen(), async () => {
    await until(
      async () => pill()?.getAttribute("aria-label") === "Project: Maze",
      "the remembered project",
    )
    await until(async () => rows().length === 3, "the project's repositories")
    assert.deepEqual(
      toggles().map((button) => button.getAttribute("aria-pressed")),
      ["true", "true", "false"],
      "the remembered set open, the repository it left out still switched off",
    )
    await type(composerField(), "Carry on")
    assert.ok(
      sendButton() && !sendButton()?.hasAttribute("disabled"),
      "so the next message starts the session without a pick",
    )
  })
})

test("a project carried on the route wins over the remembered one", async () => {
  await seeded()
  await db.codeChoices.put({ id: projectRecordKey(bot.id), at: 1, projectId: "p_maze" })
  await mount(screen({ project: projectKey(bot, "p_atlas") }), async () => {
    await until(
      async () => pill()?.getAttribute("aria-label") === "Project: Atlas",
      "the project the route names",
    )
    await until(async () => rows().length === 1, "its repositories")
    assert.deepEqual(rows().map(wordsOf), ["mock-user/atlas"], "not the remembered project's")
  })
})

test("a carried project that cannot take a session opens on nothing", async () => {
  await seeded()
  // An archived project is still a chip while a session of it is open, and the chip carries it here
  // as if the reader had filtered to it. It must not open as one to start in: the send would write a
  // session the host refuses on every turn, with every repository chosen and no line saying why.
  await mount(screen({ project: projectKey(bot, "p_old") }), async () => {
    await until(() => Boolean(pill()), "the project pill")
    assert.equal(pill()?.getAttribute("aria-label"), "Project", "the pill names no project")
    assert.equal(rows().length, 0, "and no repository stands under the face")
    const field = composerField()
    assert.ok(field, "the composer")
    await type(field, "Fix the flaky test")
    assert.ok(sendButton()?.hasAttribute("disabled"), "and there is nothing to send")
  })
})

test("a remembered project the bot no longer has opens on nothing", async () => {
  await seeded()
  await db.codeChoices.put({ id: projectRecordKey(bot.id), at: 1, projectId: "p_gone" })
  await mount(screen(), async () => {
    await until(() => Boolean(composerField()), "the composer")
    await until(() => Boolean(pill()), "the project pill")
    assert.equal(pill()?.getAttribute("aria-label"), "Project", "the pill names no project")
    assert.ok(
      (document.body.textContent ?? "").includes("Pick a project to start."),
      "and the list's place says a project is what it needs",
    )
    assert.equal(rows().length, 0, "with no repositories under the face")
  })
})

test("a send remembers the project and the repositories for the next visit", async () => {
  await seeded()
  await mount(screen(), async () => {
    await pickMaze()
    await click(toggles()[2])
    await type(composerField(), "Fix the flaky test")
    await sendPress()
    await until(async () => (await db.codeChoices.count()) === 2, "the remembered choice")
    const records = await db.codeChoices.toArray()
    const project = records.find((row) => row.id === projectRecordKey(bot.id))
    const repos = records.find((row) => row.id === reposRecordKey(bot.id, "p_maze"))
    assert.equal(project?.projectId, "p_maze", "the bot's last started project")
    assert.deepEqual(
      repos?.paths,
      ["/hermes/projects/app", "/hermes/projects/site"],
      "and that project's repositories as they were when the session started",
    )
    assert.ok(
      (project?.at ?? 0) > 0 && project?.at === repos?.at,
      "both at the moment of the start",
    )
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

test("a bot switch keeps the project the screen opened on, and follows the new bot's memory", async () => {
  // Two bots on one host share their projects, so a switch between them keeps the pick — whether the
  // reader pressed it or the screen opened on it. A bot on another host is another list: the screen
  // falls back to that bot's own remembered project, and to nothing when it has none.
  const alpha = botProfile("same-host", { id: "bot-a", botId: "bot-1", name: "Alpha", createdAt: 1 })
  const beta = botProfile("same-host", { id: "bot-b", botId: "bot-2", name: "Beta", createdAt: 2 })
  const gamma = botProfile("other-host", { id: "bot-c", botId: "bot-3", name: "Gamma", createdAt: 3 })
  await seedSettings({ developer: true, activeProfileId: alpha.id })
  await db.profiles.clear()
  await db.profiles.bulkPut([alpha, beta, gamma])
  await db.conversations.clear()
  await db.codeChoices.clear()
  await db.codeChoices.bulkPut([
    { id: projectRecordKey(alpha.id), at: 1, projectId: "p_maze" },
    { id: projectRecordKey(beta.id), at: 1, projectId: "p_atlas" },
  ])
  serve()
  const botPill = () => find('[data-slot="composer-slot"] button[aria-label^="Bot:"]')
  const switchTo = async (name: string) => {
    await click(botPill())
    await until(
      async () => Boolean(findText('[role="menuitemradio"]', name)),
      `${name} in the bot picker`,
    )
    await click(findText('[role="menuitemradio"]', name))
    await until(async () => botPill()?.getAttribute("aria-label") === `Bot: ${name}`, `${name}`)
  }
  await mount(screen(), async () => {
    await until(async () => pill()?.getAttribute("aria-label") === "Project: Maze", "the memory")
    await switchTo("Beta")
    assert.equal(
      pill()?.getAttribute("aria-label"),
      "Project: Maze",
      "the same host keeps the project the screen opened on",
    )
    await switchTo("Gamma")
    assert.equal(
      pill()?.getAttribute("aria-label"),
      "Project",
      "another host with no memory of its own opens on nothing",
    )
    await switchTo("Alpha")
    assert.equal(
      pill()?.getAttribute("aria-label"),
      "Project: Maze",
      "back on the bot whose memory it is",
    )
  })
})
