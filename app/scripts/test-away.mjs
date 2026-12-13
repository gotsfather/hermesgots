import assert from "node:assert/strict"
import test from "node:test"

import {
  AWAY_SEND_MS,
  awayWords,
  chatAway,
  DEVICE_OFFLINE,
  HOST_OFFLINE,
  missesAway,
  readPace,
  sendTimeoutMs,
} from "../src/lib/away.ts"
import { formatRelative } from "../src/lib/relative.ts"
import {
  CANVAS_MISS_CAP,
  CANVAS_RETRY_MS,
  CHAT_IDLE_MS,
  CHAT_POLL_MS,
  canvasPaces,
  LIST_MS,
  READ_TIMEOUT_MS,
  SAFETY_MS,
} from "../src/lib/freshness.ts"

const READ = READ_TIMEOUT_MS

/**
 * The paces the page keeps: its own two, which `freshness.ts` owns with every other interval, and
 * the net an open stream leaves it.
 */
const PACES = { pollMs: CHAT_POLL_MS, idleMs: CHAT_IDLE_MS, safetyMs: SAFETY_MS }
/** The state of a page that is answering, with whatever the case under test changes. */
const page = (over) => ({ busy: false, misses: 0, streamOpen: false, ...over })

const NOW = 1_700_000_000_000

test("a host that cannot be reached says when it was last heard, or that it is offline", () => {
  assert.equal(awayWords(undefined, true, NOW), HOST_OFFLINE, "a host never heard from is offline")
  const at = NOW - 90 * 60_000
  assert.equal(awayWords(at, true, NOW), `Last seen ${formatRelative(at, NOW)}`)
})

test("a device with no network names itself, whatever its hosts' state is", () => {
  assert.equal(awayWords(undefined, false, NOW), DEVICE_OFFLINE)
  assert.equal(awayWords(NOW - 90 * 60_000, false, NOW), DEVICE_OFFLINE, "the device's own state wins")
})

test("there is no fourth sentence: nothing says the host is unreachable", () => {
  const said = [HOST_OFFLINE, DEVICE_OFFLINE, awayWords(NOW, true, NOW)]
  for (const words of said) assert.ok(!/unreachable/i.test(words), `${words} carries no such word`)
})

test("a send while away is given a breath, and the reads' own wait otherwise", () => {
  assert.equal(sendTimeoutMs(true, READ), AWAY_SEND_MS)
  assert.ok(AWAY_SEND_MS < READ, "shorter than a read waits")
  assert.ok(AWAY_SEND_MS >= 1_000, "long enough for a host that has come back")
  assert.equal(sendTimeoutMs(false, READ), READ)
})

test("a read timeout shorter than the short one is never stretched by it", () => {
  assert.equal(sendTimeoutMs(true, 1_500), 1_500)
})

test("a host that has just missed a read is read as fast as a busy page, stream or not", () => {
  for (const streamOpen of [false, true])
    assert.equal(
      readPace(page({ misses: 1, streamOpen }), PACES),
      PACES.pollMs,
      `an open stream must not leave the away words waiting (streamOpen: ${streamOpen})`,
    )
})

test("a host that keeps not answering is asked again more slowly, down to the idle pace", () => {
  const pace = (misses) => readPace(page({ misses }), PACES)
  assert.deepEqual(
    [1, 2, 3].map(pace),
    [PACES.pollMs, PACES.pollMs * 2, PACES.pollMs * 4],
    "the first retry is the quick one, and each miss after it waits longer",
  )
  assert.equal(pace(4), PACES.idleMs, "capped at the pace an idle page keeps anyway")
  assert.equal(pace(50), PACES.idleMs, "and it stays there however long the host is gone")
})

test("a host that is answering keeps the pace it had", () => {
  assert.equal(readPace(page({ busy: true }), PACES), PACES.pollMs, "a turn in flight reads fast")
  assert.equal(readPace(page({}), PACES), PACES.idleMs, "an idle page without a stream, slowly")
  assert.equal(
    readPace(page({ streamOpen: true }), PACES),
    Math.max(PACES.idleMs, PACES.safetyMs),
    "and behind a stream the timer is only the net under it",
  )
})

test("one miss beside an open stream is a slow read, and two are a host away", () => {
  assert.equal(missesAway(0, true), false, "nothing missed")
  assert.equal(missesAway(0, false), false, "nothing missed, no stream")
  assert.equal(missesAway(1, true), false, "the stream says the host answers")
  assert.equal(missesAway(1, false), true, "with no stream to go by, the first miss is away")
  assert.equal(missesAway(2, true), true, "two in a row are away whatever the stream says")
})

test("a chat names its host on the second miss, or on the first where the device is offline", () => {
  assert.equal(chatAway(0, true), false, "a read that has not missed names nothing")
  assert.equal(chatAway(0, false), false, "and no network alone names nothing")
  assert.equal(
    chatAway(1, true),
    false,
    "one read with no answer is a slow read, not a host that is gone",
  )
  assert.equal(chatAway(2, true), true, "two in a row name the host")
  assert.equal(chatAway(9, true), true, "and it stays named while the misses go on")
  assert.equal(
    chatAway(1, false),
    true,
    "a device with no network names itself at once: nothing can be read while it is off",
  )
})

test("a canvas's retry ramps from its own quick ask up to the pace its screen already keeps", () => {
  for (const live of [false, true]) {
    const paces = canvasPaces(live)
    const pace = (misses) => readPace(page({ misses, streamOpen: live }), paces)
    assert.equal(paces.idleMs, live ? SAFETY_MS : LIST_MS, "the screen's own poll is the ceiling")
    assert.equal(pace(1), CANVAS_RETRY_MS, "the first ask after a miss is the canvas's quick one")
    assert.equal(pace(2), CANVAS_RETRY_MS * 2, "and each miss after it waits longer")
    assert.equal(pace(CANVAS_MISS_CAP), paces.idleMs, `capped at the screen's pace (live: ${live})`)
  }
  assert.ok(
    readPace(page({ misses: CANVAS_MISS_CAP - 1, streamOpen: true }), canvasPaces(true)) <
      SAFETY_MS,
    "the count is kept no longer than the pace still moves",
  )
})
