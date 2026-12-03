/**
 * The words of the first run, one entry per state (ADR 0196): a step's headline, the line under it,
 * and the consequence its nested card states. Every state has an entry, and no step borrows another's
 * words — a card that repeats its own headline, or an eyebrow shared by two steps, is what this fails.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { SETUP_COPY } from "../src/lib/setup-copy.ts"

/** The six states setup is in, in the order the flow reaches them. */
const STATES = ["sign-in", "turn-on", "unlock", "recovery-code", "leaderboard", "link"]

const FIELDS = ["title", "support", "eyebrow", "card title", "card body"]

/** One entry's five fields, by the name a failure should say. */
function fieldsOf(state) {
  const copy = SETUP_COPY[state]
  assert.ok(copy, `${state} has an entry`)
  return {
    title: copy.title,
    support: copy.support,
    eyebrow: copy.card.eyebrow,
    "card title": copy.card.title,
    "card body": copy.card.body,
  }
}

/** What a comparison reads: the same words in another case or spacing are the same words. */
const read = (text) => text.trim().replace(/\s+/g, " ").toLowerCase()

test("the table holds every state of setup, and no state it never reaches", () => {
  assert.deepEqual(Object.keys(SETUP_COPY).sort(), [...STATES].sort())
})

for (const state of STATES) {
  test(`${state} says a headline, a support line and a full card, and says five different things`, () => {
    const fields = fieldsOf(state)
    for (const name of FIELDS) {
      assert.ok(fields[name].trim(), `${state}'s ${name} has words`)
    }
    const said = FIELDS.map((name) => read(fields[name]))
    assert.equal(
      new Set(said).size,
      FIELDS.length,
      `${state} does not spend two of its five fields on one sentence`,
    )
  })
}

test("no two steps share a headline, so a step is never announced as the one before it", () => {
  const titles = STATES.map((state) => read(SETUP_COPY[state].title))
  assert.equal(new Set(titles).size, STATES.length, "every step's headline is its own")
})

test("no two steps share an eyebrow, so a card's frame says what this step is about", () => {
  const eyebrows = STATES.map((state) => read(SETUP_COPY[state].card.eyebrow))
  assert.equal(new Set(eyebrows).size, STATES.length, "every card's eyebrow is its own")
})

test("no step repeats its own headline inside its card", () => {
  for (const state of STATES) {
    const copy = SETUP_COPY[state]
    assert.notEqual(
      read(copy.card.title),
      read(copy.title),
      `${state}'s card states a consequence rather than the headline again`,
    )
  }
})

test("the recovery-code step says the code is the way back, which is why it is saved", () => {
  const copy = SETUP_COPY["recovery-code"]
  const said = read(
    [copy.title, copy.support, copy.card.eyebrow, copy.card.title, copy.card.body].join(" "),
  )
  assert.match(said, /code/, "it names the code")
  assert.match(said, /way back|only way/, "and says it is the way back")
})
