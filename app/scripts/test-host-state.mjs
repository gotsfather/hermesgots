import assert from "node:assert/strict"
import test from "node:test"

import {
  forgetHostState,
  hostAway,
  hostHeard,
  hostKeyOf,
  hostMissed,
  hostStateOf,
} from "../src/lib/host-state.ts"

const KEY = hostKeyOf({ baseUrl: "http://box:8642/", apiKey: "k" })
const OTHER = hostKeyOf({ baseUrl: "http://box:8642/p/coder", apiKey: "k" })

const fresh = () => forgetHostState()

test("a host nothing has been read from has no state and is not away", () => {
  fresh()
  assert.deepEqual(hostStateOf(KEY), { misses: 0, seenAt: undefined })
  assert.equal(hostAway(KEY, true), false, "nothing read is not a host that is gone")
  assert.equal(hostAway(KEY, false), false, "and no network alone names nothing either")
})

test("one read that got no answer is a miss, and the host is not away on it", () => {
  fresh()
  hostMissed(KEY)
  assert.equal(hostStateOf(KEY).misses, 1)
  assert.equal(hostAway(KEY, true), false, "one miss with a network is a slow read")
  assert.equal(hostAway(KEY, false), true, "with no network it is the device, named at once")
})

test("two misses in a row name the host away", () => {
  fresh()
  hostMissed(KEY)
  hostMissed(KEY)
  assert.equal(hostAway(KEY, true), true)
  assert.equal(hostAway(KEY, false), true, "and the device's own sentence covers it")
})

test("an answer clears the misses and says when the host was last heard", () => {
  fresh()
  hostMissed(KEY)
  hostMissed(KEY)
  hostHeard(KEY, 1_700_000_000_000)
  assert.deepEqual(hostStateOf(KEY), { misses: 0, seenAt: 1_700_000_000_000 })
  assert.equal(hostAway(KEY, true), false, "the host answered")
})

test("one bot's misses are not another's, even on the same host", () => {
  fresh()
  hostMissed(KEY)
  hostMissed(KEY)
  assert.equal(hostAway(KEY, true), true)
  assert.equal(hostAway(OTHER, true), false, "a bot served at another path has its own account")
  hostHeard(OTHER, 4)
  assert.deepEqual(hostStateOf(KEY), { misses: 2, seenAt: undefined }, "and its answer is its own")
})

test("forgetting leaves a device that has read nothing", () => {
  fresh()
  hostMissed(KEY)
  hostHeard(OTHER, 9)
  forgetHostState()
  assert.deepEqual(hostStateOf(KEY), { misses: 0, seenAt: undefined })
  assert.deepEqual(hostStateOf(OTHER), { misses: 0, seenAt: undefined })
})
