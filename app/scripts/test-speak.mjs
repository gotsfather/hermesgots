import assert from "node:assert/strict"
import test from "node:test"

import { refusedSentence, blockWords } from "../src/lib/speak.ts"

test("a block's words go as they stand, less the space around them", () => {
  assert.equal(blockWords("\n  **One.** A list:\n\n- a\n- b\n"), "**One.** A list:\n\n- a\n- b")
})

test("a block with no words asks for nothing", () => {
  assert.equal(blockWords("   \n\t "), "")
  assert.equal(blockWords(""), "")
})

test("a refusal is said in the host's own words", () => {
  assert.equal(
    refusedSentence({ status: 503, message: "This host has no voice to answer with." }),
    "This host has no voice to answer with.",
  )
  assert.equal(
    refusedSentence({ status: 413, message: "That is more words than one press speaks." }),
    "That is more words than one press speaks.",
  )
})

test("a press that never reached the host says so in ours", () => {
  assert.equal(refusedSentence(new TypeError("Failed to fetch")), "Couldn't reach this bot's host.")
  assert.equal(refusedSentence({ status: 500, message: "  " }), "Couldn't reach this bot's host.")
  assert.equal(refusedSentence(undefined), "Couldn't reach this bot's host.")
})
