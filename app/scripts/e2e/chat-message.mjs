// A new chat, from Chat: the list's New chat opens New chat's own screen at /new-chat, where a bare
// Enter in its composer inserts a line and starts no run and nothing is written, the chord sends and
// makes the chat, and the reply lands with the chat a row of Chat (ADR 0185). The browser's own
// default action on Enter is the claim, so the flow runs in a browser (ADR 0019).
import { assert, app, flow, pass } from "./lib.mjs"

await flow("chat-message", async ({ page, profileId, until, shot }) => {
  // Chat is the app's one list, and its New chat is a screen of its own: the bot is picked above the
  // composer there, and the press itself writes nothing.
  await page.goto(`${app}/chat`)
  const chats = () =>
    page.evaluate(async () => {
      const { db } = await import("/src/lib/db.ts")
      return db.conversations.count()
    })
  const before = await chats()
  await page.getByRole("button", { name: "New", exact: true }).click()
  await page.getByRole("button", { name: "New chat", exact: true }).click()
  await page.waitForURL("**/new-chat", { timeout: 15_000 })
  const composer = page.getByLabel("Message", { exact: true })
  await composer.waitFor({ timeout: 15_000 })
  assert.equal(await chats(), before, "the press makes no chat")

  await composer.fill("a first line")
  await composer.press("Enter")
  assert.equal(await composer.inputValue(), "a first line\n", "Enter inserted a line, not a send")
  assert.equal(new URL(page.url()).pathname, "/new-chat", "and no chat was started")
  assert.equal(await chats(), before, "nothing was said")

  await composer.fill("sent by the chord")
  await composer.press("Control+Enter")
  await page.waitForURL("**/c/**", { timeout: 15_000 })
  const started = new URL(page.url()).pathname
  await page.getByText("sent by the chord").first().waitFor({ timeout: 15_000 })
  assert.equal(await composer.inputValue(), "", "the chord sent, so the field let the words go")
  const reply = await until(
    async () => {
      const replies = await page
        .locator('[data-slot="message"][data-align="start"] [data-slot="markdown"]')
        .allTextContents()
      const last = replies.at(-1)?.trim()
      return last && last.length > 0 ? last : null
    },
    20_000,
    "the reply to finish",
  )
  assert.ok(reply.length > 0, "the reply has text")
  await shot("reply")

  // The chat the first send made is a row of the list New chat was opened from.
  await page.goto(`${app}/chat`)
  await page.locator(`main ul a[href="${started}"]`).first().waitFor({ timeout: 15_000 })
  pass(`a new chat sent its message and got a ${reply.length}-character reply`)
})
