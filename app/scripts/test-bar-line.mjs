/**
 * A chat's line, decided once (ADR 0196, G3): the host's sentence first and alone, then the words
 * the thread's own row is showing, then what the screen says when nothing is live.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { barLine } from "../src/lib/bar-line.ts"
import { THINKING_ACTIVITY, WAITING_FOR_APPROVAL, WRITING_ACTIVITY } from "../src/lib/format.ts"

/** A thread's decided line, as the thread hands it over. */
const line = (text, count = "none") => ({
  line: { ...(text ? { text } : {}), count, countLoader: false },
  seed: "c-1",
})
/** The rule as a screen asks it, with whatever the case under test changes. */
const at = (over) => barLine({ away: false, online: true, ...over })

test("away is the whole line, and the device's own answer is the one it uses", () => {
  const live = { thread: line(WRITING_ACTIVITY), rest: "Online" }
  assert.deepEqual(at({ away: true, online: true, ...live }), { words: "Host unreachable" })
  assert.deepEqual(at({ away: true, online: false, ...live }), { words: "You're offline" })
})

test("the thread's word is the line while it has words, dressed as the reply's foot dresses it", () => {
  assert.deepEqual(at({ thread: line(WRITING_ACTIVITY), rest: "Online" }), {
    words: WRITING_ACTIVITY,
    kind: "writing",
  })
  assert.deepEqual(at({ thread: line(THINKING_ACTIVITY) }), {
    words: THINKING_ACTIVITY,
    kind: "thinking",
  })
})

test("a line that says only a count has no words, so it falls through to the rest", () => {
  assert.deepEqual(at({ thread: line(undefined, "alone"), rest: "Online" }), { words: "Online" })
  assert.equal(at({ thread: line(undefined, "alone") }), undefined)
})

test("a wait stands as written: the two activity lines are the only ones that rotate", () => {
  assert.deepEqual(at({ thread: line(WAITING_FOR_APPROVAL) }), { words: WAITING_FOR_APPROVAL })
})

test("presence is the line when nothing is live, and nothing at all when none answers", () => {
  assert.deepEqual(at({ rest: "Last seen 2 hr. ago" }), { words: "Last seen 2 hr. ago" })
  assert.equal(at({}), undefined)
})
