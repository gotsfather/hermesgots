/**
 * The lane a press carries (`lib/lane.ts`): Home's tree, the Projects list and a bot's own list, and
 * the rule a screen reads to hand one on. The tags are what every pane claims a session by, so the
 * shape is pinned here rather than only where a screen draws it — in particular the bot's press
 * carrying Code's hint beside the bot, which is what keeps the pane standing while the record is read.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { HOME_STATE, PROJECTS_STATE, botLane, laneState } from "../src/lib/lane.ts"

test("Home's and the Projects list's tags name one lane each", () => {
  assert.deepEqual(HOME_STATE, { home: true })
  assert.deepEqual(PROJECTS_STATE, { projects: true })
})

test("a bot's press names the bot and keeps Code's hint beside it", () => {
  // No bot's list stands under the new UX, so without the hint the item lane commits at full width
  // and Code's list narrows it only once the record answers: one frame of the wrong layout.
  assert.deepEqual(botLane("bot-1"), { bot: "bot-1", code: true })
})

test("a lane handed on is the lane, and nothing else the address carried", () => {
  assert.deepEqual(laneState({ home: true, quiet: true }), { home: true })
  assert.deepEqual(laneState({ projects: true, project: { id: "p1" } }), { projects: true })
  assert.deepEqual(laneState({ bot: "bot-1", code: true }), { bot: "bot-1" })
})

test("a state naming no lane hands on nothing", () => {
  // The `code` hint is a pane held while a row loads, not a lane a screen opens something beside.
  assert.equal(laneState({ code: true }), undefined)
  assert.equal(laneState({ quiet: true, handover: { id: "1" } }), undefined)
  assert.equal(laneState({}), undefined)
  assert.equal(laneState(null), undefined)
  assert.equal(laneState(undefined), undefined)
  assert.equal(laneState("home"), undefined)
})
