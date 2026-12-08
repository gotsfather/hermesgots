// The bot's browser, reached from its profile: the Browser tab lists the sessions the host opened a
// browser for, a row opens the page itself, and taking the browser over holds it until it is handed
// back — the chip saying who is driving throughout.
//
// What the mock answers is a still of a page and the holder it keeps: the page's pixels are the
// browser's own to paint, so a DOM without one proves nothing about the frame, and the control is a
// round trip the screen has to make and read back. The address a row opens is the browser's own, with
// the bot on it — the only way in (ADR 0226).
import { app, assert, flow, mock, pass } from "./lib.mjs"

await flow(
  "browser",
  async ({ page, profileId, shot }) => {
    // The mock keeps the browser between runs, so this one starts with the bot driving it.
    await fetch(`${mock}/api/plugins/gots/browser/control`, {
      method: "POST",
      body: JSON.stringify({ control: "bot" }),
    })

    // The bot's profile, on its Browser tab: the sessions, newest first.
    await page.goto(`${app}/settings/bots/${profileId}/browser`)
    await page.waitForSelector("[data-browser-session]", { timeout: 20_000 })
    await shot("tab")

    // A session opens the browser page, for this bot and no other.
    await page.locator("[data-browser-session]").first().click()
    await page.waitForURL(`**/browser?bot=${profileId}`, { timeout: 20_000 })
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
    pass("a session on the tab opens the browser page, its bar naming the page")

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
