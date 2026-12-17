/**
 * Every card, tile and row that opens one of the six detail pages carries the shared morph class
 * and marks the card it morphs from when pressed. The two routine cards mark their whole root.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { FailCard, NextHero } from "@/components/routine-parts"
import { JustSaved, PickCard } from "@/components/shelf-parts"
import { WidgetTile } from "@/components/canvas-parts"
import { TodoRow, WorkCard } from "@/components/meeting-parts"
import type { ShelfItem } from "@/components/shelf-data"
import { click, find, mount } from "./component-kit"

const item: ShelfItem = {
  id: "i1",
  bot: "b1",
  who: "you",
  how: "share",
  kind: "read",
  source: "Example",
  when: "Today",
  title: "Saved article",
  why: "",
  take: "",
  summary: "",
  points: [],
  parts: [],
  tags: [],
  done: false,
  unread: true,
  used: [],
}

function decoy() {
  return (
    <span data-decoy className="m-morph">
      another card
    </span>
  )
}

function assertMarked(trigger: Element | null, root?: Element | null) {
  if (!trigger) return assert.fail("the card control is on screen")
  const mark = root ?? trigger
  const decoyEl = find("[data-decoy]")
  if (!decoyEl) return assert.fail("the decoy is on screen")
  assert.ok(decoyEl.classList.contains("m-morph"), "the decoy starts named")
  assert.ok(mark.classList.contains("m-morph"), "the card carries the shared morph class")
  if (root) assert.ok(!trigger.classList.contains("m-morph"), "the root, not the inner button")
  return { mark, decoyEl }
}

test("a meeting WorkCard button morphs into the meeting", async () => {
  let opened = 0
  await mount(
    <>
      {decoy()}
      <WorkCard
        title="Standup"
        sub="Today"
        state="Transcribing"
        steps={[]}
        onOpen={() => opened++}
      />
    </>,
    async () => {
      const trigger =
        [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Standup")) ??
        null
      const { mark, decoyEl } = assertMarked(trigger)
      await click(trigger)
      assert.equal(opened, 1)
      assert.ok(mark.classList.contains("m-morph"))
      assert.ok(!decoyEl.classList.contains("m-morph"), "only the tapped card is named")
    },
  )
})

test("a meeting TodoRow source button morphs into the meeting", async () => {
  let opened = 0
  await mount(
    <>
      {decoy()}
      <TodoRow
        todo={{ k: "todo", t: "Email the partners", at: 5, owner: "Sam" }}
        from="Pricing review"
        onOpen={() => opened++}
      />
    </>,
    async () => {
      const trigger = [...document.querySelectorAll("button")].find((b) =>
        b.textContent?.includes("Pricing review"),
      )
      const { mark, decoyEl } = assertMarked(trigger ?? null)
      await click(trigger ?? null)
      assert.equal(opened, 1)
      assert.ok(mark.classList.contains("m-morph"))
      assert.ok(!decoyEl.classList.contains("m-morph"), "only the tapped row is named")
    },
  )
})

test("a JustSaved row morphs into the shelf item", async () => {
  let opened = ""
  await mount(
    <>
      {decoy()}
      <JustSaved items={[item]} onOpen={(id: string) => (opened = id)} />
    </>,
    async () => {
      const trigger = [...document.querySelectorAll("button")].find((b) =>
        b.textContent?.includes("Saved article"),
      )
      const { mark, decoyEl } = assertMarked(trigger ?? null)
      await click(trigger ?? null)
      assert.equal(opened, "i1")
      assert.ok(mark.classList.contains("m-morph"))
      assert.ok(!decoyEl.classList.contains("m-morph"), "only the tapped row is named")
    },
  )
})

test("the PickCard Start button morphs into the item it starts", async () => {
  let opened = 0
  await mount(
    <>
      {decoy()}
      <PickCard
        time={30}
        onTime={() => undefined}
        item={item}
        onStart={() => opened++}
        onAnother={() => undefined}
        onNotNow={() => undefined}
      />
    </>,
    async () => {
      const trigger = [...document.querySelectorAll("button")].find((b) =>
        b.textContent?.includes("Start reading"),
      )
      const { mark, decoyEl } = assertMarked(trigger ?? null)
      await click(trigger ?? null)
      assert.equal(opened, 1)
      assert.ok(mark.classList.contains("m-morph"))
      assert.ok(!decoyEl.classList.contains("m-morph"), "only the tapped button is named")
    },
  )
})

test("a WidgetTile open button morphs into its canvas", async () => {
  let opened = 0
  await mount(
    <>
      {decoy()}
      <WidgetTile title="Steps" size="2x2" sizes={["2x2"]} onOpen={() => opened++}>
        <span>42</span>
      </WidgetTile>
    </>,
    async () => {
      const trigger = find('button[aria-label="Open Steps"]')
      const { mark, decoyEl } = assertMarked(trigger)
      await click(trigger)
      assert.equal(opened, 1)
      assert.ok(mark.classList.contains("m-morph"))
      assert.ok(!decoyEl.classList.contains("m-morph"), "only the tapped tile is named")
    },
  )
})

test("the routine NextHero card root morphs into the routine", async () => {
  let opened = 0
  await mount(
    <>
      {decoy()}
      <NextHero
        name="Morning"
        day="Tuesday"
        clock="08:00"
        soon="in 2 hours"
        sched="Every weekday"
        saidWhen="Last time"
        said="All clear."
        line=""
        strip={[]}
        acts={[]}
        onOpen={() => opened++}
      />
    </>,
    async () => {
      const root = find('section[aria-label^="Next up"]')
      const trigger = root?.querySelector("button") ?? null
      const { mark, decoyEl } = assertMarked(trigger, root)
      await click(trigger)
      assert.equal(opened, 1)
      assert.ok(mark.classList.contains("m-morph"))
      assert.ok(!decoyEl.classList.contains("m-morph"), "only the tapped card is named")
    },
  )
})

test("the routine FailCard card root morphs into the routine", async () => {
  let opened = 0
  await mount(
    <>
      {decoy()}
      <FailCard
        name="Nightly"
        sched="Every night"
        why="Failed twice"
        strip={["fail", "fail"]}
        stripLabel="Last 2 runs"
        acts={[]}
        onOpen={() => opened++}
      />
    </>,
    async () => {
      const trigger = find("button")
      const root = trigger?.parentElement ?? null
      const { mark, decoyEl } = assertMarked(trigger, root)
      await click(trigger)
      assert.equal(opened, 1)
      assert.ok(mark.classList.contains("m-morph"))
      assert.ok(!decoyEl.classList.contains("m-morph"), "only the tapped card is named")
    },
  )
})
