// A Visit a place mission end to end on the mock plugin: the brief, the Scope Gate, reading, and the
// guide delivered as an overview with a door to each part, then See, Eat and Stay as rows that open
// their detail, each part's map and the areas compared side by side. At phone, tablet and laptop
// widths, light and dark, with no errors in the console. The map's tiles are a stand-in, since the
// basemap's server is not the mock's.
import { app, assert, environmentNoise, flow, pass } from "./lib.mjs"

const TILE = (dark) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="${dark ? "#2b2d31" : "#eef0ea"}"/><path d="M0 128H256M128 0V256" stroke="${dark ? "#3a3d42" : "#dde1d6"}" stroke-width="2"/></svg>`

const errors = []
for (const { width, height, look } of [
  { width: 390, height: 844, look: "phone" },
  { width: 820, height: 1180, look: "tablet" },
  { width: 1440, height: 900, look: "laptop" },
]) {
  for (const dark of [false, true]) {
    const tone = dark ? "dark" : "light"
    await flow(
      `visit-${look}-${tone}`,
      async ({ page, shot }) => {
        page.on("pageerror", (error) => errors.push(`${look}: ${error.message}`))
        page.on("console", (message) => {
          if (
            message.type() === "error" &&
            !environmentNoise(message.text()) &&
            // The container's proxy refuses the hosts a stand-in can't answer; not the app's error.
            !message.text().includes("ERR_TUNNEL_CONNECTION_FAILED")
          )
            errors.push(`${look}: ${message.text()}`)
        })
        await page.route(/server\.arcgisonline\.com/, (route) =>
          route.fulfill({ contentType: "image/svg+xml", body: TILE(dark) }),
        )
        await page.goto(`${app}/research`)
        await page.getByText("How transformers work").first().waitFor({ timeout: 15_000 })
        if (width >= 1280) await page.getByRole("button", { name: "New research" }).click()
        await page.getByRole("radio", { name: /Visit a place/ }).click()
        await page.getByRole("textbox").first().fill("A week in Hurghada, halal food")
        await page.getByRole("button", { name: "Start" }).click()
        await page.waitForURL("**/research/r_*", { timeout: 15_000 })
        const proceed = page.getByRole("button", { name: "Continue" })
        await proceed.waitFor({ timeout: 15_000 })
        await proceed.click()
        const approve = page.getByRole("button", { name: "Approve and start research" })
        await approve.waitFor({ timeout: 15_000 })
        await approve.click()

        const parts = page.getByRole("group", { name: "Parts of the guide" })
        await parts.waitFor({ timeout: 60_000 })
        await page.locator('[data-door="stay"]').waitFor({ timeout: 60_000 })
        // Delivered once the stage strip ("2 of 3") has gone from the mission.
        await page.waitForFunction(() => !/\b\d of 3\b/.test(document.body.innerText), null, {
          timeout: 120_000,
        })
        await page.waitForTimeout(800)
        await shot("1-overview")
        await page.locator("[data-door]").first().scrollIntoViewIfNeeded()
        await page.waitForTimeout(300)
        await shot("2-overview-doors")

        await parts.getByRole("button", { name: "See" }).click()
        await page.locator("[data-visit-map]").first().waitFor({ timeout: 10_000 })
        await page.waitForTimeout(1200)
        await shot("3-see")
        await page.locator('[data-place="v1"]').scrollIntoViewIfNeeded()
        await page.waitForTimeout(300)
        await shot("4-see-rows")
        await page.locator('[data-place="v4"] button').click()
        await page.locator('[data-detail="v4"]').waitFor({ timeout: 5_000 })
        await page.waitForTimeout(700)
        await shot("5-place-detail")
        await page.keyboard.press("Escape")
        await page.waitForTimeout(500)

        await parts.getByRole("button", { name: "Eat" }).click()
        await page.locator('[data-venue="w1"]').waitFor({ timeout: 10_000 })
        await page.waitForTimeout(1200)
        await shot("6-eat")
        await page.locator('[data-venue="w1"]').scrollIntoViewIfNeeded()
        await page.waitForTimeout(300)
        await shot("7-eat-rows")

        await parts.getByRole("button", { name: "Stay" }).click()
        await page.locator('[data-area="a1"]').waitFor({ timeout: 10_000 })
        await page.waitForTimeout(1200)
        await shot("8-stay")
        await page.locator('[data-stay="h1"]').scrollIntoViewIfNeeded()
        await page.waitForTimeout(300)
        await shot("9-stay-hotels")
        await page.locator('[data-stay="h1"] button').click()
        await page.locator('[data-detail="h1"]').waitFor({ timeout: 5_000 })
        await page.waitForTimeout(700)
        await shot("10-hotel-detail")
        assert.match(await page.locator('[data-detail="h1"]').innerText(), /From about \$140/)
      },
      { viewport: { width, height }, dark },
    )
  }
}
assert.deepEqual(errors, [], "no errors in the console")
pass("a visit guide reads as an overview, then See, Eat and Stay as rows that open their detail")
