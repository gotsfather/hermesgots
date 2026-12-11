// Scratch capture for the bot-grouping change (ADR 0251): two hosts' bots in the New session picker
// and in Settings' dictation list, at a phone's width and a laptop's.
import { addBot, app, flow, settled } from "./lib.mjs"

const PILL = 'button[aria-label^="Bot: "]'

await flow("bots-grouped", async ({ page, shot }) => {
  // A second bot on a second host, written by the app's own add: `test-bot.test` and `studio.test`
  // are two hosts, so every list of bots heads its rows.
  const studio = await addBot(page, {
    name: "Studio",
    messages: [],
    patch: {
      baseUrl: "http://studio.test/v1",
      apiKey: "mock-key",
      pluginChats: true,
      hermesProfile: "default",
    },
  })
  // The add reads its host back, and the mock names itself in that answer: the bot is put back on
  // its own address, so the heading says a host and not the mock's port.
  await page.evaluate(async (id) => {
    const { db } = await import("/src/lib/db.ts")
    await db.profiles.update(id, { baseUrl: "http://studio.test/v1" })
  }, studio)

  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    await page.goto(`${app}/new`)
    await page.waitForLoadState("networkidle").catch(() => {})
    await page.click(PILL)
    await settled(page)
    await shot(`new-${width}`)

    await page.keyboard.press("Escape")
    await page.goto(`${app}/settings/dictation`)
    await page.waitForLoadState("networkidle").catch(() => {})
    await page.getByRole("tab", { name: "Bots" }).click()
    await settled(page)
    await shot(`dictation-${width}`)
  }
})
