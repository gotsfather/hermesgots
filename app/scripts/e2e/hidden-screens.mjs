// Developer's **Hide Chat, Projects and Code**: one switch takes the app's three list screens away —
// their sidebar rows, their addresses and every way back that would land one. Turned on from the
// Developer page, a visit to /chat, /projects or /code lands Home, the sidebar draws no row of them,
// and a chat's way back names the tree. At 390 and 1024px, light and dark.
import { app, assert, flow, pass } from "./lib.mjs"

for (const [width, dark] of [
  [390, false],
  [1024, true],
]) {
  await flow(
    `hidden-screens-${width}${dark ? "-dark" : ""}`,
    async ({ page, seed, shot, until }) => {
      // A chat of the bot's, so a chat screen has something to draw and a way back to name.
      await seed([{ id: "hidden-chat", title: "A kept chat" }])
      // Developer's own page, where the switch stands.
      await page.evaluate(async () => {
        const { saveSettings } = await import("/src/lib/db.ts")
        await saveSettings({ developer: true })
      })
      await page.goto(`${app}/settings/developer`)
      const toggle = page.getByRole("switch", { name: "Hide Chat, Projects and Code" })
      await toggle.waitFor({ timeout: 15_000 })
      assert.equal(
        await toggle.getAttribute("aria-checked"),
        "false",
        "off until this device turns it on",
      )
      await shot("1-off")

      await toggle.click()
      await until(
        async () => (await toggle.getAttribute("aria-checked")) === "true",
        10_000,
        "the switch to read on",
      )
      await shot("2-on")

      // The three addresses land Home, one replace each, and Home draws its tree (or, at the split
      // width, the item lane it keeps beside it).
      const tree = page.locator('[data-slot="home-agents"], [data-slot="home-pane-empty"]').first()
      for (const path of ["/chat", "/projects", "/code"]) {
        await page.goto(`${app}${path}`)
        await page.waitForURL((url) => url.pathname === "/", { timeout: 10_000 })
        await tree.waitFor({ timeout: 15_000 })
      }
      pass(`${width}: the three list screens' addresses land Home`)
      await shot("3-home")

      // The sidebar draws Home and no list screen's row (the drawer is closed on a phone).
      if (width >= 1024) {
        const sidebar = page.getByRole("navigation", { name: "Main" })
        for (const name of ["Chat", "Projects", "Code"])
          assert.equal(
            await sidebar.getByRole("link", { name, exact: true }).count(),
            0,
            `no ${name} row`,
          )
      }

      // A chat's way back names the tree it lands on, and the screen is whole: its bar and the
      // composer under the thread.
      await page.goto(`${app}/c/hidden-chat`)
      const back = page.getByRole("button", { name: "Back to Home" })
      await back.waitFor({ timeout: 15_000 })
      await page.getByRole("textbox").last().waitFor({ timeout: 15_000 })
      await shot("4-chat")
      await back.click()
      await page.waitForURL((url) => url.pathname === "/", { timeout: 10_000 })
      await tree.waitFor({ timeout: 15_000 })
      pass(`${width}: a chat's way back is the tree`)
    },
    { viewport: { width, height: width < 768 ? 844 : 900 }, dark },
  )
}
