/**
 * New project, mounted on its own: the bot control, the host's repositories under it, the search over
 * them, a picked repo's chip, and the project a Create posts. These are today's behaviour, pinned
 * before the sheet's bot control becomes a row of cards and a bot switch starts keeping the draft —
 * so a later step reads as a change to a sheet that was already said out loud.
 *
 * Behaviour only: a DOM without layout measures nothing, so the list's 16rem height, its scroll and
 * the sheet's own size are the sweep's.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { act } from "react"

import { NewProjectPopup } from "@/components/new-project"
import { db, type Profile } from "@/lib/db"

import {
  botProfile,
  click,
  findAll,
  find,
  findText,
  labelled,
  mount,
  projectHost,
  seedSettings,
  type,
  until,
  wordsOf,
} from "./component-kit.tsx"

const HOST = "new-project"
const ALPHA = botProfile(HOST, { id: "bot-alpha", botId: "bot-1", name: "Alpha", createdAt: 1 })
const BETA = botProfile(HOST, { id: "bot-beta", botId: "bot-2", name: "Beta", createdAt: 2 })

const REPOS = [
  { fullName: "mock-user/maze", description: "A maze to solve" },
  { fullName: "mock-user/engine", description: "The engine under it", private: true },
  { fullName: "mock-user/notes", description: null },
]

async function seed(profiles: Profile[] = [ALPHA, BETA]) {
  await seedSettings({ developer: true, activeProfileId: profiles[0]?.id })
  await db.profiles.clear()
  await db.profiles.bulkPut(profiles)
}

const sheet = () => find('[role="dialog"]')
const bot = () => find("#project-bot")
const repoRows = () => findAll('[role="dialog"] button[role="checkbox"]')
const search = () => find('[role="dialog"] input[type="search"]')
const createButton = () => findText('button[type="submit"]', "Create project")

const newProject = (onCreated: (profile: Profile, name: string) => void = () => {}) => (
  <NewProjectPopup open onOpenChange={() => {}} profiles={[ALPHA, BETA]} onCreated={onCreated} />
)

test("the bot is a Select with one item per bot, and the host's repositories list under it", async () => {
  await seed()
  projectHost({ host: HOST, repos: REPOS })

  await mount(newProject(), async () => {
    await until(() => Boolean(sheet()), "the New project sheet")

    // The bot control is the app's Select: a combobox the Bot label names, one item per bot.
    const control = bot()
    assert.ok(control, "the sheet draws the Bot control")
    assert.equal(control.getAttribute("role"), "combobox", "the app's Select, not a bare field")
    assert.equal(
      wordsOf(find('#project-bot [data-slot="select-value"]')),
      "Alpha",
      "and it reads the bot the form opened on",
    )

    await click(control)
    await until(() => findAll('[role="option"]').length === 2, "one item per bot")
    assert.deepEqual(
      findAll('[role="option"]').map(wordsOf),
      ["Alpha", "Beta"],
      "each bot by the label a list gives it",
    )

    // The repositories are the ones the host answered with.
    await until(() => repoRows().length === REPOS.length, "the host's repositories")
    const rows = repoRows().map(wordsOf)
    for (const repo of REPOS)
      assert.ok(rows.some((row) => row.includes(repo.fullName)), `the list holds ${repo.fullName}`)

    // The search narrows the list to the repos it matches.
    assert.equal(
      search()?.getAttribute("aria-label"),
      "Search mock-user's repositories",
      "the field is named for the account whose repos it searches",
    )
    await type(search(), "maze")
    await until(() => repoRows().length === 1, "the search's one repo")
    assert.ok(wordsOf(repoRows()[0]).includes("mock-user/maze"), "the row the search kept")
    await type(search(), "")
    await until(() => repoRows().length === REPOS.length, "every repo again")

    // A press picks the repo: the row says so and a chip carries it.
    await click(repoRows()[0])
    assert.equal(
      repoRows()[0].getAttribute("aria-checked"),
      "true",
      "the pressed row is drawn as picked",
    )
    assert.ok(labelled("button", "Remove mock-user/maze"), "and the pick is a chip of its own")
  })
})

test("Create posts the name, the description and the picked repositories", async () => {
  await seed()
  const asked = projectHost({ host: HOST, repos: REPOS })
  const created: { profile: Profile; name: string }[] = []

  await mount(
    newProject((profile, name) => {
      created.push({ profile, name })
    }),
    async () => {
      await until(() => repoRows().length === REPOS.length, "the host's repositories")

      await type(find("#project-name"), "Maze runner")
      await type(find("#project-description"), "A project about a maze")
      await click(findText('button[role="checkbox"]', "mock-user/maze"))
      await click(findText('button[role="checkbox"]', "mock-user/notes"))

      const create = createButton()
      assert.ok(create, "Create is offered")
      assert.ok(!create.hasAttribute("disabled"), "and a name is all it waits on")
      // The form's own submit, since a DOM without a browser does not submit on the button's click.
      await act(async () => {
        create.closest("form")?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
      })

      await until(
        () => asked.some((one) => one.method === "POST" && one.path.endsWith("/plugins/gots/projects")),
        "the project Create posts",
      )
      const post = asked.find(
        (one) => one.method === "POST" && one.path.endsWith("/plugins/gots/projects"),
      )
      assert.deepEqual(
        post?.body,
        {
          name: "Maze runner",
          description: "A project about a maze",
          repos: ["mock-user/maze", "mock-user/notes"],
        },
        "the trimmed words and the picks, in the order they were made",
      )

      await until(() => created.length === 1, "the sheet's hand-back")
      assert.equal(created[0].name, "Maze runner", "the created project's name")
      assert.equal(created[0].profile.id, ALPHA.id, "and the bot it was made on")
    },
  )
})
