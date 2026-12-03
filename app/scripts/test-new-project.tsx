/**
 * New project, mounted on its own: the bot control, the host's repositories under it, the search over
 * them, a picked repo's chip, and the project a Create posts.
 *
 * Behaviour only: a DOM without layout measures nothing, so the list's 16rem height, its scroll, the
 * cards' row-becoming-a-grid and the sheet's own size are the sweep's. A card's Enter and Space are
 * the browser's own default action on a button and are not reachable here either; what this tier
 * pins is that every card is a real tab stop (`tabIndex` 0) and that a press picks it.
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
  missing,
  mount,
  projectHost,
  seedSettings,
  text,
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

const SWITCH_LINE =
  "Changing bot clears the repositories you picked. The name and description stay."

async function seed(profiles: Profile[] = [ALPHA, BETA]) {
  await seedSettings({ developer: true, activeProfileId: profiles[0]?.id })
  await db.profiles.clear()
  await db.profiles.bulkPut(profiles)
}

const sheet = () => find('[role="dialog"]')
const cards = () => findAll('[role="dialog"] [role="radio"]')
const repoRows = () => findAll('[role="dialog"] button[role="checkbox"]')
const search = () => find('[role="dialog"] input[type="search"]')
const createButton = () => findText('button[type="submit"]', "Create project")

const newProject = (onCreated: (profile: Profile, name: string) => void = () => {}) => (
  <NewProjectPopup open onOpenChange={() => {}} profiles={[ALPHA, BETA]} onCreated={onCreated} />
)

test("the host's repositories list under the bot field, and the search narrows them", async () => {
  await seed()
  projectHost({ host: HOST, repos: REPOS })

  await mount(newProject(), async () => {
    await until(() => Boolean(sheet()), "the New project sheet")

    // The Bot field is still there, above the repositories.
    assert.ok(findText('[data-slot="field-label"]', "Bot"), "the sheet keeps the Bot label")

    // The repositories are the ones the host answered with.
    await until(() => repoRows().length === REPOS.length, "the host's repositories")
    const rows = repoRows().map(wordsOf)
    for (const repo of REPOS)
      assert.ok(
        rows.some((row) => row.includes(repo.fullName)),
        `the list holds ${repo.fullName}`,
      )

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

test("the bot is a radiogroup of cards, one per bot, and a press moves the choice", async () => {
  await seed()
  projectHost({ host: HOST, repos: REPOS })

  await mount(newProject(), async () => {
    await until(() => cards().length === 2, "a card per bot")

    const group = find('[role="dialog"] [role="radiogroup"]')
    assert.ok(Boolean(group), "the bots are drawn as a group")
    assert.equal(group?.getAttribute("aria-label"), "Bot", "named for what it picks")

    // Each card is its bot's face over its name, and every one is a tab stop of its own.
    const drawn = cards()
    for (const [index, name] of ["Alpha", "Beta"].entries()) {
      const card = drawn[index]
      assert.equal(wordsOf(card), name, `${name}'s card names it`)
      const picture = card.querySelector('[role="img"]')
      assert.ok(Boolean(picture), `${name}'s card draws its picture`)
      assert.ok(Boolean(picture?.querySelector("img")), "the picture is a face, not a glyph")
      assert.equal((card as HTMLElement).tabIndex, 0, `${name}'s card is a tab stop`)
    }

    // The form opened on Alpha: its card is checked, and a radio says checked rather than pressed.
    assert.equal(drawn[0].getAttribute("aria-checked"), "true", "the open bot is the checked card")
    assert.equal(drawn[1].getAttribute("aria-checked"), "false", "and the other is not")
    assert.ok(!drawn[0].hasAttribute("aria-pressed"), "a radio never also says pressed")

    // A press picks the other bot, and the first stops being picked.
    await click(drawn[1])
    await until(
      () => cards()[1]?.getAttribute("aria-checked") === "true",
      "the pressed card checked",
    )
    assert.equal(cards()[0].getAttribute("aria-checked"), "false", "the one before it unchecked")

    // Nothing of the Select is left in the sheet.
    assert.equal(findAll('[role="combobox"]').length, 0, "no combobox")
    assert.ok(missing('[data-slot="select-trigger"]'), "no Select trigger")
    assert.equal(findAll('[role="option"]').length, 0, "no option list")
  })
})

test("a bot switch keeps the name and description and clears the picks", async () => {
  await seed()
  const asked = projectHost({ host: HOST, repos: REPOS })

  await mount(newProject(), async () => {
    await until(() => repoRows().length === REPOS.length, "the host's repositories")

    await type(find("#project-name"), "Maze runner")
    await type(find("#project-description"), "A project about a maze")
    await click(findText('button[role="checkbox"]', "mock-user/maze"))
    await click(findText('button[role="checkbox"]', "mock-user/engine"))

    // While a repository is held, the sheet says what a switch costs.
    assert.ok(text().includes(SWITCH_LINE), "the sheet says a switch clears the picks")

    const reads = (part: string) => asked.filter((one) => one.path.endsWith(part)).length
    const statusReads = reads("/plugins/gots/github")
    const repoReads = reads("/plugins/gots/github/repos")

    // Another bot's card: the words are the draft's, and only the repositories are the bot's.
    await click(cards()[1])
    await until(() => cards()[1]?.getAttribute("aria-checked") === "true", "the other bot checked")
    await until(() => reads("/plugins/gots/github/repos") > repoReads, "the new bot's repositories")

    assert.equal(
      (find("#project-name") as HTMLInputElement).value,
      "Maze runner",
      "the name stays",
    )
    assert.equal(
      (find("#project-description") as HTMLTextAreaElement).value,
      "A project about a maze",
      "the description stays",
    )
    assert.ok(
      missing('button[aria-label="Remove mock-user/maze"]'),
      "the first pick is cleared",
    )
    assert.ok(
      missing('button[aria-label="Remove mock-user/engine"]'),
      "the second pick is cleared",
    )
    assert.equal(
      wordsOf(findText('[data-slot="field-label"]', "Repositories")),
      "Repositories",
      "the count goes with the picks",
    )
    assert.ok(!text().includes(SWITCH_LINE), "the line leaves with the last pick")
    assert.equal(reads("/plugins/gots/github"), statusReads + 1, "the new bot's status was read")
    assert.equal(reads("/plugins/gots/github/repos"), repoReads + 1, "its repositories were read")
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
        create
          .closest("form")
          ?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
      })

      await until(
        () =>
          asked.some((one) => one.method === "POST" && one.path.endsWith("/plugins/gots/projects")),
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
