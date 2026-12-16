/**
 * A chat Hermes compacted shows the messages the compaction archived. app-next reads the live
 * transcript on open, which leaves only the summary and the rows written after it. The reader asks
 * for the archived rows with the Earlier messages control; the host answers that read with
 * `include_compacted=true`.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter, Route, Routes } from "react-router"

import { ChatDriver } from "@/chat-next/driver"
import { db } from "@/lib/db"
import { BotHubScreen } from "@/screens/bot-hub"
import { click, find, mount, until } from "./component-kit"
import { recorded } from "./chat-next-fixtures"

const HOST = "https://h.invalid"
const SESSION = "fixture-compaction"

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })

const wait = () => new Promise((resolve) => setTimeout(resolve, 30))

/** A host holding the recorded compacted session: live rows by default, the display read when asked. */
function host(
  rows = recorded("compaction.live.json").data,
  archive = recorded("compaction.archive.json").data,
) {
  const asked: { offset: number; archive: boolean }[] = []
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input))
    if (url.pathname.endsWith("/health")) return json({ status: "ok" })
    if (url.pathname.includes("/plugins/gots/info")) return json({})
    if (url.pathname.endsWith("/runs/live")) return json({ run_ids: {} })
    if (url.pathname.endsWith("/agents")) return json({ agents: [] })
    if (url.pathname.endsWith("/queue")) return json({})
    if (url.pathname.endsWith("/failure")) return json({})
    if (url.pathname.endsWith(`/sessions/${SESSION}/messages`)) {
      const archiveRead = url.searchParams.get("include_compacted") === "true"
      const offset = Number(url.searchParams.get("offset") ?? 0)
      const limit = Number(url.searchParams.get("limit") ?? 50)
      asked.push({ offset, archive: archiveRead })
      const all = archiveRead ? archive : rows
      const end = Math.max(0, all.length - offset)
      return json({ data: all.slice(Math.max(0, end - limit), end) })
    }
    return json({}, 404)
  }) as typeof fetch
  return { asked }
}

async function seed() {
  await db.profiles.clear()
  await db.conversations.clear()
  await db.profiles.put({
    id: "p1",
    name: "Hermes",
    baseUrl: `${HOST}/v1`,
    apiKey: "k",
    model: "",
    botId: "p1",
    createdAt: 1,
    updatedAt: 1,
  })
  await db.conversations.put({
    id: "c1",
    profileId: "p1",
    hermesSessionId: SESSION,
    title: "Main",
    main: true,
    createdAt: 1,
    updatedAt: 1,
    changedAt: 1,
  })
}

async function open() {
  await seed()
  const driver = new ChatDriver("p1", { server: `${HOST}/v1`, key: "k" })
  await driver.open()
  await wait()
  return driver
}

test("a compacted chat offers its archived rows and loads them on request", async () => {
  const fake = host()
  const driver = await open()
  try {
    assert.ok(driver.get().earlier, "the screen offers the archived rows")
    assert.equal(
      fake.asked.every((one) => !one.archive),
      true,
      "opening reads the live rows only",
    )
    await driver.loadEarlier()
    await wait()
    assert.ok(
      fake.asked.some((one) => one.archive),
      "the control reads the display order with include_compacted=true",
    )
    const text = driver
      .get()
      .turns.flatMap((turn) => [
        turn.user,
        ...turn.parts.flatMap((part) => (part.kind === "text" ? [part.text] : [])),
      ])
      .join("\n")
    assert.match(
      text,
      /First request, before the context was compacted\./,
      "the archived turn is back in the thread",
    )
    assert.equal(driver.get().earlier, undefined, "the control goes once the archive is loaded")
  } finally {
    driver.close()
  }
})

test("a compacted chat loads its archived rows from the Earlier messages control", async () => {
  const fake = host()
  await seed()
  const screen = (
    <MemoryRouter initialEntries={["/bot/p1/chat"]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>
  )
  await mount(screen, async () => {
    await until(() => Boolean(find("[data-earlier]")), "the Earlier messages control")
    const log = () => find('[role="log"]')?.textContent ?? ""
    assert.doesNotMatch(log(), /First request, before the context was compacted\./)
    await click(find("[data-earlier]"))
    await until(
      () => /First request, before the context was compacted\./.test(log()),
      "the archived turn is back in the thread",
    )
    assert.equal(
      log().split("First request, before the context was compacted.").length - 1,
      1,
      "the archived turn draws once",
    )
    assert.equal(
      document.querySelectorAll('[data-slot="compaction"]').length,
      2,
      "one Compaction divider for each boundary the recording holds",
    )
    assert.ok(!find("[data-earlier]"), "the control goes once the archive is loaded")
    assert.ok(
      fake.asked.some((one) => one.archive),
      "the host was asked for the display order",
    )
  })
})

test("a chat the host never compacted offers no Earlier messages control", async () => {
  const fake = host([
    { id: 1, role: "user", content: "Hello", timestamp: 1 },
    { id: 2, role: "assistant", content: "Hi", finish_reason: "stop", timestamp: 2 },
  ])
  const driver = await open()
  try {
    assert.equal(driver.get().earlier, undefined, "nothing was archived")
    await driver.loadEarlier()
    assert.equal(
      fake.asked.every((one) => !one.archive),
      true,
      "and nothing asks for the archive",
    )
  } finally {
    driver.close()
  }
})
