// The routines screen's folds, as geometry (ADR 0019): two folded bots' headings stand 8px apart, so
// a screen of eight folded bots reads as one compact list rather than a handful of lines spread over
// an empty page, while a section left open keeps its air — 12px inside its own box under its last
// card — so its cards never run into the next bot's heading. The heading keeps the 44px press target
// either way. A DOM without layout cannot measure any of this, so both widths are walked.
import { app, addBot, assert, flow, pass, settled } from "./lib.mjs"

const HEADING = "section[aria-label] h2 button"
const SECTION = "section[aria-label]"
const CARD = '[data-slot="card"]'

/** The gap between one box's bottom and the next box's top, rounded to the pixel. */
const gapBetween = (above, below) => Math.round(below.y - (above.y + above.height))

async function drive({ page, until, shot }) {
  for (const name of ["Aurora", "Bramble"]) await addBot(page, { name, messages: [] })
  await page.goto(`${app}/routines`)
  await until(async () => (await page.locator(CARD).count()) > 0, 30_000, "the routines screen")

  // Every bot folded, through its own heading, as a reader does it.
  const headings = page.locator(HEADING)
  const bots = await headings.count()
  assert.ok(bots >= 3, `a heading per bot (${bots})`)
  for (let index = 0; index < bots; index++) await headings.nth(index).click()
  await until(async () => (await page.locator(CARD).count()) === 0, 10_000, "every section folded")
  await settled(page)
  await shot("folded")

  // Folded headings sit close: one 44px row, then 8px, then the next row.
  const folded = []
  for (let index = 0; index < bots; index++) folded.push(await page.locator(SECTION).nth(index).boundingBox())
  for (let index = 1; index < folded.length; index++) {
    const gap = gapBetween(folded[index - 1], folded[index])
    assert.equal(gap, 8, `two folded headings stand 8px apart, not ${gap}px`)
  }

  // The heading's own press target is unchanged by the tightening.
  const trigger = await page.locator(HEADING).first().boundingBox()
  assert.equal(Math.round(trigger.height), 44, `the fold's target is 44px tall (${trigger.height})`)

  // One bot opened again: its last card keeps 12px of air inside the section, and the 8px gap
  // follows, so the next heading stands 20px under the card.
  await page.locator(HEADING).first().click()
  await until(async () => (await page.locator(CARD).count()) > 0, 10_000, "the section opened")
  await settled(page)
  await shot("one-open")
  const open = await page.locator(SECTION).first().boundingBox()
  const card = await page.locator(SECTION).first().locator(CARD).last().boundingBox()
  const below = await page.locator(SECTION).nth(1).boundingBox()
  const tail = Math.round(open.y + open.height - (card.y + card.height))
  assert.equal(tail, 12, `an open section keeps 12px under its last card (${tail}px)`)
  assert.equal(gapBetween(open, below), 8, "and the 8px gap still follows it")
}

for (const { width, dark } of [
  { width: 390, dark: false },
  { width: 390, dark: true },
  { width: 1024, dark: false },
  { width: 1024, dark: true },
]) {
  await flow(`routines-list-${width}-${dark ? "dark" : "light"}`, drive, {
    viewport: { width, height: width === 390 ? 844 : 900 },
    dark,
  })
}

pass("the routines screen's folded bots sit 8px apart, and an open one keeps its air")
