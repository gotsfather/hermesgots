/** The face a bot wears: a synced value read field by field, and a default that stays put. */
import assert from "node:assert/strict"
import test from "node:test"

import { READY_FACES, defaultFace, faceOf, sameFace } from "../src/lib/face.ts"

test("a bot with no face wears the same default on every device", () => {
  assert.deepEqual(defaultFace("bot-1"), defaultFace("bot-1"))
  assert.deepEqual(faceOf(undefined, "bot-1"), defaultFace("bot-1"))
})

test("a picked face reads back as it was saved", () => {
  const { name: _name, ...pine } = READY_FACES[4]
  assert.ok(sameFace(faceOf(pine, "bot-1"), pine))
})

test("a field another build wrote that this one can't draw falls back alone", () => {
  const face = faceOf(
    { hue: 400, tone: "light", lobes: 3, turn: 0.5, eyes: "star", finish: "clay" },
    "x",
  )
  const fallback = defaultFace("x")
  assert.equal(face.hue, fallback.hue)
  assert.equal(face.lobes, fallback.lobes)
  assert.equal(face.eyes, fallback.eyes)
  assert.equal(face.tone, "light")
  assert.equal(face.turn, 0.5)
  assert.equal(face.finish, "clay")
})

test("there are ten ready faces with distinct names", () => {
  assert.equal(READY_FACES.length, 10)
  assert.equal(new Set(READY_FACES.map((f) => f.name)).size, 10)
})
