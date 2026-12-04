/**
 * The Edit project sheet, mounted on its own: the project's repositories, the picker that stages
 * another, and the write Save makes of the staged pick.
 *
 * Behaviour only: a DOM without layout measures nothing, so the picker's 15rem height and its scroll
 * are the sweep's.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { act } from "react"

import { ProjectSettings } from "@/components/project-settings"
import { db } from "@/lib/db"
import type { HermesProject } from "@/lib/hermes"

import {
  botProfile,
  click,
  find,
  findText,
  labelled,
  mount,
  projectHost,
  seedSettings,
  settle,
  until,
  wordsOf,
} from "./component-kit.tsx"

const HOST = "project-settings"
const BOT = botProfile(HOST, { id: "bot-settings", name: "Settings bot" })

const PROJECT: HermesProject = {
  id: "p_maze",
  name: "Maze",
  description: "A maze to solve",
  createdAt: 1,
  status: "ready",
  archived: false,
  folders: [
    {
      path: "/hermes/projects/p_maze/maze",
      label: "maze",
      git: true,
      repo: "mock-user/maze",
      branch: "main",
      status: "done",
    },
    {
      path: "/hermes/projects/p_maze/engine",
      label: "engine",
      git: true,
      repo: "mock-user/engine",
      branch: null,
      status: "done",
    },
  ],
}

const HOST_REPOS = [
  { fullName: "mock-user/api", description: "The service behind it" },
  { fullName: "mock-user/notes", description: null },
]

async function seed() {
  await seedSettings({ developer: true, activeProfileId: BOT.id })
  await db.profiles.clear()
  await db.profiles.put(BOT)
}

const sheet = () => find('[role="dialog"]')
const saveButton = () => findText('button[type="submit"]', "Save")
const settings = (onChanged: () => void = () => {}, onOpenChange: (open: boolean) => void = () => {}) => (
  <ProjectSettings
    open
    onOpenChange={onOpenChange}
    profile={BOT}
    project={PROJECT}
    onChanged={onChanged}
  />
)

test("the sheet lists the project's repos, and the picker stages a repo without writing it", async () => {
  await seed()
  projectHost({ host: HOST, repos: HOST_REPOS })

  await mount(settings(), async () => {
    await until(() => Boolean(sheet()), "the Edit project sheet")
    assert.equal(wordsOf(find('[role="dialog"] h2')), "Edit project", "the sheet names what it edits")

    assert.ok(labelled("button", "Remove mock-user/maze"), "a repo the project holds")
    assert.ok(labelled("button", "Remove mock-user/engine"), "and the other")
    assert.ok(!labelled("button", "Remove mock-user/api"), "never one it does not")

    const save = saveButton()
    assert.ok(save?.hasAttribute("disabled"), "nothing has changed, so Save writes nothing")

    await click(findText("button", "Add context"))
    await until(() => Boolean(find('[role="dialog"] input[type="search"]')), "the picker's search")
    const pick = findText("button", "mock-user/api")
    assert.ok(pick, "the host's repo the project has not got")
    await click(pick)

    assert.ok(labelled("button", "Remove mock-user/api"), "the pick is drawn as the project's now")
    assert.ok(!find('[role="dialog"] input[type="search"]'), "and the picker closes on the pick")
    assert.ok(!saveButton()?.hasAttribute("disabled"), "Save offers itself once a repo is staged")
  })
})

test("the sheet suggests no repository it has not got; the picker is how one is added", async () => {
  await seed()
  projectHost({ host: HOST, repos: HOST_REPOS })

  await mount(settings(), async () => {
    await until(() => Boolean(findText("button", "Add context")), "the sheet's rows")

    assert.ok(labelled("button", "Remove mock-user/maze"), "a repo the project holds")
    assert.ok(labelled("button", "Remove mock-user/engine"), "and the other")

    // Open the picker: the host's list landing is what its rows prove, and it is the way a repo
    // the project has not got is offered at all.
    await click(findText("button", "Add context"))
    await until(() => Boolean(findText("button", "mock-user/api")), "the picker's rows")

    // Close it without picking: nothing takes the picker's place.
    await click(findText("button", "Add context"))
    await settle()
    assert.equal(
      labelled("button", "Add mock-user/api"),
      null,
      "no suggestion to add a repo the project has not got",
    )
    assert.equal(labelled("button", "Add mock-user/notes"), null, "nor the other")
    assert.equal(
      find('[role="dialog"] [class*="border-dashed"]'),
      null,
      "and no dashed suggestion row",
    )

    // Add context still opens the picker, and a row in it still stages the project's repo.
    await click(findText("button", "Add context"))
    await until(() => Boolean(findText("button", "mock-user/api")), "the picker's rows again")
    await click(findText("button", "mock-user/api"))
    assert.ok(labelled("button", "Remove mock-user/api"), "the pick is drawn as the project's now")
  })
})

test("Save writes the staged repository to the project", async () => {
  await seed()
  const asked = projectHost({ host: HOST, repos: HOST_REPOS })
  let changed = 0
  let closed = 0

  await mount(
    settings(
      () => {
        changed += 1
      },
      (open) => {
        if (!open) closed += 1
      },
    ),
    async () => {
      await until(() => Boolean(findText("button", "Add context")), "the sheet's repos")
      await click(findText("button", "Add context"))
      await until(() => Boolean(findText("button", "mock-user/api")), "the picker's rows")
      await click(findText("button", "mock-user/api"))

      const save = saveButton()
      assert.ok(save, "Save is offered")
      // The form's own submit, since a DOM without a browser does not submit on the button's click.
      await act(async () => {
        save.closest("form")?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
      })

      await until(
        () => asked.some((one) => one.method === "POST" && one.path.endsWith("/projects/p_maze/repos")),
        "the repo Save adds",
      )
      const add = asked.find(
        (one) => one.method === "POST" && one.path.endsWith("/projects/p_maze/repos"),
      )
      assert.deepEqual(add?.body, { repo: "mock-user/api" }, "the one repo that was staged")
      assert.ok(
        !asked.some((one) => one.method === "POST" && one.path.endsWith("/projects/p_maze")),
        "the name and goal did not move, so nothing renames the project",
      )

      await until(() => changed === 1 && closed === 1, "the sheet hands the change back and shuts")
    },
  )
})
