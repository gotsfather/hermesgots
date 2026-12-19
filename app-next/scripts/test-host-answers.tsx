/**
 * What a host answered, kept on the device (ADR 0292): the upgrade that adds the table without
 * moving what is already stored, a copy standing in for a read that cannot land, a refusal still
 * refused, the budget dropping what was read longest ago, and a bot, a host or the device taking
 * its rows with it.
 */
import assert from "node:assert/strict"
import test from "node:test"
import Dexie from "dexie"

import { AWAY_HOLD_MS, awayHolds, awaySince, forgetReach, noteDevice, noteAway } from "@/lib/reach"

const HOST = "https://bot.example:8642/v1"
const OTHER = "https://other.example:8642/v1"

test.beforeEach(() => {
  forgetReach()
})

/**
 * The table the app opens on, after the version-8 store a device already held. The first test that
 * needs it seeds that store and then lets the app's own `db` upgrade it; the rest share the one
 * database, so nothing clears what a later test counts.
 */
async function openStore() {
  await Dexie.delete("gots-next")
  const legacy = new Dexie("gots-next")
  legacy.version(1).stores({ settings: "key" })
  legacy.version(2).stores({
    settings: "key",
    profiles: "id, hostId",
    conversations: "id, profileId, hermesSessionId",
    vault: "id",
    tombstones: "id",
  })
  legacy.version(3).stores({
    conversations: "id, profileId, hermesSessionId, [profileId+updatedAt]",
  })
  legacy.version(4).stores({ meetingRecordings: "id, profileId" })
  legacy.version(5).stores({ missionShares: "id, missionId, profileId" })
  legacy.version(6).stores({ meetingChunks: "[recordingId+index], recordingId" })
  legacy.version(7).stores({ mediaCache: "key, at" })
  legacy.version(8).stores({
    conversations: "id, profileId, hermesSessionId, [profileId+updatedAt], _isRoom, _pinned",
  })

  const now = Date.now()
  await legacy.table("settings").put({ key: "theme", value: "dark" })
  await legacy.table("profiles").put({
    id: "bot1",
    name: "Hermes",
    baseUrl: HOST,
    apiKey: "k",
    model: "hermes-agent",
    botId: "bubble",
    createdAt: now,
    updatedAt: now,
  })
  // A second bot on a host of its own, so a host's removal has something to remove.
  await legacy.table("profiles").put({
    id: "bot2",
    name: "Second",
    baseUrl: OTHER,
    apiKey: "k",
    model: "hermes-agent",
    botId: "bubble",
    hostId: "host1",
    createdAt: now,
    updatedAt: now,
  })
  await legacy.table("conversations").put({
    id: "chat1",
    profileId: "bot1",
    hermesSessionId: "s1",
    title: "Kept chat",
    createdAt: now,
    updatedAt: now,
    changedAt: now,
    pinned: true,
    // As a device on version 8 holds it: the flag the upgrade before this one backfilled.
    _pinned: 1,
  })
  legacy.close()

  const { db } = await import("@/lib/db")
  const { forgetHeld } = await import("@/lib/host-answers")
  forgetHeld()
  return { db, forgetHeld }
}

/** The app's own database, upgraded under a store this device already held, opened once per file. */
let opening: ReturnType<typeof openStore> | undefined
const opened = () => (opening ??= openStore())

test("the version-9 upgrade adds the table and moves nothing already stored", async () => {
  const { db } = await opened()
  assert.equal(db.verno, 9)
  assert.equal((await db.settings.get("theme"))?.value, "dark")
  assert.equal((await db.profiles.get("bot1"))?.name, "Hermes")
  const chat = await db.conversations.get("chat1")
  assert.equal(chat?.title, "Kept chat")
  assert.equal(chat?._pinned, 1, "an index the previous version kept is still there")
  assert.equal(await db.hostAnswers.count(), 0, "and the new table is empty")
})

test("an answer a host gave is what a later read finds, with no read to make", async () => {
  const { db } = await opened()
  const { readAnswer, forgetAnswer } = await import("@/lib/host-answers")
  await forgetAnswer(HOST, "meetings", "list")
  let asked = 0
  const read = async () => {
    asked += 1
    return [{ id: "m1", title: "Kickoff" }]
  }

  const fresh = await readAnswer(HOST, "meetings", "list", read)
  assert.equal(fresh.kept, false)
  assert.equal(asked, 1)
  assert.deepEqual(fresh.value, [{ id: "m1", title: "Kickoff" }])
  assert.equal(await db.hostAnswers.count(), 1)

  noteDevice(false)
  const held = await readAnswer(HOST, "meetings", "list", read)
  assert.equal(asked, 1, "the copy answered, so the host was not asked")
  assert.equal(held.kept, true)
  assert.deepEqual(held.value, [{ id: "m1", title: "Kickoff" }])
})

test("a read that never landed leaves the copy standing; a refusal is still a refusal", async () => {
  const { readAnswer, forgetAnswer } = await import("@/lib/host-answers")
  await forgetAnswer(HOST, "meetings", "detail")
  await readAnswer(HOST, "meetings", "detail", async () => ({ id: "m1", notes: "Kept" }))

  const away = await readAnswer(HOST, "meetings", "detail", async () => {
    throw new TypeError("Failed to fetch")
  })
  assert.equal(away.kept, true)
  assert.deepEqual(away.value, { id: "m1", notes: "Kept" })

  class Refused extends Error {
    status = 404
  }
  await assert.rejects(
    () =>
      readAnswer(HOST, "meetings", "detail", async () => {
        throw new Refused("The host has no such meeting.")
      }),
    /no such meeting/,
  )
})

test("a device with no copy and no host says so, rather than drawing nothing", async () => {
  const { readAnswer, forgetAnswer, Uncached } = await import("@/lib/host-answers")
  await forgetAnswer(HOST, "research", "never-opened")
  noteDevice(false)
  await assert.rejects(
    () => readAnswer(HOST, "research", "never-opened", async () => ({})),
    (error) => error instanceof Uncached && /isn’t on your device/.test(error.message),
  )
})

test("what was read longest ago goes first when the budget is passed", async () => {
  const { db } = await opened()
  const { keepAnswer, keptAnswer, forgetHeld } = await import("@/lib/host-answers")
  await db.hostAnswers.clear()
  forgetHeld()

  // One more than the table keeps, so exactly one row has to go.
  const rows = 301
  for (let n = 0; n < rows; n++) await keepAnswer(HOST, "shelf", `item-${n}`, { n })
  // The trim settles behind the writes rather than on the writer's way.
  for (let waited = 0; (await db.hostAnswers.count()) > 300 && waited < 50; waited++)
    await new Promise((resolve) => setTimeout(resolve, 20))

  assert.equal(await db.hostAnswers.count(), 300, "the bound is kept")
  assert.equal(await keptAnswer(HOST, "shelf", "item-0"), undefined, "the first read went")
  assert.deepEqual((await keptAnswer(HOST, "shelf", `item-${rows - 1}`))?.value, { n: rows - 1 })
})

test("a read again is worth more than one that merely arrived beside it", async () => {
  const { db } = await opened()
  const { keepAnswer, keptAnswer, forgetHeld } = await import("@/lib/host-answers")
  await db.hostAnswers.clear()
  forgetHeld()

  await keepAnswer(HOST, "shelf", "old-but-read", { n: 0 })
  await keepAnswer(HOST, "shelf", "new-but-cold", { n: 1 })
  // Read the older one again, an hour after it landed: the budget must drop the other first.
  await db.hostAnswers.update(`${HOST}\nshelf\nold-but-read`, { usedAt: Date.now() })
  for (let n = 2; n < 301; n++) await keepAnswer(HOST, "shelf", `filler-${n}`, { n })
  for (let waited = 0; (await db.hostAnswers.count()) > 300 && waited < 50; waited++)
    await new Promise((resolve) => setTimeout(resolve, 20))

  assert.ok(await keptAnswer(HOST, "shelf", "old-but-read"), "the one read again stands")
  assert.equal(await keptAnswer(HOST, "shelf", "new-but-cold"), undefined, "the cold one went")
})

test("a bot, a host and the device take their answers with them", async () => {
  const { db, forgetHeld } = await opened()
  const { keepAnswer } = await import("@/lib/host-answers")
  await db.hostAnswers.clear()
  forgetHeld()
  await keepAnswer(HOST, "meetings", "list", { list: true })
  await keepAnswer(OTHER, "meetings", "list", { list: true })
  assert.equal(await db.hostAnswers.count(), 2)

  const { deleteProfile, deleteHostBots, clearDeviceData } = await import("@/lib/db")
  await deleteProfile("bot1")
  assert.equal(
    await db.hostAnswers.where("host").equals(HOST).count(),
    0,
    "the removed bot's host answers went with it",
  )
  assert.equal(await db.hostAnswers.where("host").equals(OTHER).count(), 1)

  // A host's removal takes the answers of every bot it links, which is what that bot's own
  // removal would have taken one at a time.
  await keepAnswer(OTHER, "meetings", "list", { list: true })
  await deleteHostBots("host1")
  assert.equal(
    await db.hostAnswers.where("host").equals(OTHER).count(),
    0,
    "the host's bots took their answers with them",
  )

  await keepAnswer(HOST, "meetings", "list", { list: true })
  await clearDeviceData()
  assert.equal(await db.hostAnswers.count(), 0, "forgetting the device keeps nothing")
})

test("a host marked away is not asked again by the next screen that opens on it", async () => {
  const { readAnswer, forgetAnswer } = await import("@/lib/host-answers")
  await forgetAnswer(HOST, "routines", "list")
  await readAnswer(HOST, "routines", "list", async () => ({ jobs: [] }))

  noteAway({ baseUrl: HOST })
  let asked = 0
  const held = await readAnswer(HOST, "routines", "list", async () => {
    asked += 1
    return { jobs: [] }
  })
  assert.equal(asked, 0, "the host was not asked while it is held to be away")
  assert.equal(held.kept, true)
})

test("each failure starts the hold again, so a host that keeps failing is not asked every time", async () => {
  noteAway({ baseUrl: HOST })
  const first = awaySince({ baseUrl: HOST })
  // A second failure a moment later moves the moment: the hold is counted from the last one.
  await new Promise((resolve) => setTimeout(resolve, 5))
  noteAway({ baseUrl: HOST })
  const second = awaySince({ baseUrl: HOST })
  assert.ok(
    first !== undefined && second !== undefined && second > first,
    "the moment moved with the last failure",
  )
  assert.equal(awayHolds(second, second + AWAY_HOLD_MS - 1), true, "the hold stands")
  assert.equal(awayHolds(second, second + AWAY_HOLD_MS), false, "and is over in its own time")
})

test("a host that answered nothing is not a copy a screen can draw", async () => {
  const { readAnswer, forgetAnswer } = await import("@/lib/host-answers")
  await forgetAnswer(HOST, "meetings", "empty")
  // A route that answers with nothing at all, as a `204`-shaped read does.
  const answered = await readAnswer<string>(HOST, "meetings", "empty", async () => undefined as never)
  assert.equal(answered.kept, false)

  noteDevice(false)
  await assert.rejects(() => readAnswer(HOST, "meetings", "empty", async () => "unused"))
})
