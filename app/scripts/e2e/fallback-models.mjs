// A bot's fallback models: its settings screen records them on the host, in order, takes one away,
// never offers a third, and greys the rows out while a write is on its way there.
import { app, assert, flow, mock, pass } from "./lib.mjs"

await flow("fallback-models", async ({ page, profileId, until, shot, held }) => {
  // The host's own record, which is what the screen must be writing.
  const hosted = async () => {
    const response = await fetch(`${mock}/api/plugins/gots/fallbacks`)
    return (await response.json()).fallbacks
  }
  // The picker is a dialog over the settings screen, where a row for the same model may already be
  // on show, so every pick inside it is scoped to it. Its search field is `type="search"`, which is
  // a searchbox to the accessibility tree rather than a textbox.
  const picker = page.getByRole("dialog")
  const pick = async (query, label) => {
    await picker.getByRole("searchbox", { name: "Search models" }).fill(query)
    await picker.getByRole("radio", { name: label }).first().click()
  }
  // General's Fallback providers row opens the drill-in page the chain lives on: the rows it holds,
  // and the aria-busy they wear while a write is on its way (ADR 0055).
  const row1 = page.locator('[data-fallback="1"]')
  const row2 = page.locator('[data-fallback="2"]')
  // Every fallback write the page sends, so the greying out is checked against what goes to the host
  // and not only against how the rows look.
  const writes = []
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/api/plugins/gots/fallbacks"))
      writes.push(request.url())
  })

  // A dev's mock may be holding another run's fallbacks, so start from none.
  await fetch(`${mock}/api/plugins/gots/fallbacks`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fallbacks: [] }),
  })
  assert.deepEqual(await hosted(), [])

  await page.goto(`${app}/settings/bots/${profileId}/general`)
  const row = page.locator('[data-setting="fallback_providers"]')
  await row.waitFor({ timeout: 15_000 })
  await row.click()
  await page.waitForURL(
    (url) => url.pathname === `/settings/bots/${profileId}/general/fallback_providers`,
    { timeout: 15_000 },
  )
  const add = page.getByRole("button", { name: "Add fallback" })
  await add.waitFor({ timeout: 15_000 })

  // A pick is written whole, so while it is on its way the rows are greyed out and the heading says
  // so: a second pick can't overlap the one already going out.
  const write = await held("**/api/plugins/gots/fallbacks")
  write.hold()
  await add.click()
  await pick("gpt-5-mini", "openai/gpt-5-mini")
  await row1.waitFor()
  assert.ok(await row1.isDisabled(), "the row is greyed out while saving")
  assert.ok(
    await page.getByRole("button", { name: "Remove fallback 1" }).isDisabled(),
    "so is its remove",
  )
  assert.ok(await add.isDisabled(), "and no second pick can start")
  assert.equal(await row1.getAttribute("aria-busy"), "true", "the row says a save is happening")
  await until(async () => writes.length >= 1, 5_000, "the pick's write to go out")
  assert.equal(writes.length, 1, "and only the one write went out")
  await shot("saving")
  write.release()
  await until(
    async () => (await hosted()).length === 1,
    10_000,
    "the host to record the first fallback",
  )
  await row1.getByText("openrouter/openai/gpt-5-mini").waitFor()
  assert.equal(await row1.getAttribute("aria-busy"), null, "the row is quiet once it landed")
  assert.ok(!(await add.isDisabled()), "and the rows are usable again")

  await add.click()
  await pick("claude-opus-4-1", "claude-opus-4-1")
  await until(
    async () => (await hosted()).length === 2,
    10_000,
    "the host to record the second fallback",
  )
  assert.deepEqual(await hosted(), [
    { provider: "openrouter", model: "openai/gpt-5-mini" },
    { provider: "anthropic", model: "claude-opus-4-1" },
  ])
  await row2.getByText("anthropic/claude-opus-4-1").waitFor()
  assert.equal(writes.length, 2, "and the second pick is a write of its own")
  await shot("two")
  // Two is what a bot takes: with both recorded the header's add is shut — there is no third pick to
  // make — and there is no arrow to reorder the rows.
  assert.ok(await add.isDisabled(), "at the cap there is no third pick to add")
  assert.equal(await page.getByRole("button", { name: /Move fallback/ }).count(), 0)

  await page.getByRole("button", { name: "Remove fallback 1" }).click()
  await until(
    async () => (await hosted()).length === 1,
    10_000,
    "the host to drop the one that was removed",
  )
  assert.deepEqual(await hosted(), [{ provider: "anthropic", model: "claude-opus-4-1" }])
  await shot("removed")
  pass("the host recorded two fallbacks in order, and the removal")
})
