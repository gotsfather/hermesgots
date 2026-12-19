/**
 * Offline reads (ADR 0292): what a host answered is kept on the device, so a cold boot with no
 * network still knows what the bot can do and a screen that was visited still has its answer.
 *
 * The second connection to the same host is what a cold boot looks like from this module's side: the
 * five-minute memory entry is per connection and starts empty on a fresh page, while the device copy
 * is per host and is the only thing left to read.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { db } from "@/lib/db"
import { forgetHeld, keptAnswer, readAnswer } from "@/lib/host-answers"
import { pluginInfo } from "@/lib/plugin-info"
import { forgetReach, noteDevice } from "@/lib/reach"

const BASE = "https://offline.example:8642/v1"

const answering = (features: string[]) =>
  async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.endsWith("/info")) return new Response(JSON.stringify({ features }))
    throw new TypeError("Failed to fetch")
  }

test.beforeEach(async () => {
  forgetReach()
  await db.hostAnswers.clear()
  forgetHeld()
})

test("what a bot can do is known on a cold boot with no network", async () => {
  const real = globalThis.fetch
  try {
    globalThis.fetch = answering(["meetings", "shelf", "canvas"])
    const first = await pluginInfo({ baseUrl: BASE, apiKey: "k1" })
    assert.deepEqual(first?.features, ["meetings", "shelf", "canvas"])

    // The page reloads with no network: no memory entry for this connection, and no host to ask.
    noteDevice(false)
    globalThis.fetch = async () => {
      throw new Error("the host was asked with no network to ask on")
    }
    const booted = await pluginInfo({ baseUrl: BASE, apiKey: "k2" })
    assert.deepEqual(
      booted?.features,
      ["meetings", "shelf", "canvas"],
      "the kept answer stood in, so no control it gates collapses to hidden",
    )
  } finally {
    globalThis.fetch = real
  }
})

test("a visited screen's answer is read from the copy without asking a host that is away", async () => {
  // A host that answered once and has not been heard from since, as `pluginRequest` leaves it.
  const { noteAway } = await import("@/lib/reach")
  await readAnswer(BASE, "meetings", "list", async () => [{ id: "m1" }])
  noteAway({ baseUrl: BASE })

  let asked = 0
  const again = await readAnswer(BASE, "meetings", "list", async () => {
    asked += 1
    return []
  })
  assert.equal(asked, 0, "the host that is away was not asked")
  assert.deepEqual(again.value, [{ id: "m1" }])
  assert.equal(again.kept, true)
  assert.deepEqual(
    (await keptAnswer(BASE, "meetings", "list"))?.value,
    [{ id: "m1" }],
    "and the copy is still the device's own",
  )
})

test("the places read what the device kept when nothing can be asked at all", async () => {
  const { listMeetings, readMeeting } = await import("@/lib/meetings-host")
  const { listMissions } = await import("@/lib/research-host")
  const { listShelf } = await import("@/lib/shelf-host")
  const host = { baseUrl: BASE, apiKey: "k1" }
  const real = globalThis.fetch
  const asked: string[] = []
  try {
    // Whatever shape each route answers, this only has to be the host saying something.
    globalThis.fetch = async (input: RequestInfo | URL) => {
      const url = String(input)
      const at = url.indexOf("/api/plugins/gots")
      const path = at >= 0 ? url.slice(at + "/api/plugins/gots".length) : url
      asked.push(path)
      return new Response(JSON.stringify({}))
    }
    const online = {
      meetings: await listMeetings(host),
      missions: await listMissions(host),
      shelf: await listShelf(host),
    }
    const count = asked.length
    assert.ok(count >= 3, `the host was asked (${count})`)

    // Cold, with nothing to ask: every one of them answers from what the read before it kept.
    noteDevice(false)
    globalThis.fetch = async () => {
      throw new TypeError("the host was asked with no network to ask on")
    }
    assert.deepEqual(await listMeetings(host), online.meetings)
    assert.deepEqual(await listMissions(host), online.missions)
    assert.deepEqual(await listShelf(host), online.shelf)
    assert.equal(asked.length, count, "and nothing was asked")
    // A detail the host refused was never kept, so offline it says so rather than drawing nothing.
    const { Uncached } = await import("@/lib/host-answers")
    await assert.rejects(() => readMeeting(host, "m1"), (error) => error instanceof Uncached)
  } finally {
    globalThis.fetch = real
  }
})
