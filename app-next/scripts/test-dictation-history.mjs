/** The History section's own rules: day grouping and labels, the sheet's texts, and its small words. */
import assert from "node:assert/strict"
import test from "node:test"

import {
  byDay,
  dayLabel,
  HISTORY_PAGE,
  orderOf,
  spokenLabel,
  textsOf,
  tidiedLine,
  wordsLabel,
} from "../src/lib/dictation-history.ts"

const now = new Date(2026, 11, 17, 12, 0, 0).getTime()

test("history loads 25 rows a page", () => {
  assert.equal(HISTORY_PAGE, 25)
})

test("days are named Today, Yesterday, then the day and month", () => {
  assert.equal(dayLabel(new Date(2026, 11, 17, 8, 0).getTime(), now, "en"), "Today")
  assert.equal(dayLabel(new Date(2026, 11, 16, 23, 30).getTime(), now, "en"), "Yesterday")
  assert.equal(dayLabel(new Date(2026, 11, 15, 10, 0).getTime(), now, "en"), "Dec 15")
  assert.equal(dayLabel(new Date(2026, 11, 14, 10, 0).getTime(), now, "en"), "Dec 14")
  assert.equal(dayLabel(new Date(2025, 11, 15, 10, 0).getTime(), now, "en"), "Dec 15, 2025")
})

test("rows group under their day, in the order they arrive", () => {
  const rows = [
    {
      id: "a",
      at: new Date(2026, 11, 17, 9, 0).getTime(),
      seenAt: 0,
      words: 2,
      ms: 100,
      text: "a",
    },
    {
      id: "b",
      at: new Date(2026, 11, 16, 9, 0).getTime(),
      seenAt: 0,
      words: 2,
      ms: 100,
      text: "b",
    },
    {
      id: "c",
      at: new Date(2026, 11, 16, 8, 0).getTime(),
      seenAt: 0,
      words: 2,
      ms: 100,
      text: "c",
    },
    {
      id: "d",
      at: new Date(2026, 11, 15, 8, 0).getTime(),
      seenAt: 0,
      words: 2,
      ms: 100,
      text: "d",
    },
  ]
  const groups = byDay(rows, now, "en")
  assert.deepEqual(
    groups.map((one) => [one.label, one.rows.map((row) => row.id)]),
    [
      ["Today", ["a"]],
      ["Yesterday", ["b", "c"]],
      ["Dec 15", ["d"]],
    ],
  )
})

test("a row is placed by its host clock when it has one", () => {
  const at = new Date(2026, 11, 15, 9, 0).getTime()
  const seenAt = new Date(2026, 11, 17, 9, 0).getTime()
  assert.equal(orderOf({ at, seenAt }), seenAt)
  assert.equal(orderOf({ at, seenAt: 0 }), at)
})

test("a take draws the words heard, the words tidied, or both when they differ", () => {
  assert.deepEqual(textsOf({ text: "Hello there", heard: "hello, there" }), {
    heard: "hello, there",
    tidied: "Hello there",
  })
  assert.deepEqual(textsOf({ text: "Hello there", heard: "Hello there" }), {
    heard: "Hello there",
  })
  assert.deepEqual(textsOf({ text: "Hello there" }), { tidied: "Hello there" })
})

test("what tidied a take names the level, whether it changed anything, and who heard it", () => {
  assert.equal(tidiedLine({}), null)
  assert.equal(tidiedLine({ level: "none", provider: "groq" }), "Not tidied · groq")
  assert.equal(
    tidiedLine({ level: "medium", cleaned: true, provider: "groq", model: "whisper-large-v3" }),
    "Cleaned up at Medium · changed the words · groq · whisper-large-v3",
  )
  assert.equal(
    tidiedLine({ level: "light", cleaned: false }),
    "Cleaned up at Light · found nothing to change",
  )
})

test("the small words a row and its sheet use", () => {
  assert.equal(wordsLabel(1), "1 word")
  assert.equal(wordsLabel(2), "2 words")
  assert.equal(spokenLabel(500), "0.5s spoken")
  assert.equal(spokenLabel(65_000), "1m 5s spoken")
})
