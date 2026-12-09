/**
 * The Canvas list's own rules, as a pure rule: the pills and what each keeps, the sentence a pill
 * says when it keeps nothing, and the order the list draws its rows in (ADR 0233) — by name, A to Z,
 * so the shelf is read the way a reader looks for a canvas on it.
 */
import assert from "node:assert/strict"
import test from "node:test"

import {
  CANVAS_FILTERS,
  CANVAS_NEW_PATH,
  CANVAS_PATH,
  emptyOf,
  inNameOrder,
  isBuilding,
  keepsCanvas,
} from "../src/lib/canvas-list.ts"

const at = (title, patch = {}) => ({
  title,
  version: 2,
  archived: false,
  ...patch,
})

test("the screen that makes one is the list's child address", () => {
  assert.equal(CANVAS_PATH, "/canvas")
  assert.equal(CANVAS_NEW_PATH, "/canvas/new")
})

test("the pills are All, Building and Archived, and each says what it keeps", () => {
  assert.deepEqual(
    CANVAS_FILTERS.map((pill) => pill.label),
    ["All", "Building", "Archived"],
  )
  const building = at("Half a page", { version: 0 })
  const archived = at("Put away", { archived: true })
  assert.equal(keepsCanvas("all", building), true, "All keeps what is building")
  assert.equal(keepsCanvas("all", archived), false, "and leaves out what is put away")
  assert.equal(keepsCanvas("building", building), true)
  assert.equal(keepsCanvas("building", at("Done")), false)
  assert.equal(keepsCanvas("archived", archived), true, "Archived is its own list")
  assert.equal(isBuilding(at("A build running", { build: { session: "s" } })), true)
  assert.equal(emptyOf("all"), "No canvases yet.")
  assert.equal(emptyOf("building"), "Nothing is building.")
  assert.equal(emptyOf("archived"), "No archived canvases.")
})

test("the list is ordered by name, and the order it was handed is left alone", () => {
  const handed = [at("Zebra plan"), at("apple list"), at("Mint")]
  assert.deepEqual(
    inNameOrder(handed).map((canvas) => canvas.title),
    ["apple list", "Mint", "Zebra plan"],
    "A to Z, whatever case the name was written in",
  )
  assert.deepEqual(
    handed.map((canvas) => canvas.title),
    ["Zebra plan", "apple list", "Mint"],
    "the array it was given is untouched",
  )
})

test("two canvases of one name keep the order the store answered them in", () => {
  const first = at("Same name", { at: 20 })
  const second = at("Same name", { at: 10 })
  assert.deepEqual(
    inNameOrder([first, second]).map((canvas) => canvas.at),
    [20, 10],
    "a name that ties settles nothing, so the pinned-first order stands",
  )
})
