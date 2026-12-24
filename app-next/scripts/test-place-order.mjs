/** Saved destination orders retain every known place. */
import assert from "node:assert/strict"
import test from "node:test"

import {
  DEFAULT_PLACE_ORDER,
  isDefaultPlaceOrder,
  MAX_PLACE_CANVASES,
  canvasOfPlace,
  canvasPlaceId,
  isCanvasPlace,
  isHubPlace,
  normalizePlaceOrder,
  withCanvasPlace,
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

test("a canvas place names its bot and canvas, whatever either id holds", () => {
  const id = canvasPlaceId("bot/one", "c 1")
  assert.equal(isCanvasPlace(id), true)
  assert.deepEqual(canvasOfPlace(id), { bot: "bot/one", id: "c 1" })
  for (const bad of [
    "canvas",
    "canvas:",
    "canvas:bot",
    "canvas:/c",
    "canvas:a/b/c",
    "canvas:%E0/c",
  ])
    assert.equal(isCanvasPlace(bad), false, bad)
})

test("a record keeps its canvases where they stand, once each, up to the most it holds", () => {
  const a = canvasPlaceId("hermes", "a")
  const many = Array.from({ length: MAX_PLACE_CANVASES + 2 }, (_, i) =>
    canvasPlaceId("hermes", `c${i}`),
  )
  const order = normalizePlaceOrder(["chat", a, "canvas:bad", a, ...many])
  assert.deepEqual(order.slice(0, 2), ["chat", a])
  assert.equal(order.filter(isCanvasPlace).length, MAX_PLACE_CANVASES)
  assert.equal(order.filter((id) => isHubPlace(id)).length, DEFAULT_PLACE_ORDER.length)
  assert.equal(isDefaultPlaceOrder([...DEFAULT_PLACE_ORDER, a]), false)
})

test("a canvas added to Places joins the shortcuts, and taken out, gives its slot back", () => {
  const a = canvasPlaceId("hermes", "a")
  const base = [...DEFAULT_PLACE_ORDER]
  // Four shortcuts already: it takes the fourth slot and that one moves to the head of More.
  const full = withCanvasPlace(base, 4, a, true)
  assert.equal(full.pinCount, 4)
  assert.deepEqual(full.order.slice(0, 5), ["chat", "canvas", "research", a, "meetings"])
  // Room for one more: it is pinned last and the count grows.
  const roomy = withCanvasPlace(base, 3, a, true)
  assert.equal(roomy.pinCount, 4)
  assert.deepEqual(roomy.order.slice(0, 4), ["chat", "canvas", "research", a])
  // Added twice is added once.
  assert.deepEqual(withCanvasPlace(full.order, 4, a, true), full)
  // Out of the shortcuts: gone, and the place it pushed into More is pinned again.
  assert.deepEqual(withCanvasPlace(full.order, 4, a, false), { order: base, pinCount: 4 })
  // Out of More: the pins are left as they were.
  const inMore = [...base, a]
  assert.deepEqual(withCanvasPlace(inMore, 4, a, false), { order: base, pinCount: 4 })
})

test("a canvas past the most a Places arrangement keeps is refused, not swapped for another", () => {
  const kept = Array.from({ length: MAX_PLACE_CANVASES }, (_, i) =>
    canvasPlaceId("hermes", `c${i}`),
  )
  const order = [...DEFAULT_PLACE_ORDER, ...kept]
  const next = withCanvasPlace(order, 4, canvasPlaceId("hermes", "one more"), true)
  assert.equal(next.full, true)
  assert.deepEqual(next.order, order, "every canvas already in stays")
  assert.equal(withCanvasPlace(order, 4, kept[0], true).full, undefined, "one already in is no add")
})
