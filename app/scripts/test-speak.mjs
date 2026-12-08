import assert from "node:assert/strict"
import test from "node:test"

import { blockWords, REFUSED, refusalOf } from "../src/lib/speak.ts"

test("a block's words go as they stand, less the space around them", () => {
  assert.equal(blockWords("\n  **One.** A list:\n\n- a\n- b\n"), "**One.** A list:\n\n- a\n- b")
})

test("a block with no words asks for nothing", () => {
  assert.equal(blockWords("   \n\t "), "")
  assert.equal(blockWords(""), "")
})

test("a refusal is said in the app's own words, by the word the host sent", () => {
  assert.equal(
    REFUSED[refusalOf({ status: 503, code: "no_voice" })],
    "This bot's host has no voice set up yet.",
    "a host with nothing to speak with is the one a reader must be told to set up",
  )
  assert.equal(
    REFUSED[refusalOf({ status: 413, code: "too_much" })],
    "This block is longer than one press reads aloud.",
  )
})

test("a failure the app can't name is the host's, and one that never landed is away", () => {
  assert.equal(refusalOf({ status: 500, code: "something_else" }), "host")
  assert.equal(refusalOf({ status: 500 }), "host")
  assert.equal(refusalOf(new TypeError("Failed to fetch")), "away")
  assert.equal(refusalOf(undefined), "away")
  assert.equal(refusalOf({ status: "200" }), "away", "only a number is a status the client wrote")
  assert.equal(REFUSED.away, "Couldn't reach this bot's host.")
})

test("a browser that refuses the sound, or a host that runs out of time, says its own reason", () => {
  assert.equal(refusalOf(new DOMException("blocked", "NotAllowedError")), "blocked")
  assert.equal(refusalOf(new DOMException("no source", "NotSupportedError")), "blocked")
  assert.equal(refusalOf(new DOMException("timed out", "TimeoutError")), "slow")
  assert.equal(refusalOf(new DOMException("aborted", "AbortError")), "slow")
  assert.equal(REFUSED.blocked, "This device wouldn't play the sound.")
})
