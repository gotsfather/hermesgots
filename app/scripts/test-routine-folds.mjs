/**
 * This device's fold record for a bot's section: the bots whose heading is kept closed, and nothing
 * else. It is this device's own — the account's appearance record is never read for it and never
 * written by it — and a record it cannot read leaves every heading open rather than hiding a bot's
 * routines behind a value this build never wrote.
 *
 * The store a fake `localStorage` needs before the module loads is installed here, because the record
 * is read once, when the module is first imported.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { installLocalStorage, refuseWrites } from "./local-storage.mjs"

// The record is read once, when the module is first imported, so the store it reads is installed here.
const stored = installLocalStorage()

const { KEY, folded, isFolded, parseFolds, setFold, withFold } =
  await import("../src/lib/routine-folds.ts")

const record = () => JSON.parse(stored.get(KEY) ?? "{}")

test("a bot the record does not name is open", () => {
  assert.equal(folded({}, "bot-a"), false, "no entry means open")
  assert.equal(isFolded("bot-a"), false, "and the device's own record says the same")
})

test("one write flips exactly one bot", () => {
  setFold("bot-a", true)
  assert.equal(isFolded("bot-a"), true, "the bot written is closed")
  assert.equal(isFolded("bot-b"), false, "and no other bot moved")
  assert.deepEqual(record(), { "bot-a": true }, "the record names that bot and no other")

  setFold("bot-a", false)
  assert.equal(isFolded("bot-a"), false, "a write back to open flips the same bot alone")
  assert.deepEqual(record(), {}, "and the record holds no entry for an open bot")
})

test("nothing else in the record or in storage moves", () => {
  stored.set("gots:read-marks", '{"chat-1":1700000000000}')
  const before = new Map(stored)
  setFold("bot-b", true)
  assert.deepEqual(record(), { "bot-b": true }, "the fold record holds only the bot written")
  assert.equal(
    stored.get("gots:read-marks"),
    before.get("gots:read-marks"),
    "another record on this device is untouched",
  )
  assert.deepEqual(
    [...stored.keys()].sort(),
    [...new Set([...before.keys(), KEY])].sort(),
    "and no storage key beyond the fold record was written",
  )
})

test("a record this build cannot read reads as open", () => {
  assert.deepEqual(parseFolds(null), {}, "nothing stored is every heading open")
  assert.deepEqual(parseFolds('{"bot-a":true'), {}, "a truncated record is no entry at all")
  assert.deepEqual(parseFolds('["bot-a"]'), {}, "a list is not the record this build writes")
  assert.deepEqual(parseFolds('{"bot-a":"yes"}'), {}, "a value that is not true is not a fold")
  assert.deepEqual(
    parseFolds('{"bot-a":true,"bot-b":false}'),
    { "bot-a": true },
    "and a readable entry keeps its bot while the unreadable one stays open",
  )
  assert.deepEqual(withFold({ "bot-a": true }, "bot-c", false), { "bot-a": true }, "no-op writes")
})

test("storage that refuses the write still folds the section for this session", () => {
  const restore = refuseWrites()
  try {
    setFold("bot-d", true)
    assert.equal(isFolded("bot-d"), true, "the fold holds while the app is open")
  } finally {
    restore()
    setFold("bot-d", false)
  }
})

test("a second window's fold survives this window's next write", () => {
  // This window loaded before another one folded bot-b: storage holds that answer, this window's
  // snapshot does not. The next write folds the two together rather than writing its own whole.
  stored.clear()
  stored.set(KEY, JSON.stringify({ "bot-b": true }))

  setFold("bot-a", true)

  assert.deepEqual(
    record(),
    { "bot-a": true, "bot-b": true },
    "the other window's closed bot is kept beside this window's",
  )
  assert.equal(isFolded("bot-b"), true, "and the in-memory record knows it too")
})
