// A streaming reply is written to IndexedDB in batches, not on every token: each write re-runs
// every live query over the chat. Counts the reply's writes per second while it streams.
import { app, assert, flow, pass } from "./lib.mjs"

await flow("stream-writes", async ({ page, send, lastReply, until }) => {
  // The chat is the one the first send makes, so the flow starts on New chat rather than the app's
  // front door, which opens a list rather than a chat.
  await page.goto(`${app}/new-chat`)
  await page.evaluate(async () => {
    const { db } = await import("/src/lib/db.ts")
    window.__writes = []
    // chat-next writes a stream into its session store (ADR 0110), not the older messages table, and
    // a reply still streaming is the row with no finish reason: each batch that touches it is a
    // write every live query over the chat re-runs.
    const count = (row) => {
      if (row.row?.role === "assistant" && !row.row.finish_reason)
        window.__writes.push(Date.now())
    }
    db.sessionRows.hook("creating", (_key, row) => count(row))
    db.sessionRows.hook("updating", (_changes, _key, row) => count(row))
  })
  await send("hello there")
  await page.waitForURL("**/c/**", { timeout: 15_000 })
  const chatId = new URL(page.url()).pathname.split("/").at(-1)
  await until(
    async () => (await lastReply(chatId))?.status === "done",
    30_000,
    "the reply to finish",
  )
  const writes = await page.evaluate(() => window.__writes)
  const seconds = Math.max(1, (writes.at(-1) - writes[0]) / 1000)
  const rate = writes.length / seconds
  assert.ok(writes.length > 1, "the reply was written while it streamed")
  assert.ok(rate <= 6, `${writes.length} writes in ${seconds.toFixed(1)}s is ${rate.toFixed(1)}/s`)
  pass(
    `${writes.length} writes in ${seconds.toFixed(1)}s while the reply streamed (${rate.toFixed(1)}/s)`,
  )
})
