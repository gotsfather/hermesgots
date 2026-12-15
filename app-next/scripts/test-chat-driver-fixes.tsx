/** The chat driver as the PR 217 review found it: a stop the host refused draws nothing stopped. */
import assert from "node:assert/strict"
import test from "node:test"

import { ChatDriver } from "@/chat-next/driver"
import { db } from "@/lib/db"

const HOST = "https://h.invalid"

function host(stopStatus: () => number) {
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const method = init?.method ?? "GET"
    if (method === "POST" && url.endsWith("/v1/runs")) return json({ run_id: "r1" })
    if (method === "POST" && url.endsWith("/v1/runs/r1/stop")) return json({}, stopStatus())
    if (url.endsWith("/v1/runs/r1/events"))
      return new Response(new ReadableStream({ start() {} }), {
        headers: { "Content-Type": "text/event-stream" },
      })
    if (url.endsWith("/runs/live")) return json({ run_ids: {} })
    return json({}, 404)
  }) as typeof fetch
}

const wait = () => new Promise((resolve) => setTimeout(resolve, 20))

test("a stop the host refused leaves the turn as it was; one it took marks it stopped", async () => {
  await db.conversations.clear()
  let status = 500
  host(() => status)
  const driver = new ChatDriver("p1", { server: `${HOST}/v1`, key: "k" })
  await driver.send("Go")
  await wait()
  assert.equal(await driver.stop(), false)
  assert.equal(driver.get().stopped.size, 0)
  status = 200
  assert.equal(await driver.stop(), true)
  const { stopped, origin, turns } = driver.get()
  assert.ok(stopped.has(origin + turns.length - 1))
  driver.close()
})
