/**
 * A card in a project board lane, laid out as the reference issue card: the card's identifier beside
 * its bot coin at the top, the title led by its status mark, its source and status as pill chips,
 * its actions as pill buttons, and when it last moved at the foot.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { BOTS } from "@/components/bots"
import type { LaneCardData } from "@/components/projects-data"
import { LaneCard } from "@/components/project-parts"
import { click, mount } from "./component-kit"

const hermes = BOTS[0]

test("a lane card leads with its identifier and bot coin, then its status-marked title and fact pills", async () => {
  const card: LaneCardData = {
    id: "i231",
    title: "Dark mode for Canvas",
    sub: "Ready for Hermes",
    tone: "info",
    source: { kind: "issue", t: "#231 on GitHub", from: "#231" },
    acts: [{ id: "start", t: "Start" }],
    stamp: "Updated today",
  }
  await mount(<LaneCard card={card} bot={hermes} />, async () => {
    const root = document.querySelector("[data-lane-card]")!
    assert.ok(root, "the lane card is marked for layout checks")
    const [head, titleRow, pills, acts, foot] = [...root.children]
    assert.match(head.textContent ?? "", /^#231/)
    assert.ok(
      head.querySelector('[role="img"][aria-label^="Hermes"]'),
      "the bot coin sits in the top row",
    )
    assert.equal(
      head.querySelector('button[aria-label="Start: Dark mode for Canvas"]'),
      null,
      "the top row is not the actions",
    )
    assert.match(titleRow.textContent ?? "", /Dark mode for Canvas/)
    assert.ok(titleRow.querySelector("svg.text-info"), "needs-you title wears its blue status mark")
    assert.equal(titleRow.querySelector('[role="img"]'), null, "the coin is not beside the title")
    assert.equal(pills.children.length, 2, "source and status are two fact pills")
    for (const pill of pills.children) {
      assert.match(pill.getAttribute("class") ?? "", /\brounded-full\b/)
      assert.match(pill.getAttribute("class") ?? "", /\bring-1\b/)
    }
    assert.match(pills.children[0].textContent ?? "", /#231 on GitHub/)
    assert.match(pills.children[1].textContent ?? "", /Ready for Hermes/)
    assert.ok(
      acts.querySelector('button[aria-label="Start: Dark mode for Canvas"]'),
      "actions stay a row of their own",
    )
    assert.equal(foot.textContent, "Updated today")
    const text = root.textContent ?? ""
    const at = [
      "#231",
      "Dark mode for Canvas",
      "#231 on GitHub",
      "Ready for Hermes",
      "Start",
      "Updated today",
    ].map((w) => text.indexOf(w))
    assert.ok(
      at.every((i, k) => i >= 0 && (k === 0 || i > at[k - 1])),
      "the card reads top to bottom in the reference order",
    )
  })
})

test("a running card puts the spinner in the title row, and a done card wears the done mark", async () => {
  const run: LaneCardData = {
    id: "run",
    title: "Storybook redesign section",
    sub: "Working · 2 sub-agents",
    tone: "green",
    spin: true,
    stamp: "Updated today",
  }
  const done: LaneCardData = {
    id: "d1",
    title: "Smoother drawer, part 1",
    sub: "Merged #209 on Monday",
    faded: true,
    done: true,
    stamp: "Updated on Monday",
  }
  await mount(
    <div>
      <LaneCard card={run} bot={hermes} />
      <LaneCard card={done} bot={hermes} />
    </div>,
    async () => {
      const [runCard, doneCard] = [...document.querySelectorAll("[data-lane-card]")]
      assert.ok(
        runCard.querySelector('[data-slot="spinner"]')?.closest("[data-card-title]"),
        "the spinner leads the running title",
      )
      assert.ok(
        doneCard.querySelector("[data-card-title] svg.text-merged"),
        "finished work wears the merged mark",
      )
      assert.equal(
        runCard.querySelector("[data-card-pills] [data-slot='spinner']"),
        null,
        "the spinner is not repeated in the pill",
      )
    },
  )
})

test("a ticked to-do keeps its tick control in the title row and hides its actions, and a blocked issue has no actions", async () => {
  const ticked: LaneCardData = {
    id: "a1",
    title: "Add a Today view to Threads",
    sub: "Haseeb",
    source: { kind: "meeting", t: "Weekly team sync · 12:04", from: "Weekly team sync" },
    tick: true,
    acts: [{ id: "start", t: "Start" }],
    stamp: "Added today",
  }
  const blocked: LaneCardData = {
    id: "i233",
    title: "Offline queue",
    sub: "Waits on #229",
    source: { kind: "issue", t: "#233 on GitHub", from: "#233" },
    blocked: true,
  }
  let tickedOn = 0
  await mount(
    <div>
      <LaneCard card={ticked} bot={hermes} ticked onTick={() => (tickedOn += 1)} />
      <LaneCard card={blocked} bot={hermes} />
    </div>,
    async () => {
      const [todoCard, blockedCard] = [...document.querySelectorAll("[data-lane-card]")]
      const tick = todoCard.querySelector(
        '[role="checkbox"][aria-label="Done: Add a Today view to Threads"]',
      )
      assert.ok(tick?.closest("[data-card-title]"), "the tick stands where the status mark does")
      await click(tick)
      assert.equal(tickedOn, 1)
      assert.equal(
        todoCard.querySelector('button[aria-label="Start: Add a Today view to Threads"]'),
        null,
        "a ticked card offers no actions",
      )
      assert.equal(
        blockedCard.querySelector('button[aria-label^="Start"]'),
        null,
        "a blocked issue offers no actions",
      )
      assert.equal(
        blockedCard.querySelectorAll("[data-card-actions]").length,
        0,
        "no empty action row is drawn",
      )
    },
  )
})

test("a long status sentence wraps inside its pill rather than truncating", async () => {
  const card: LaneCardData = {
    id: "drawer",
    title: "Smoother drawer",
    sub: "Hermes wrote a plan and waits for your go",
    tone: "info",
    stamp: "Updated today",
  }
  await mount(<LaneCard card={card} bot={hermes} />, async () => {
    const pill = document.querySelector("[data-card-pills] > span")!
    assert.ok(pill, "the status pill is drawn")
    assert.equal(pill.querySelector(".truncate"), null, "the pill keeps its whole sentence")
    assert.ok(
      pill.querySelector(".whitespace-normal"),
      "the sentence wraps when the pill is narrow",
    )
  })
})

test("a card with no timestamp draws no foot line rather than inventing one", async () => {
  const card: LaneCardData = {
    id: "i231",
    title: "Dark mode for Canvas",
    sub: "Ready for Hermes",
    source: { kind: "issue", t: "#231 on GitHub", from: "#231" },
  }
  await mount(<LaneCard card={card} />, async () => {
    const root = document.querySelector("[data-lane-card]")!
    assert.ok(root)
    assert.equal(
      root.querySelector("[data-card-stamp]"),
      null,
      "no stamp line where the card has no time",
    )
    assert.equal(root.textContent, "#231Dark mode for Canvas#231 on GitHubReady for Hermes")
  })
})
