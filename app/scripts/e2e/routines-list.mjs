// The routines screen's folds, as geometry (ADR 0019): two folded bots' headings stand 8px apart, so
// a screen of eight folded bots reads as one compact list rather than a handful of lines spread over
// an empty page, while a section left open keeps its air — 12px inside its own box under its last
// card — so its cards never run into the next bot's heading. The heading keeps the 44px press target
// either way. A DOM without layout cannot measure any of this, so both widths are walked.
import { app, addBot, assert, flow, pass, settled } from "./lib.mjs"

const HEADING = "section[aria-label] h2 button"
const SECTION = "section[aria-label]"
const CARD = '[data-slot="card"]'
/** The mock's one routine whose name and schedule outrun a card at every width. */
const LONG_NAME = "Rotate the deploy logs and file the weekly report"

/** The gap between one box's bottom and the next box's top, rounded to the pixel. */
const gapBetween = (above, below) => Math.round(below.y - (above.y + above.height))

async function drive({ page, until, shot }) {
  for (const name of ["Aurora", "Bramble"]) await addBot(page, { name, messages: [] })
  await page.goto(`${app}/routines`)
  await until(async () => (await page.locator(CARD).count()) > 0, 30_000, "the routines screen")

  // A bot's routines stand side by side once the screen is wide enough: one column on a phone and
  // two from a tablet up. The card's own y says which row it is in.
  const width = page.viewportSize()?.width ?? 0
  const columns = width >= 1024 ? 2 : 1
  const rows = await page
    .locator(CARD)
    .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().y)))
  const firstRow = rows.filter((y) => y === rows[0]).length
  assert.equal(
    firstRow,
    Math.min(columns, rows.length),
    `at ${width}px a bot's first row holds ${columns} of its routines`,
  )
  await shot("grid")

  // A long name and a long schedule are one line each, cut with an ellipsis rather than wrapped: a
  // card keeps the same height whatever a routine is called, and a reader never sees a title two
  // lines tall shoving the bars down. A day of six evenly spaced times reads as its interval.
  const longCard = page.locator(`[aria-label="${LONG_NAME}"]`).first()
  await longCard.waitFor({ timeout: 20_000 })
  for (const [what, holder, selector] of [
    ["title", longCard, "h3"],
    ["schedule", page.locator('[aria-label="Audit sweep"]').first(), "h3 + p"],
  ]) {
    const line = await holder.locator(selector).evaluate((el) => {
      const style = getComputedStyle(el)
      return {
        lines: el.getBoundingClientRect().height / parseFloat(style.lineHeight),
        clipped: el.scrollWidth > el.clientWidth,
        ellipsis: style.textOverflow === "ellipsis",
      }
    })
    assert.ok(
      line.lines <= 1.05,
      `the ${what} stands on one line (${line.lines.toFixed(2)} lines at ${width}px)`,
    )
    assert.ok(line.clipped, `the ${what} overruns its box, so the words are cut to fit`)
    assert.ok(line.ellipsis, `and the ${what} is cut with an ellipsis`)
  }
  const words = await longCard.innerText()
  assert.match(words, /Every 4 hours/, "six evenly spaced times in a day read as their interval")
  assert.doesNotMatch(words, /AM|PM/, "and not as a row of clocks")

  // A working day of evenly spaced hours reads as its interval too, and names the window it keeps,
  // since an interval alone would claim the runs the quiet hours do not make.
  const daylight = page.locator('[aria-label="Daylight sweep"]').first()
  await daylight.waitFor({ timeout: 20_000 })
  assert.match(
    await daylight.innerText(),
    /Every 2 hours from 7:00 AM to 5:00 PM/,
    "an evenly spaced working day reads as its interval and the window it keeps",
  )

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

  // The agenda, from the view menu the bar carries: a row says whose routine it is and what state
  // that time is in, in words and its own ink, with no dot beside it — and the drawing is remembered,
  // so a reload comes back to it.
  await page.locator('[aria-label="View: list"]').click()
  await page.getByRole("menuitemradio", { name: "Agenda" }).click()
  await page.getByText("Today", { exact: true }).first().waitFor({ timeout: 20_000 })
  await settled(page)
  await shot("agenda")
  const row = page.locator("[data-agenda-day] button").first()
  assert.equal(
    await row.locator('[aria-hidden="true"]').count(),
    0,
    "no dot stands beside an agenda row",
  )
  assert.match(
    await row.innerText(),
    /(Scheduled|Succeeded|Failed|Running|Unknown outcome|Not recorded)/,
    "the row's second line names the state that time is in",
  )
  await page.reload()
  await page.getByText("Today", { exact: true }).first().waitFor({ timeout: 20_000 })
  assert.equal(
    await page.locator('[aria-label="View: agenda"]').count(),
    1,
    "and the device comes back to the drawing it left",
  )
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
