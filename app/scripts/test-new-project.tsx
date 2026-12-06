/**
 * New project, mounted on its own: the bot control, the host's repositories under it, the search over
 * them, a picked repo's chip, and the project a Create posts.
 *
 * Behaviour, plus the one layout a DOM without layout can carry: a breakpoint's class *is* the rule, so
 * the drawer's flex chain and the list's 16rem turned from a ceiling into a floor are pinned by the
 * tokens at the end of this file, with each message saying what the token means. The pixels — the
 * list's height, its scroll, the drawer's own box — stay the sweep's (`pnpm e2e screens`), as do the
 * cards' row-becoming-a-grid and the sheet's size. A card's Enter and Space are the browser's own
 * default action on a button and are not reachable here either; what this tier pins is that the
 * group is one tab stop — the checked card `tabIndex` 0 and the rest −1 — that a press picks a card,
 * and that an arrow moves both the choice and the focus.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { act } from "react"

import { NewProjectPopup } from "@/components/new-project"
import { db, type Profile } from "@/lib/db"

import {
  botProfile,
  carries,
  click,
  findAll,
  find,
  findText,
  labelled,
  missing,
  mount,
  projectHost,
  seedSettings,
  settle,
  text,
  type,
  until,
  wordsOf,
} from "./component-kit.tsx"

const HOST = "new-project"
const ALPHA = botProfile(HOST, { id: "bot-alpha", botId: "bot-1", name: "Alpha", createdAt: 1 })
// On its own host — still answered by the one fake, whose filter passes a prefix — so a case can say
// which bot a read went to and not only that another read arrived.
const BETA = botProfile(`${HOST}-beta`, {
  id: "bot-beta",
  botId: "bot-2",
  name: "Beta",
  createdAt: 2,
})

const REPOS = [
  { fullName: "mock-user/maze", description: "A maze to solve" },
  { fullName: "mock-user/engine", description: "The engine under it", private: true },
  { fullName: "mock-user/notes", description: null },
]

const ASK_DESCRIPTION = "Your picked repositories will be cleared."
/** The line the sheet used to stand under the cards, which is now a question asked on a press. */
const STANDING_LINE = "Changing bot clears the repositories"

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

/** One key on a card, as the group's own handler hears it, answered with the event it dispatched. */
async function pressKeyOn(element: Element, key: string) {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })
  await act(async () => {
    element.dispatchEvent(event)
  })
  await settle()
  return event
}

test("the host's repositories list under the bot field, and the search narrows them", async () => {
  await seed()
  projectHost({ host: HOST, repos: REPOS })

  await mount(newProject(), async () => {
    await until(() => Boolean(sheet()), "the New project sheet")

    assert.ok(findText('[data-slot="field-label"]', "Bot"), "the sheet keeps the Bot label")

    await until(() => repoRows().length === REPOS.length, "the host's repositories")
    const rows = repoRows().map(wordsOf)
    for (const repo of REPOS)
      assert.ok(
        rows.some((row) => row.includes(repo.fullName)),
        `the list holds ${repo.fullName}`,
      )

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

    const drawn = cards()
    for (const [index, name] of ["Alpha", "Beta"].entries()) {
      const card = drawn[index]
      assert.equal(wordsOf(card), name, `${name}'s card names it`)
      const picture = card.querySelector('[role="img"]')
      assert.ok(Boolean(picture), `${name}'s card draws its picture`)
      assert.ok(Boolean(picture?.querySelector("img")), "the picture is a face, not a glyph")
    }
    // A card here is a choice, so it keeps the card's own background: only the plain tile over the
    // Chat list drops it (ADR 0211). The unchecked one is read, since the checked card's tint is the
    // background it wears instead.
    assert.match(
      drawn[1].getAttribute("class") ?? "",
      /\bbg-card\b/,
      "a card that is a choice keeps its card",
    )

    assert.equal(drawn[0].getAttribute("aria-checked"), "true", "the open bot is the checked card")
    assert.equal(drawn[1].getAttribute("aria-checked"), "false", "and the other is not")
    assert.ok(!drawn[0].hasAttribute("aria-pressed"), "a radio never also says pressed")
    assert.equal(
      (drawn[0] as HTMLElement).tabIndex,
      0,
      "the checked card is the group's one tab stop",
    )
    assert.equal((drawn[1] as HTMLElement).tabIndex, -1, "the other card is out of the tab order")

    await click(drawn[1])
    await until(
      () => cards()[1]?.getAttribute("aria-checked") === "true",
      "the pressed card checked",
    )
    assert.equal(cards()[0].getAttribute("aria-checked"), "false", "the one before it unchecked")
    assert.equal((cards()[1] as HTMLElement).tabIndex, 0, "the pressed card becomes the tab stop")
    assert.equal((cards()[0] as HTMLElement).tabIndex, -1, "and leaves the one before it out")

    assert.equal(findAll('[role="combobox"]').length, 0, "no combobox")
    assert.ok(missing('[data-slot="select-trigger"]'), "no Select trigger")
    assert.equal(findAll('[role="option"]').length, 0, "no option list")
  })
})

test("the card group's arrows move the choice and the focus, wrapping at the ends", async () => {
  await seed()
  projectHost({ host: HOST, repos: REPOS })

  await mount(newProject(), async () => {
    await until(() => cards().length === 2, "a card per bot")
    assert.equal(cards()[0].getAttribute("aria-checked"), "true", "Alpha starts checked")

    cards()[0].focus()
    const right = await pressKeyOn(cards()[0], "ArrowRight")

    await until(() => cards()[1]?.getAttribute("aria-checked") === "true", "the next card checked")
    assert.equal(right.defaultPrevented, true, "the arrow is the group's, not the page's scroll")
    assert.ok(document.activeElement === cards()[1], "focus followed the choice onto Beta")
    assert.equal((cards()[1] as HTMLElement).tabIndex, 0, "the new choice is the tab stop")
    assert.equal((cards()[0] as HTMLElement).tabIndex, -1, "the card it left is out of the order")

    await pressKeyOn(cards()[1], "ArrowRight")
    await until(
      () => cards()[0]?.getAttribute("aria-checked") === "true",
      "the choice wrapped to Alpha",
    )
    assert.ok(document.activeElement === cards()[0], "focus wrapped with the choice")

    await pressKeyOn(cards()[0], "ArrowLeft")
    await until(
      () => cards()[1]?.getAttribute("aria-checked") === "true",
      "ArrowLeft wrapped back to Beta",
    )
    assert.ok(document.activeElement === cards()[1], "focus wrapped back with it")

    await pressKeyOn(cards()[1], "Home")
    await until(
      () => cards()[0]?.getAttribute("aria-checked") === "true",
      "Home went to the first card",
    )
    assert.ok(document.activeElement === cards()[0], "and focused it")

    await pressKeyOn(cards()[0], "End")
    await until(
      () => cards()[1]?.getAttribute("aria-checked") === "true",
      "End went to the last card",
    )
    assert.ok(document.activeElement === cards()[1], "and focused it")
  })
})

test("a press asks before a switch, and only when there is something to lose", async () => {
  await seed()
  projectHost({ host: HOST, repos: REPOS })

  await mount(newProject(), async () => {
    await until(() => repoRows().length === REPOS.length, "the host's repositories")

    // Nothing picked: the card is the switch, and no question stands in its way.
    await click(cards()[1])
    await until(() => cards()[1]?.getAttribute("aria-checked") === "true", "the other bot checked")
    assert.ok(missing('[role="alertdialog"]'), "a switch with nothing picked asks nothing")

    // One pick, and the card already chosen: pressing it loses nothing either.
    await until(() => repoRows().length === REPOS.length, "the new bot's repositories")
    await click(repoRows()[0])
    assert.ok(labelled("button", "Remove mock-user/maze"), "one repository picked")
    await click(cards()[1])
    assert.ok(missing('[role="alertdialog"]'), "pressing the chosen card asks nothing")

    // A pick and a different card: now the press has something to lose.
    await click(cards()[0])
    await until(async () => Boolean(find('[role="alertdialog"]')), "the question before the switch")
    assert.equal(
      wordsOf(find('[data-slot="alert-dialog-title"]')),
      "Change bot?",
      "the question says what is about to happen",
    )
    assert.equal(
      wordsOf(find('[data-slot="alert-dialog-description"]')),
      ASK_DESCRIPTION,
      "and what it costs and what it keeps",
    )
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

    assert.ok(
      !text().includes(STANDING_LINE),
      "no standing line under the cards: the cost is asked when a press spends it",
    )

    const readsOn = (botHost: string, part: string) =>
      asked.filter((one) => one.host === botHost && one.path.endsWith(part)).length
    const statusReads = readsOn("new-project.test", "/plugins/gots/github")

    await click(cards()[1])
    await until(async () => Boolean(find('[role="alertdialog"]')), "the question before the switch")
    // Cancel is the way out that spends nothing.
    await click(findText('[role="alertdialog"] button', "Cancel"))
    await until(async () => !find('[role="alertdialog"]'), "the question to close")
    assert.equal(cards()[0].getAttribute("aria-checked"), "true", "Cancel keeps the bot")
    assert.ok(labelled("button", "Remove mock-user/maze"), "and the first pick")
    assert.ok(labelled("button", "Remove mock-user/engine"), "and the second")

    await click(cards()[1])
    await until(async () => Boolean(find('[role="alertdialog"]')), "the question again")
    await click(findText('[role="alertdialog"] button', "Change bot"))
    await until(() => cards()[1]?.getAttribute("aria-checked") === "true", "the other bot checked")
    await until(
      () => readsOn("new-project-beta.test", "/plugins/gots/github/repos") === 1,
      "the new bot's repositories",
    )

    assert.equal((find("#project-name") as HTMLInputElement).value, "Maze runner", "the name stays")
    assert.equal(
      (find("#project-description") as HTMLTextAreaElement).value,
      "A project about a maze",
      "the description stays",
    )
    assert.ok(missing('button[aria-label="Remove mock-user/maze"]'), "the first pick is cleared")
    assert.ok(missing('button[aria-label="Remove mock-user/engine"]'), "the second pick is cleared")
    assert.equal(
      wordsOf(findText('[data-slot="field-label"]', "Repositories")),
      "Repositories",
      "the count goes with the picks",
    )
    assert.ok(!text().includes(STANDING_LINE), "and no line stands where the question was asked")
    assert.equal(
      readsOn("new-project-beta.test", "/plugins/gots/github"),
      1,
      "the new bot's status was read, once",
    )
    assert.equal(
      readsOn("new-project-beta.test", "/plugins/gots/github/repos"),
      1,
      "and its repositories, once",
    )
    assert.equal(
      readsOn("new-project.test", "/plugins/gots/github"),
      statusReads,
      "the bot before it was not read again",
    )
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

test("in the drawer the repository list takes the room the fields leave", async () => {
  await seed()
  projectHost({ host: HOST, repos: REPOS })

  await mount(newProject(), async () => {
    await until(() => repoRows().length === REPOS.length, "the host's repositories")

    const form = find("#project-name")?.closest("form") ?? null
    const fieldset = form?.querySelector("fieldset") ?? null
    const field =
      findText('[data-slot="field-label"]', "Repositories")?.closest('[data-slot="field"]') ?? null
    const frame = find('[data-slot="scroll-frame"]')
    const searchBox = frame?.parentElement ?? null

    // Every box between Create's form and the list hands the drawer's leftover height down: from lg
    // each takes a share of it, and min-h-0 lets a short drawer give height back instead of pushing
    // Create off the sheet — the pop-up's one Scroll is then the only scrollbar. All of it is `lg:`,
    // so a phone's sheet is still its content's height.
    const chain: [string, Element | null][] = [
      ["the form", form],
      ["the fieldset under it", fieldset],
      ["the Repositories field", field],
      ["the box holding the search and the list", searchBox],
    ]
    for (const [name, node] of chain) {
      assert.ok(node, `${name} is drawn`)
      assert.ok(carries(node, "lg:flex-1"), `${name} takes the height the fields above it leave`)
      assert.ok(carries(node, "lg:min-h-0"), `${name} gives height back on a short drawer`)
    }
    // The form is the one box that is not a column at a phone's width, so it becomes one only from lg.
    assert.ok(
      carries(form, "lg:flex"),
      "from lg the form is the column the drawer's height runs down",
    )
    assert.ok(
      carries(form, "lg:flex-col"),
      "its fields stacked, so the repositories are the part that grows",
    )
    assert.ok(
      !carries(form, "flex"),
      "at a phone's width the form is its content's height, as before",
    )

    // The list: from lg the drawer's room is the box's ceiling and the 16rem it had is its floor, so
    // the border hugs the rows it holds instead of stretching to the drawer's foot with dead space
    // under them. The list inside is the frame's flex part (`test-scroll-frame.tsx`), which is what
    // fills it when the rows are shorter than the floor.
    assert.ok(
      carries(frame, "lg:max-h-full"),
      "the drawer's room is the box's ceiling, not the height it is stretched to",
    )
    assert.ok(carries(frame, "lg:min-h-64"), "and is never shorter than the 16rem it had")
    assert.ok(
      !carries(frame, "lg:flex-1"),
      "it hugs its rows rather than growing to the drawer's foot",
    )
    assert.ok(carries(frame, "max-h-64"), "while the phone's sheet keeps its 16rem ceiling")
    assert.ok(
      !carries(frame, "flex-1"),
      "and is never the flex part there, where the sheet scrolls",
    )
  })
})
