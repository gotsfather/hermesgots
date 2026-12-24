/** Saved destination orders retain every known place. */
import assert from "node:assert/strict"
import test from "node:test"

import {
  DEFAULT_PLACE_ORDER,
  isDefaultPlaceOrder,
  isHubPlace,
  normalizePlaceOrder,
} from "../src/lib/place-order.ts"
import { moveNavigationPlace } from "../src/lib/places-navigation.ts"

test("a missing, bad or partial record reads as every place, with its own order first", () => {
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
    "market",
  ])
})

test("a record is default only when it is the table's order with nothing missing", () => {
  assert.equal(isDefaultPlaceOrder([...DEFAULT_PLACE_ORDER]), true)
  assert.equal(isDefaultPlaceOrder([]), true, "an empty record is today's table")
  assert.equal(isDefaultPlaceOrder(moveNavigationPlace(DEFAULT_PLACE_ORDER, "canvas", 4)), false)
  assert.equal(isHubPlace("canvas"), true)
  assert.equal(isHubPlace("settings"), false)
})
