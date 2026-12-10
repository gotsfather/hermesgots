/** Pure unit tests for Hermes profile slug, URL, and host representative helpers. */
import assert from "node:assert/strict"
import test from "node:test"

import {
  hostOriginRoot,
  hostRepresentatives,
  isDefaultProfile,
  profileBaseUrl,
  profileSlugOf,
  renamedBaseUrl,
} from "../src/lib/bot-profiles.ts"

test("profileSlugOf reads registry hermesProfile first, then /p/<name>, else default", () => {
  assert.equal(profileSlugOf({ baseUrl: "https://h.example/v1" }), "default")
  assert.equal(profileSlugOf({ baseUrl: "https://h.example/p/coder/v1" }), "coder")
  assert.equal(
    profileSlugOf({ baseUrl: "https://h.example/v1", hermesProfile: "custom" }),
    "custom",
  )
})

test("isDefaultProfile distinguishes default from named profiles", () => {
  assert.equal(isDefaultProfile({ baseUrl: "https://h.example/v1" }), true)
  assert.equal(isDefaultProfile({ baseUrl: "https://h.example/v1", hermesProfile: "default" }), true)
  assert.equal(isDefaultProfile({ baseUrl: "https://h.example/p/coder/v1" }), false)
})

test("hostOriginRoot, profileBaseUrl and renamedBaseUrl compute multiplexed URLs", () => {
  assert.equal(hostOriginRoot("https://h.example/p/coder/v1"), "https://h.example")
  assert.equal(hostOriginRoot("https://h.example/v1"), "https://h.example")
  assert.equal(profileBaseUrl("https://h.example/v1", "Researcher"), "https://h.example/p/researcher/v1")
  assert.equal(profileBaseUrl("https://h.example/p/coder/v1", "writer"), "https://h.example/p/writer/v1")
  assert.equal(profileBaseUrl("https://h.example/p/coder/v1", "default"), "https://h.example/v1")
  assert.equal(renamedBaseUrl("https://h.example/p/coder/v1", "writer"), "https://h.example/p/writer/v1")
})

test("hostRepresentatives picks one enabled bot per host, preferring default", () => {
  const bots = [
    { id: "b1", name: "coder", baseUrl: "https://h1.example/p/coder/v1", apiKey: "k1" },
    { id: "b2", name: "Hermes", baseUrl: "https://h1.example/v1", apiKey: "k2" },
    { id: "b3", name: "off", baseUrl: "https://h2.example/v1", apiKey: "k3", disabled: true },
    { id: "b4", name: "writer", baseUrl: "https://h3.example/p/writer/v1", apiKey: "k4" },
  ]
  const reps = hostRepresentatives(bots)
  assert.deepEqual(
    reps.map((b) => b.id),
    ["b2", "b4"],
  )
})
