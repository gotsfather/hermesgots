// Projects, a project, Code, a bot's routines, a chat and a coding session load their data at phone
// and tablet widths, in light and dark mode, with no errors in the console; the session's bar reads
// from the left — its bot's picture where it stands alone, none beside Code's list, the title over
// its repositories and the actions on the row's right edge.
import {
  app,
  assert,
  assertOneLine,
  environmentNoise,
  flow,
  leftAligned,
  pass,
  readHeader,
  runId,
  settled,
} from "./lib.mjs"

const SESSION_TITLE =
  "Give a coding session's screen the left-aligned bar it reads, with every repository named"
const BRANCH = "hermes/sunny-biscuit-03af"

const errors = []
for (const width of [390, 1024]) {
  for (const dark of [false, true]) {
    const look = `${width}${dark ? "-dark" : ""}`
    await flow(
      `screens-${look}`,
      async ({ page, profileId, send, seed, lastReply, until, shot }) => {
        page.on("pageerror", (error) => errors.push(`${look}: ${error.message}`))
        page.on("console", (message) => {
          if (message.type() === "error" && !environmentNoise(message.text()))
            errors.push(`${look}: ${message.text()}`)
        })
        await page.goto(`${app}/projects`)
        await page.getByText("Smart Home", { exact: true }).first().waitFor({ timeout: 15_000 })
        await shot("projects")
        await page.goto(`${app}/projects/${profileId}/p_1a2b3c4d`)
        await page.getByRole("tab", { name: "Pull requests" }).waitFor({ timeout: 15_000 })
        await shot("project")
        await page.goto(`${app}/code`)
        await page.getByRole("button", { name: "New session" }).first().waitFor({ timeout: 15_000 })
        await shot("code")
        // A bot's routines are the bot's own screen: its list's control opens it, at both widths. The
        // control is the link it is, not a button wearing a link's clothes. Under the app's front door a
        // bot's address lands the Chat list, which draws no bot's list; the list with the control is
        // Bot Chat v1's, so this leg turns that layout on for the bot it is about, then turns it back.
        await page.evaluate(async () => {
          const { saveSettings } = await import("/src/lib/db.ts")
          await saveSettings({ botChatV1: true })
        })
        await page.goto(`${app}/b/${profileId}`)
        await page.getByRole("link", { name: "Routines" }).first().waitFor({ timeout: 15_000 })
        await shot("bot-chats")
        await page.getByRole("link", { name: "Routines" }).first().click()
        await page.waitForURL(`**/b/${profileId}/routines`, { timeout: 15_000 })
        await page.getByText("Inbox triage").first().waitFor({ timeout: 15_000 })
        await shot("routines")
        // Back to the front door: the session below is drawn beside Code's list, as every chat is.
        await page.evaluate(async () => {
          const { saveSettings } = await import("/src/lib/db.ts")
          await saveSettings({ botChatV1: false })
        })

        // Nothing is sent from it — the host's workspace answer would replace the worktree seeded here.
        const sessionId = `e2e-header-${runId()}`
        await seed([
          {
            id: sessionId,
            hermesSessionId: sessionId,
            title: SESSION_TITLE,
            projectId: "p_1a2b3c4d",
            mode: "auto",
            worktree: {
              branch: BRANCH,
              instructions: "",
              repos: [
                { name: "mock-user/gots", branch: BRANCH },
                { name: "mock-user/gots-app", branch: BRANCH },
                { name: "mock-user/docs", branch: BRANCH },
                { name: "mock-user/website", branch: BRANCH },
              ],
            },
          },
        ])
        await page.evaluate(async (id) => {
          const { db } = await import("/src/lib/db.ts")
          await db.messages.put({
            id: `${id}-opening`,
            conversationId: id,
            role: "user",
            content: "Ship the header",
            status: "done",
            createdAt: Date.now() - 900,
          })
        }, sessionId)
        await page.goto(`${app}/c/${sessionId}`)
        // The app shell's own header is in the page too, so the session's is the one with its title.
        const header = page.locator("header").filter({ hasText: SESSION_TITLE })
        const title = header.getByText(SESSION_TITLE, { exact: true })
        await title.waitFor({ timeout: 15_000 })
        await settled(page)
        await shot("session")

        // The owner the repositories share said once, the first name, and the rest counted: one line at
        // every width, since the count is decided before the line is drawn (`repoLine`). The session's
        // line is its repositories alone — no bot's name rides it (G4).
        const line = "gots +3 more"
        const subtitle = header.getByText(/^gots \+3 more$/)
        await subtitle.first().waitFor({ timeout: 5_000 })
        assert.equal(
          (await subtitle.first().innerText()).trim(),
          line,
          `the session's line names its repositories at ${look}`,
        )
        assert.ok(
          !(await header.innerText()).includes(BRANCH),
          `the branch is not in the session's header at ${look}`,
        )
        await assertOneLine(title, `the session's title at ${look}`)
        await assertOneLine(subtitle.first(), `the session's line at ${look}`)

        const boxes = await readHeader(header.locator('[data-slot="header-row"]'))
        assert.ok(
          boxes.scroll > boxes.client,
          `the session's title truncates at ${look} (${boxes.scroll}px of ${boxes.client}px)`,
        )
        // The count is decided before the line is drawn, so the whole line — its +N with it — fits.
        assert.ok(
          boxes.lineScroll <= boxes.lineClient + 1,
          `the session's line fits at ${look} (${boxes.lineScroll}px of ${boxes.lineClient}px)`,
        )
        leftAligned(boxes, look)
        // The picture is drawn exactly where nothing stands beside the bar, and nowhere else. The
        // list beside a session is Code's, so whether it is on screen is read off the page rather
        // than guessed from a width: the shell's own lane is its tell.
        const beside = (await page.locator('[data-slot="list-lane"]').count()) > 0
        assert.equal(
          await header.locator('[role="img"]').count(),
          beside ? 0 : 1,
          beside
            ? `the session's bar draws no picture beside Code's list at ${look}`
            : `the session's bar draws its bot's picture where no list stands beside it at ${look}`,
        )

        await page.goto(`${app}/new-chat`)
        await send("hello")
        await page.waitForURL("**/c/**", { timeout: 15_000 })
        const chatId = new URL(page.url()).pathname.split("/").at(-1)
        await until(
          async () => (await lastReply(chatId))?.status === "done",
          20_000,
          "the reply to finish",
        )
        await shot("chat")
        // The width's own boundaries, inside this pass: at 768px the bar stands alone as it does on a
        // phone, and at 1280px Code's list stands beside the session — and the same left-aligned
        // gates and the same picture rule hold in each. The line is the same count at every width
        // (`repoLine`), so the width's own claim here is the arrangement and the fit.
        if (width === 1024) {
          for (const [at, expected] of [
            [768, line],
            [1280, line],
          ]) {
            await page.setViewportSize({ width: at, height: at === 768 ? 768 : 900 })
            await page.goto(`${app}/c/${sessionId}`)
            const laptop = page.locator("header").filter({ hasText: SESSION_TITLE })
            const laptopLine = laptop.getByText(/^gots \+3 more$/)
            await laptopLine.first().waitFor({ timeout: 15_000 })
            assert.equal(
              (await laptopLine.first().innerText()).trim(),
              expected,
              `the session's line names its repositories at ${at}px (${look})`,
            )
            const beside = (await page.locator('[data-slot="list-lane"]').count()) > 0
            assert.equal(
              await laptop.locator('[role="img"]').count(),
              beside ? 0 : 1,
              beside
                ? `the session's bar draws no picture beside Code's list at ${at}px (${look})`
                : `the session's bar draws its bot's picture where no list stands beside it at ${at}px (${look})`,
            )
            const boxes = await readHeader(laptop.locator('[data-slot="header-row"]'))
            leftAligned(boxes, `${at}px in ${look}`)
          }
        }
        pass(
          `Projects, a project, Code, a bot's routines, a chat and a session's left-aligned bar load at ${look}`,
        )
      },
      { viewport: { width, height: width < 768 ? 844 : 768 }, dark },
    )
  }
}
// A failed fetch the browser logs on its own (a 404 with no CORS headers) isn't the app's error.
const real = errors.filter((e) => !/Failed to load resource|CORS policy/.test(e))
assert.deepEqual(real, [], "no errors in the console")
pass("no errors in the console")
