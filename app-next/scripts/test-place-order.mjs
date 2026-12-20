/**
 * The ten places' order: the table's five and five, a stored record read without losing a place,
 * and a move that lands in the slot it names, in either row.
 */
import assert from "node:assert/strict"
import test from "node:test"

import {
  DEFAULT_PLACE_ORDER,
  HOME_PLACE_IDS,
  SIDEBAR_PLACE_IDS,
  isDefaultPlaceOrder,
  isHubPlace,
  movePlace,
  normalizePlaceOrder,
  placeRow,
  placeRowOf,
} from "../src/lib/place-order.ts"

test("the table holds the five page places first and the five sidebar places last", () => {
  assert.deepEqual(
    DEFAULT_PLACE_ORDER,
    [...HOME_PLACE_IDS, ...SIDEBAR_PLACE_IDS],
    "the page row leads and the sidebar row follows",
  )
  assert.equal(DEFAULT_PLACE_ORDER.length, 10)
  assert.deepEqual(placeRow(DEFAULT_PLACE_ORDER, 0), [
    "chat",
    "canvas",
    "research",
    "meetings",
    "shelf",
  ])
  assert.deepEqual(placeRow(DEFAULT_PLACE_ORDER, 1), [
    "threads",
    "projects",
    "code",
    "routines",
    "rooms",
  ])
})

test("a missing, bad or partial record reads as all ten, with its own order first", () => {
  assert.deepEqual(normalizePlaceOrder(undefined), [...DEFAULT_PLACE_ORDER])
  assert.deepEqual(normalizePlaceOrder("shelf"), [...DEFAULT_PLACE_ORDER])
  assert.deepEqual(normalizePlaceOrder([null, 3, "unknown"]), [...DEFAULT_PLACE_ORDER])
  assert.deepEqual(normalizePlaceOrder(["rooms", "rooms", "chat"]), [
    "rooms",
    "chat",
    "canvas",
    "research",
    "meetings",
    "shelf",
    "threads",
    "projects",
    "code",
    "routines",
  ])
})

test("which row a place is in follows the first five and the last five", () => {
  assert.equal(placeRowOf(DEFAULT_PLACE_ORDER, "chat"), "home")
  assert.equal(placeRowOf(DEFAULT_PLACE_ORDER, "shelf"), "home")
  assert.equal(placeRowOf(DEFAULT_PLACE_ORDER, "threads"), "sidebar")
  const swapped = movePlace(DEFAULT_PLACE_ORDER, "rooms", 0)
  assert.equal(placeRowOf(swapped, "rooms"), "home", "a moved place takes its new row")
  assert.equal(placeRowOf(swapped, "shelf"), "sidebar", "the place it displaced changes row")
})

test("a move lands in either row and keeps every place once", () => {
  const moved = movePlace(DEFAULT_PLACE_ORDER, "shelf", 5)
  assert.deepEqual(placeRow(moved, 0), ["chat", "canvas", "research", "meetings", "threads"])
  assert.deepEqual(placeRow(moved, 1), ["shelf", "projects", "code", "routines", "rooms"])
  assert.equal(new Set(moved).size, 10)
  assert.deepEqual(movePlace(DEFAULT_PLACE_ORDER, "shelf", 99), [
    ...DEFAULT_PLACE_ORDER.filter((id) => id !== "shelf"),
    "shelf",
  ])
  assert.deepEqual(movePlace(DEFAULT_PLACE_ORDER, "chat", -4), [...DEFAULT_PLACE_ORDER])
  assert.deepEqual(
    movePlace(["chat", "chat"], "shelf", 0),
    movePlace(normalizePlaceOrder(["chat", "chat"]), "shelf", 0),
    "a move starts from the normalised order",
  )
  assert.deepEqual(movePlace(DEFAULT_PLACE_ORDER, "chat", 0), [...DEFAULT_PLACE_ORDER])
})

test("a record is default only when it is the table's order with nothing missing", () => {
  assert.equal(isDefaultPlaceOrder([...DEFAULT_PLACE_ORDER]), true)
  assert.equal(isDefaultPlaceOrder([]), true, "an empty record is today's table")
  assert.equal(isDefaultPlaceOrder(movePlace(DEFAULT_PLACE_ORDER, "canvas", 4)), false)
  assert.equal(isHubPlace("canvas"), true)
  assert.equal(isHubPlace("settings"), false)
})
