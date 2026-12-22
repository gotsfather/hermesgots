/**
 * A card in a project board lane, laid out row by row: the issue number beside its bot coin; the
 * status-marked title; label pills (up to three then a +X labels pill) and the task ring X/Y; and
 * the month-year last update beside a PR icon that opens the PRs as a sheet or a dropdown.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { BOTS } from "@/components/bots"
import type { LaneCardData } from "@/components/projects-data"
import { LaneCard } from "@/components/project-parts"
import { DeviceProvider } from "@/components/responsive"
import { click, find, mount } from "./component-kit"

const hermes = BOTS[0]
const PR = {
  repo: "gotsfather/hermesgots",
  number: 212,
  title: "Roster on tablet",
  state: "open" as const,
  checks: "success" as const,
  url: "https://github.com/gotsfather/hermesgots/pull/212",
}

const card: LaneCardData = {
  id: "i231",
  title: "Dark mode for Canvas",
  sub: "Ready for Hermes",
  tone: "info",
  issueNumber: 231,
  labels: ["bug", "app-next", "design", "extra"],
  tasks: { done: 1, total: 3 },
  stamp: "Updated Nov 2024",
  prs: [PR],
}

test("a lane card draws its issue number and coin, status-marked title, capped label pills, task ring and month-year foot", async () => {
  await mount(<LaneCard card={card} bot={hermes} />, async () => {
    const root = document.querySelector("[data-lane-card]")!
    assert.ok(root, "the lane card is marked for layout checks")
    const [head, titleRow, facts, foot] = [...root.children]
    assert.equal(head.textContent, "#231", "row 1 names the issue number")
    assert.ok(
      head.querySelector('[role="img"][aria-label^="Hermes"]'),
      "row 1 ends with the bot coin",
    )
    assert.match(titleRow.textContent ?? "", /Dark mode for Canvas/)
    assert.ok(titleRow.querySelector("svg.text-info"), "the title keeps its needs-you status mark")
    assert.equal(titleRow.querySelector('[role="img"]'), null, "the coin is not beside the title")
    const labelsWrap = facts.querySelector("[data-card-labels]")!
    const pills = [...labelsWrap.children]
    assert.equal(pills.length, 4, "three labels and one overflow pill")
    assert.deepEqual(
      pills.slice(0, 3).map((pill) => pill.textContent),
      ["bug", "app-next", "design"],
      "at most three labels are shown",
    )
    assert.equal(pills[3].textContent, "+1 label", "the overflow pill counts the hidden labels")
    const progress = facts.querySelector(":scope > span:last-child")!
    assert.match(progress.textContent ?? "", /1\/3/)
    assert.ok(
      progress.querySelector('[role="img"][aria-label="1 of 3 steps done"]'),
      "the progress pill carries its ring",
    )
    for (const pill of [...pills, progress]) {
      assert.match(pill.getAttribute("class") ?? "", /\brounded-full\b/)
    }
    assert.equal(foot.textContent, "Updated Nov 2024", "the foot uses the month-year date format")
    assert.ok(
      foot.querySelector('button[aria-label="Pull requests: Dark mode for Canvas"]'),
      "the foot ends with the PR icon when the card has PRs",
    )
    assert.equal(
      root.querySelector('button[aria-label^="Start"]'),
      null,
      "no action pill row replaces the reference rows",
    )
  })
})

test("labels over three collapse into one +X labels pill, and a card with no tasks or PRs omits them", async () => {
  const many: LaneCardData = {
    ...card,
    id: "many",
    labels: ["a", "b", "c", "d", "e"],
    tasks: undefined,
    prs: undefined,
  }
  const none: LaneCardData = {
    id: "none",
    title: "Bare card",
    sub: "",
    issueNumber: 7,
    stamp: "Updated Oct 2026",
  }
  await mount(
    <div>
      <LaneCard card={many} />
      <LaneCard card={none} />
    </div>,
    async () => {
      const [manyCard, noneCard] = [...document.querySelectorAll("[data-lane-card]")]
      const facts = manyCard.children[2]
      const labelsWrap = facts.querySelector("[data-card-labels]")!
      assert.equal(labelsWrap.children.length, 4, "three labels plus +2 labels")
      assert.equal(labelsWrap.children[3].textContent, "+2 labels")
      assert.equal(facts.querySelector('[role="img"]'), null, "no task ring without tasks")
      assert.equal(
        manyCard.querySelector('button[aria-label^="Pull requests"]'),
        null,
        "no PR icon without PRs",
      )
      assert.equal(noneCard.textContent, "#7Bare cardUpdated Oct 2026")
    },
  )
})

test("task progress shows the done and total tasks and its ring", async () => {
  const taskCard: LaneCardData = {
    id: "run",
    title: "Smoother drawer",
    sub: "",
    issueNumber: 265,
    tasks: { done: 2, total: 3 },
    stamp: "Updated Nov 2024",
  }
  await mount(<LaneCard card={taskCard} />, async () => {
    const progress = document.querySelector("[data-card-facts] > span:last-child")!
    assert.ok(progress, "the progress pill is drawn")
    assert.ok(progress.textContent?.includes("2/3"), "the progress pill carries X/Y")
    assert.ok(
      progress.querySelector('[role="img"][aria-label="2 of 3 steps done"]'),
      "ring reads out its progress",
    )
  })
})

test("the PR icon opens a sheet on phone and tablet, a dropdown on desktop, and its rows open the PRs", async () => {
  for (const device of ["phone", "tablet"] as const) {
    await mount(
      <DeviceProvider device={device}>
        <LaneCard card={card} bot={hermes} />
      </DeviceProvider>,
      async () => {
        await click(find('button[aria-label="Pull requests: Dark mode for Canvas"]'))
        const sheet = find(`[role="dialog"][aria-label="Pull requests: Dark mode for Canvas"]`)
        assert.ok(sheet?.classList.contains("m-sheet"), `${device} gets a bottom sheet`)
        assert.ok(
          find('[role="menu"][aria-label="Pull requests: Dark mode for Canvas"]'),
          "the sheet holds the PR menu",
        )
        assert.match(sheet?.textContent ?? "", /Roster on tablet/)
      },
    )
  }
  const opened: string[] = []
  const original = window.open
  window.open = ((url: string) => {
    opened.push(url)
    return null
  }) as typeof window.open
  try {
    await mount(
      <DeviceProvider device="desktop">
        <LaneCard card={card} bot={hermes} />
      </DeviceProvider>,
      async () => {
        await click(find('button[aria-label="Pull requests: Dark mode for Canvas"]'))
        assert.equal(find('[role="dialog"]'), null, "no sheet on desktop")
        const menu = find('[role="menu"][aria-label="Pull requests: Dark mode for Canvas"]')
        assert.ok(menu, "the dropdown is open")
        assert.match(menu?.parentElement?.getAttribute("style") ?? "", /position: fixed/)
        const row = [...document.querySelectorAll('[role="menuitem"]')].find((item) =>
          (item.textContent ?? "").includes("Roster on tablet"),
        )
        assert.ok(row, "the PR row names the PR")
        await click(row!)
        assert.deepEqual(opened, [PR.url], "the row opens the PR on GitHub")
      },
    )
  } finally {
    window.open = original
  }
})

test("a running title shows a spinner, a done title the done mark, and a meeting item its tick in the mark slot", async () => {
  const run: LaneCardData = { ...card, id: "run", spin: true, tone: "green", prs: undefined }
  const done: LaneCardData = {
    ...card,
    id: "done",
    done: true,
    faded: true,
    spin: false,
    prs: undefined,
  }
  const meeting: LaneCardData = {
    id: "a1",
    title: "Add a Today view to Threads",
    sub: "Haseeb",
    issueNumber: 269,
    tick: true,
    stamp: "Updated Nov 2026",
  }
  let ticked = 0
  await mount(
    <div>
      <LaneCard card={run} bot={hermes} />
      <LaneCard card={done} bot={hermes} />
      <LaneCard card={meeting} bot={hermes} onTick={() => (ticked += 1)} />
    </div>,
    async () => {
      const [runCard, doneCard, meetingCard] = [...document.querySelectorAll("[data-lane-card]")]
      assert.ok(runCard.querySelector('[data-card-title] [data-slot="spinner"]'))
      assert.ok(doneCard.querySelector("[data-card-title] svg.text-merged"))
      const tick = meetingCard.querySelector(
        '[role="checkbox"][aria-label="Done: Add a Today view to Threads"]',
      )
      assert.ok(tick?.closest("[data-card-title]"), "the tick stands in the status mark slot")
      await click(tick)
      assert.equal(ticked, 1)
    },
  )
})
