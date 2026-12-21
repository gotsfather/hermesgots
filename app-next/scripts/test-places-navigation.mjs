import test from "node:test"
import assert from "node:assert/strict"
import {
  splitPlaces,
  moveNavigationPlace,
  pinNavigationPlace,
  unpinNavigationPlace,
} from "../src/lib/places-navigation.ts"
import { DEFAULT_PLACE_ORDER } from "../src/lib/place-order.ts"

test("quick places preserve the full order, with no overflow control for five or fewer", () => {
  const { quick, more } = splitPlaces(DEFAULT_PLACE_ORDER)
  assert.deepEqual(quick, ["chat", "canvas", "research", "meetings"])
  assert.deepEqual(more, ["shelf", "threads", "projects", "code", "routines", "rooms"])
  assert.deepEqual([...quick, ...more], DEFAULT_PLACE_ORDER)
  assert.deepEqual(splitPlaces(["chat", "research", "code", "meetings", "threads"]), {
    quick: ["chat", "research", "code", "meetings", "threads"],
    more: [],
  })
  const future = [...DEFAULT_PLACE_ORDER, "calendar", "files", "tasks"]
  assert.deepEqual([...splitPlaces(future).quick, ...splitPlaces(future).more], future)
})
test("pinning or reordering moves a place once without deleting another or mutating saved order", () => {
  const reordered = moveNavigationPlace(DEFAULT_PLACE_ORDER, "code", 3)
  assert.deepEqual(reordered.slice(0, 4), ["chat", "canvas", "research", "code"])
  assert.equal(reordered[4], "meetings")
  assert.equal(new Set(reordered).size, DEFAULT_PLACE_ORDER.length)
  assert.equal(DEFAULT_PLACE_ORDER[3], "meetings")
  assert.deepEqual(moveNavigationPlace(reordered, "code", 0).slice(0, 4), [
    "code",
    "chat",
    "canvas",
    "research",
  ])
  const pinned = pinNavigationPlace(DEFAULT_PLACE_ORDER, "code")
  assert.deepEqual(pinned.slice(0, 4), ["chat", "canvas", "research", "code"])
  assert.equal(pinned[4], "meetings")
  const unpinned = unpinNavigationPlace(pinned, "canvas")
  assert.deepEqual(unpinned.slice(0, 4), ["chat", "research", "code", "meetings"])
  assert.equal(unpinned[4], "canvas")
})
