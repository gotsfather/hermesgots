// A routine's delivery is a notification and a run, never a row of a chat (ADR 0210): the host's
// ledger names the run the turn wrote, the routines section's card draws that run's bar, and the bar
// opens the run's own screen — its own transcript, read-only, under the routine's name, with the
// composer's place saying why nothing can be sent — at 390 and 1024px in both themes.
//
// This flow used to assert the other premise: a delivery published a chat record per run, drawn in
// the list wearing the routine's icon, opening the run's screen from there. The record is gone with
// the runs switch, so what a real browser is needed for survives: the run reaching the device's
// ledger, the section drawing its bar, and the run's own session read on its own screen.
import { app, assert, flow, pass, settled } from "./lib.mjs"

const ROUTINES = `${app}/routines`
const RUN_SCREEN = "/routines/run/"
const TITLE = "Morning watch"
const SAID = "The tide turns at 06:40"
/** The run's own prompt: the transcript on its screen is its session, read whole. */
const ASKED = "Watch the tide and tell me in a chat when it turns."
const NOTE = "[data-slot=routine-note]"

/** The same claims at every look: the bar in the section, then the run read-only where it leads. */
async function drive({ page, send, newChat, lastReply, until, shot }) {
  // The routine is asked for in a chat of its own: its delivery is a run of the routines section,
  // not something said in this thread.
  const chatId = await newChat({ title: "Watching the tide" })
  await send("routine message")
  await page
    .locator("[aria-label=Messages]")
    .getByText("I'll watch the tide and tell you when it turns.")
    .waitFor({ timeout: 30_000 })
  await until(
    async () => {
      const reply = await lastReply(chatId)
      return reply?.status === "done"
    },
    20_000,
    "the reply to finish",
  )

  // A run is the routines section's, whatever else the host holds. This host writes no chat record for
  // one, so this leg is a screenshot of the list and the rule is asserted where a record exists:
  // `chat.mjs` and `bot-list.mjs` seed one and prove no list draws it.
  await page.goto(`${app}/chat`)
  await page.locator('a[href^="/c/"]').first().waitFor({ timeout: 20_000 })
  await settled(page)
  await shot("chat")

  // The section reads every bot's jobs and their runs when it opens, which is how the run reaches it.
  await page.goto(ROUTINES)
  const card = page.locator("section", { hasText: TITLE }).last()
  await card.getByText(TITLE).first().waitFor({ timeout: 30_000 })
  const bar = card.locator('button[aria-label^="Succeeded, "]').last()
  await bar.waitFor({ timeout: 30_000 })
  await settled(page)
  await shot("routines")

  // A press on the bar opens the run's summary inside the card, and the panel's own icon is the one
  // way to the transcript: reading a run and reading the list are two presses, not one.
  await bar.click()
  const summary = card.locator('[data-slot="run-summary"]')
  await summary.waitFor({ timeout: 20_000 })
  assert.match(
    await summary.innerText(),
    /Succeeded/,
    "the bar opens the run's summary where the bars are, not the run itself",
  )
  assert.equal(
    new URL(page.url()).pathname,
    "/routines",
    "and the screen stays where the reader was",
  )
  // The panel opens under the bars, at the card's foot: a shot of the screen is a shot of the panel
  // only once the card is brought to where the reader can see it.
  await summary.scrollIntoViewIfNeeded()
  await shot("summary")

  await summary.getByLabel("Open the run").click()
  await until(
    async () => new URL(page.url()).pathname.startsWith(RUN_SCREEN),
    20_000,
    "the run's own screen",
  )
  const header = page.locator("header").filter({ hasText: TITLE })
  await header.getByText(TITLE, { exact: true }).first().waitFor({ timeout: 20_000 })
  assert.match(
    await header.innerText(),
    /Ran \w{3} \d{1,2}/,
    "the bar says when the run ran, off the ledger's own clock",
  )
  const screen = page.locator("[aria-label='Run transcript']")
  await screen.getByText(SAID, { exact: false }).first().waitFor({ timeout: 20_000 })
  assert.ok(
    (await screen.innerText()).includes(ASKED),
    "the run's own session is what was read, its prompt as well as its answer",
  )
  assert.equal(
    await page.getByRole("textbox").count(),
    0,
    "a run's screen carries no composer",
  )
  assert.match(
    await page.locator(NOTE).innerText(),
    /won't take a reply/i,
    "and the composer's place says why nothing can be sent",
  )
  await shot("run")

  // The way back is the section this screen was pushed from.
  await page.getByRole("button", { name: /^Back to routines/ }).click()
  await until(async () => new URL(page.url()).pathname === "/routines", 10_000, "the routines section")
  assert.equal(
    await page.locator(`[aria-label='Run transcript']`).count(),
    0,
    "and the run's screen is what was left",
  )
  await shot("back")
}

for (const { width, dark } of [
  { width: 390, dark: false },
  { width: 390, dark: true },
  { width: 1024, dark: false },
  { width: 1024, dark: true },
]) {
  await flow(`routine-run-${width}-${dark ? "dark" : "light"}`, drive, {
    viewport: { width, height: width === 390 ? 844 : 768 },
    dark,
  })
}

pass("a routine's run drawn in its section and opened read-only with no composer")
