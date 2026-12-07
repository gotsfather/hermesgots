// The bot's browser on a phone: the Browser row opens the screen, the screen draws the page its host
// hands it as a frame, and taking the browser over holds it until it is handed back — the chip saying
// who is driving throughout.
//
// What the mock answers is a still of a page and the holder it keeps: the page's pixels are the
// browser's own to paint, so a DOM without one proves nothing about the frame, and the control is a
// round trip the screen has to make and read back.
import { app, assert, flow, mock, pass } from "./lib.mjs"

await flow(
  "browser",
  async ({ page, shot }) => {
    // The mock keeps the browser between runs, so this one starts with the bot driving it.
    await fetch(`${mock}/api/plugins/gots/browser/control`, {
      method: "POST",
      body: JSON.stringify({ control: "bot" }),
    })

    // The screen, opened at its own address: the sidebar's row to it, and its place among the
    // others, are `test-main-navigation.tsx` and `test-sidebar-edit.tsx`'s.
    await page.goto(`${app}/browser`)

    // The page the bot is on, drawn from the frame the host serves.
    await page.waitForSelector("img[src*='/browser/frame']", { timeout: 20_000 })
    await page.waitForFunction(() => document.body.textContent.includes("Bot is in control"), null, {
      timeout: 20_000,
    })
    assert.equal(
      await page.locator("header").getByText("Example Domain").count(),
      1,
      "the bar names the page the bot is on",
    )
    await shot("phone")
    pass("the screen draws the page the bot is on, its bar naming it")

    // Taking over holds it, and handing back gives it up: the chip follows both.
    await page.getByRole("button", { name: "Take over" }).click()
    await page.waitForFunction(() => document.body.textContent.includes("You have control"))
    await shot("held")
    await page.getByRole("button", { name: "Hand back" }).click()
    await page.waitForFunction(() => document.body.textContent.includes("Bot is in control"))
    pass("taking over holds the browser until it is handed back")
  },
  { viewport: { width: 390, height: 844 }, touch: true },
)
