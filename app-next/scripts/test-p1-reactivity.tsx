import assert from "node:assert/strict"
import test from "node:test"

import { db } from "@/lib/db"
import { parseLiveRuns, sameLiveRuns } from "@/lib/live-runs"

test("sameLiveRuns detects identical and changed live-runs snapshots", () => {
  const a = parseLiveRuns({
    sessions: { s1: "running", s2: "waiting_for_approval" },
    run_ids: { s1: "r1" },
    waiting: { s2: { kind: "approval", command: "rm -rf /tmp/x" } },
    subagents: { s1: 1 },
    waking: {},
    ended: { s3: 1000 },
  })
  const b = parseLiveRuns({
    sessions: { s1: "running", s2: "waiting_for_approval" },
    run_ids: { s1: "r1" },
    waiting: { s2: { kind: "approval", command: "rm -rf /tmp/x" } },
    subagents: { s1: 1 },
    waking: {},
    ended: { s3: 1000 },
  })
  assert.equal(sameLiveRuns(undefined, a), false)
  assert.equal(sameLiveRuns(a, b), true)

  const c = parseLiveRuns({
    sessions: { s1: "running" },
    run_ids: { s1: "r1" },
    waiting: {},
    subagents: { s1: 1 },
    waking: {},
    ended: { s3: 1000 },
  })
  assert.equal(sameLiveRuns(a, c), false)
})

test("Dexie v8 maintains _isRoom and _pinned indexes across create and update", async () => {
  await db.conversations.clear()
  const now = Date.now()
  await db.conversations.bulkPut([
    {
      id: "c1",
      profileId: "p1",
      hermesSessionId: "s1",
      title: "Chat",
      createdAt: now,
      updatedAt: now,
      changedAt: now,
      pinned: true,
    },
    {
      id: "c2",
      profileId: "p1",
      hermesSessionId: "s2",
      title: "Archived pin",
      createdAt: now,
      updatedAt: now,
      changedAt: now,
      pinned: true,
      archived: true,
    },
    {
      id: "r1",
      profileId: "p1",
      hermesSessionId: "sr1",
      title: "Room",
      createdAt: now,
      updatedAt: now,
      changedAt: now,
      room: { id: "r1", members: [] },
    },
  ])

  const rooms = await db.conversations.where("_isRoom").equals(1).toArray()
  assert.deepEqual(
    rooms.map((r) => r.id),
    ["r1"],
  )
  assert.equal(await db.conversations.where("_pinned").equals(1).count(), 1)

  // Archiving a pinned chat removes it from the _pinned index.
  await db.conversations.update("c1", { archived: true })
  assert.equal(await db.conversations.where("_pinned").equals(1).count(), 0)

  // Unarchiving restores it.
  await db.conversations.update("c1", { archived: false })
  assert.equal(await db.conversations.where("_pinned").equals(1).count(), 1)

  // Unpinning removes it.
  await db.conversations.update("c1", { pinned: false })
  assert.equal(await db.conversations.where("_pinned").equals(1).count(), 0)

  await db.conversations.clear()
})
