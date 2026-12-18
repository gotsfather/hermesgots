/** The Dune transcript's word rule: which words arrive flying out of the mound, and how a clear wipes them. */
import assert from "node:assert/strict"
import test from "node:test"

import { emptyWords, reconcileWords } from "../src/lib/dune-words.ts"

test("words already in the box at mount stand still, and every word after it arrives flying", () => {
  const state = emptyWords()
  reconcileWords(state, "Pack the")
  assert.deepEqual(
    state.items.map((it) => it.fly),
    [false, false],
    "the words already there when the panel mounts do not fly",
  )
  state.mounted = true
  reconcileWords(state, "Pack the tent")
  const fresh = state.items.at(-1)
  assert.equal(fresh?.text, "tent")
  assert.equal(fresh?.fly, true, "a word heard after mount flies into the transcript")
  assert.equal(fresh?.order, 0)
})

test("a whole local chunk arrives flying, from its first word to its last", () => {
  const state = emptyWords()
  reconcileWords(state, "Pack the")
  state.mounted = true
  const chunk = ["tent", "and", "the", "blue", "kettle", "tonight", "tomorrow", "we", "climb"]
  reconcileWords(state, ["Pack", "the", ...chunk].join(" "))
  const fresh = state.items.slice(2)
  assert.deepEqual(
    fresh.map((it) => it.text),
    chunk,
  )
  assert.deepEqual(
    fresh.map((it) => it.fly),
    chunk.map(() => true),
    "a local piece can return many words at once; none of the start is skipped",
  )
  assert.deepEqual(
    fresh.map((it) => it.order),
    chunk.map((_, i) => i),
  )
})

test("clearing the transcript leaves the old words to wipe, and the next word flies fresh", () => {
  const state = emptyWords()
  state.mounted = true
  reconcileWords(state, "Pack the tent")
  const before = state.items.map((it) => it.id)
  reconcileWords(state, "")
  assert.equal(state.items.length, 0)
  assert.deepEqual(
    state.leaving?.map((it) => it.id),
    before,
    "the old words are handed to the wipe",
  )
  reconcileWords(state, "Pack")
  assert.equal(state.leaving, null)
  assert.equal(state.items[0].text, "Pack")
  assert.notEqual(state.items[0].id, before[0], "a word said after the clear is a new item")
  assert.equal(state.items[0].fly, true)
})
