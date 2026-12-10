import { app, assert, flow, markOffsetIn, pass, rowsStandApart, rung, settled } from "./lib.mjs"

/**
 * A bot's **Side Chat List** (ADR 0161): a bot's other chats at their own address, ordered by when
 * each chat last moved at all, a routine's run left to the routines page, every row opening in the
 * pane beside the list at 1280px with the bot's face drawn once, and the bot's **Main** above its side
 * chats as the chat the item lane holds — never a row of the list itself. From a phone a row opens one
 * step above the list, and its way back lands it again.
 *
 * The clocks are written here rather than left to the seed's "now", because the order is the claim:
 * the chat the reader wrote in last is the list's top row, and the chat the bot answered two minutes
 * ago sits below it. A run an older plugin published is written with them to prove it is no row of
 * this list (ADR 0210).
 *
 * These are Bot Chat v1's screens (ADR 0182): its Developer switch is on for this flow, because the
 * app's default draws one Chat list and no bot's list at all. Under v1 a bot opens on its Main, and
 * this list is where its other chats stand.
 */
const LANE = '[data-slot="list-lane"]'
const ITEM = '[data-slot="item-lane"]'
const rowsIn = (scope) => `${scope} ul a[href^="/c/"]`
const FACES = '[data-slot="header-row"] [role="img"]'
/** Main's own row, above the side chats at the split width and outside the list's `<ul>`. */
const MAIN_ROW = '[data-slot="main-row"] a[href^="/c/"]'
/** The bot's row in the phone's drawer: the only link to a bot's address a screen draws. */
const DRAWER_BOT_ROW = (id) => `a[href="/b/${id}"]`

const MAIN = "e2e-main"
const ANSWERED = "e2e-answered"
const SPOKEN = "e2e-spoken"
const RUN = "e2e-run"
const ROOM = "e2e-room"

await flow(
  "bot-list",
  async ({ page, profileId, shot, until }) => {
    const here = () => new URL(page.url()).pathname
    const list = `/b/${profileId}/sidechats`
    const rows = (scope = LANE) =>
      page.evaluate(
        (selector) =>
          [...document.querySelectorAll(selector)].map((row) => row.getAttribute("href") ?? ""),
        rowsIn(scope),
      )
    // The mock keeps what earlier runs left in it, so a list holds rows this flow never wrote: the
    // order is read over the three it did.
    // The list's own rows, apart from Main's row above them: the group the shared list body draws.
    const sideRows = () =>
      page.evaluate(
        (selector) =>
          [...document.querySelectorAll(`${selector} a[href^="/c/"]`)].map(
            (row) => row.getAttribute("href") ?? "",
          ),
        '[data-slot="chat-rows"]',
      )
    const written = [`/c/${SPOKEN}`, `/c/${ANSWERED}`, `/c/${ROOM}`]
    const mine = async (scope = LANE) => (await rows(scope)).filter((href) => written.includes(href))
    const laneOpen = () => page.evaluate((selector) => Boolean(document.querySelector(selector)), LANE)
    const itemPane = () =>
      page.evaluate(
        (selector) => Boolean(document.querySelector(`${selector} [data-slot="chat-pane"]`)),
        ITEM,
      )
    const faces = () => page.evaluate((selector) => document.querySelectorAll(selector).length, FACES)
    const widthOf = (selector) =>
      page.evaluate((one) => {
        const node = document.querySelector(one)
        return node ? Math.round(node.getBoundingClientRect().width) : null
      }, selector)
    const heightOf = (selector) =>
      page.evaluate((one) => {
        const row = document.querySelector(one)
        return row ? Math.round(row.getBoundingClientRect().height) : null
      }, selector)
    // The docked sidebar and the drawer draw this one row, so this one rule asks both.
    const assertPictureCentred = async (selector, where) => {
      const offset = await markOffsetIn(page, selector)
      assert.ok(
        Math.abs(offset) <= 0.5,
        `the bot's picture sits on the row's centre line, ${where} (${offset}px off)`,
      )
    }
    const press = async (selector) => {
      await page.locator(selector).first().click()
      await settled(page)
    }

    // A Main the plugin publishes, four rows of the bot's, and a record an older plugin published for
    // a routine's run at 3 minutes: a chat answered 2 minutes ago, a room 6 minutes ago and a chat the
    // reader wrote in 30 seconds ago that was answered 10 minutes ago, with the run no row at all.
    await page.evaluate(
      async ({ profileId, MAIN, ANSWERED, SPOKEN, RUN, ROOM }) => {
        const { db } = await import("/src/lib/db.ts")
        const now = Date.now()
        const min = 60_000
        const chat = (id, title, updatedAt, patch = {}) => ({
          id,
          profileId,
          title,
          titleEdited: true,
          hermesSessionId: `gots-${id}`,
          createdAt: now - 60 * min,
          updatedAt,
          changedAt: updatedAt,
          ...patch,
        })
        await db.conversations.bulkPut([
          chat(MAIN, "Bot Chat", now - 30 * min, { main: true }),
          chat(ANSWERED, "Answered two minutes ago", now - 2 * min),
          chat(SPOKEN, "Spoken in half a minute ago", now - 0.5 * min),
          chat(RUN, "Morning watch", now - 3 * min, {
            routine: true,
            line: "The tide turns at 06:40.",
          }),
          chat(ROOM, "Standup", now - 6 * min, {
            room: { id: ROOM, members: [{ profile: "default" }] },
          }),
        ])
        await db.messages.bulkPut([
          {
            id: `${ANSWERED}-said`,
            conversationId: ANSWERED,
            role: "assistant",
            content: "Two minutes ago, in so many words.",
            status: "done",
            createdAt: now - 2 * min,
          },
          {
            id: `${SPOKEN}-said`,
            conversationId: SPOKEN,
            role: "assistant",
            content: "The bot's last word here.",
            status: "done",
            createdAt: now - 10 * min,
          },
          {
            id: `${SPOKEN}-typed`,
            conversationId: SPOKEN,
            role: "user",
            content: "and one more thing please",
            status: "done",
            createdAt: now - 0.5 * min,
          },
        ])
      },
      { profileId, MAIN, ANSWERED, SPOKEN, RUN, ROOM },
    )

    // Bot Chat v1 is the layout whose screens these are.
    await page.evaluate(async () => {
      const { saveSettings } = await import("/src/lib/db.ts")
      await saveSettings({ botChatV1: true })
    })
    // The list at its own address, at the app's only entry: the lane holds it and Main stands beside
    // it in the item lane.
    await page.goto(`${app}${list}`)
    await page.waitForURL(`**${list}`, { timeout: 20_000 })
    await until(async () => (await mine()).length === 3, 20_000, "the three rows this flow wrote")
    assert.equal(await rung(page), 0, "and it stands at the app's only entry")
    assert.deepEqual(
      await mine(),
      written,
      "the list is ordered by when each chat last moved at all: the chat the reader wrote in last is first",
    )
    assert.equal(
      (await sideRows()).includes(`/c/${RUN}`),
      false,
      "a routine's run is no row of the Side Chat List: its screen is the routines page",
    )
    assert.equal(
      (await sideRows()).includes(`/c/${MAIN}`),
      false,
      "and Main is the chat the list stands beside, never one of the list's own rows",
    )
    assert.equal(
      await page.evaluate(
        (selector) => document.querySelector(selector)?.getAttribute("href"),
        MAIN_ROW,
      ),
      `/c/${MAIN}`,
      "Main's own row stands above the side chats",
    )
    const line = await page.evaluate(
      (selector) => document.querySelector(`${selector} [data-slot="row-line"]`)?.textContent ?? "",
      `${LANE} ul a[href="/c/${SPOKEN}"]`,
    )
    assert.match(line, /The bot's last word here/, "a row the reader spoke in keeps the bot's words")
    assert.ok((await rowsStandApart(page, "chat list", '[data-slot="chat-rows"]')) > 0, "the chat list's rows, measured")
    await shot("list")
    pass("the Side Chat List draws a bot's chats and rooms, ordered by when each last moved")

    // The lane is the one width every list of the app keeps, and Main is drawn beside it.
    assert.ok(await laneOpen(), "the list keeps its lane")
    assert.equal(await widthOf(LANE), 412, "at the 412px lane every list of the app keeps")

    // A bot's own chat opens in the pane beside the list, which keeps its lane and its mark.
    await press(`${LANE} ul a[href="/c/${ANSWERED}"]`)
    await page.waitForURL(`**/c/${ANSWERED}`, { timeout: 20_000 })
    await until(itemPane, 20_000, "the chat in the pane beside the list")
    assert.ok(await laneOpen(), "the list keeps its lane")
    assert.equal(
      await page.evaluate(
        (selector) => document.querySelector(selector)?.getAttribute("href"),
        `${LANE} ul a[aria-current="page"]`,
      ),
      `/c/${ANSWERED}`,
      "with the chat's row marked as the one open beside it",
    )
    assert.equal(await faces(), 1, "and the bot's face drawn once on the screen, in the list's bar")
    await shot("chat")
    pass("a row opens in the second pane, and the bot's face is drawn once")

    // A room's row is a row of the list too: it opens beside it rather than over the whole screen.
    await press(`${LANE} ul a[href="/c/${ROOM}"]`)
    await page.waitForURL(`**/c/${ROOM}`, { timeout: 20_000 })
    await until(itemPane, 20_000, "the room in the pane beside the list")
    assert.ok(await laneOpen(), "the list stays beside a room as well")
    assert.equal(here(), `/c/${ROOM}`, "and the room is what the pane holds")
    await shot("room")
    pass("a room's row opens in the second pane, the list still beside it")

    // Main's row takes the pane back: the list's own press replaces the chat it holds with the bot's
    // Main, and the lane stays where it is.
    await press(MAIN_ROW)
    await page.waitForURL(`**/c/${MAIN}`, { timeout: 20_000 })
    await until(itemPane, 20_000, "Main in the pane beside the list")
    assert.ok(await laneOpen(), "the list keeps its lane beside Main")
    assert.equal(
      await page.evaluate(
        (selector) => document.querySelector(`${selector} a[aria-current="page"]`)?.getAttribute("href"),
        '[data-slot="main-row"]',
      ),
      `/c/${MAIN}`,
      "with Main's own row the one marked as what the pane holds",
    )
    assert.equal(
      await page.evaluate(
        (selector) => document.querySelectorAll(`${selector} a[aria-current]`).length,
        '[data-slot="chat-rows"]',
      ),
      0,
      "and no side chat's row marked, since Main is the chat beside the list",
    )
    await shot("main")
    pass("Main's row is the chat beside the list, and the list keeps its lane")

    // A bot's row is the row the design gives a title with a line under it — 56px, taller than the
    // 44px menu above it because it carries a picture and two lines — and the picture hangs on the
    // row's own centre line rather than on the top of the line box it was drawn in.
    const botRow = await heightOf(`aside a[href="/b/${profileId}"]`)
    assert.equal(botRow, 56, `a bot's row is the app's 56px row for a title and a line (${botRow})`)
    await assertPictureCentred(`aside a[href="/b/${profileId}"]`, "in the sidebar")
    pass("a bot's row in the sidebar is the app's row, with its picture centred in it")

    // A phone: the same list, and a row opens its chat one step above it.
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`${app}${list}`)
    // Below the split width the list is the screen, so its rows are read in the main pane.
    await until(async () => (await mine("main")).length === 3, 20_000, "the list on a phone")
    assert.deepEqual(await mine("main"), written, "the one order, at a phone's width too")
    await press(`main ul a[href="/c/${ANSWERED}"]`)
    await page.waitForURL(`**/c/${ANSWERED}`, { timeout: 20_000 })
    assert.equal(await rung(page), 1, "a chat picked on a phone stands one step above the list")
    assert.equal(await laneOpen(), false, "with no list beside it at this width")
    await shot("phone-chat")
    pass("a row picked on a phone opens its chat one step above the list")

    // The control leading the bar is the way back — the leading slot, with no drawer beside it, which
    // is the place the change moved it to — and it lands the list in the entry the chat stood in.
    assert.equal(
      await page.locator('[data-slot="header-leading"] button[aria-label="Back to Test bot"]').count(),
      1,
      "a phone's conversation leads with its way back",
    )
    assert.equal(
      await page.locator('header button[aria-label="Open conversations"]').count(),
      0,
      "and draws no drawer beside a bar that leads back",
    )
    await page.getByRole("button", { name: "Back to Test bot" }).click()
    await page.waitForURL(`**${list}`, { timeout: 20_000 })
    await until(async () => (await mine("main")).length === 3, 20_000, "the list again")
    assert.equal(await rung(page), 0, "in the entry the conversation stood in")
    await shot("phone-back-to-list")
    pass("a phone's conversation carries its way back, leading its bar")

    // The sidebar is the way to the bot, and it lands its Main: from a screen with no way back — the
    // drawer's own place — the bot's row opens the bot, which is its Main.
    await page.goto(`${app}/code`)
    await page.getByRole("button", { name: "Open conversations" }).click()
    await page.locator(`aside, [role="dialog"]`).first().waitFor({ timeout: 10_000 })
    await page.locator(DRAWER_BOT_ROW(profileId)).first().waitFor({ timeout: 10_000 })
    await settled(page)
    await shot("phone-menu")
    // The drawer draws the sidebar's list at the phone's size (`sidebar-type.ts`), so a bot's row is
    // taller here than the 56px it stands at beside a laptop.
    const drawerRow = await heightOf(DRAWER_BOT_ROW(profileId))
    assert.equal(drawerRow, 70, `the drawer's bot row holds the phone's two lines (${drawerRow})`)
    const drawerState = await page.evaluate(
      (selector) => {
        const line = document.querySelector(`${selector} [data-slot="bot-state"]`)
        return line ? parseFloat(getComputedStyle(line).fontSize) : 0
      },
      DRAWER_BOT_ROW(profileId),
    )
    assert.equal(
      drawerState,
      18,
      `the drawer's state line is one and a half times the sidebar's 12px (${drawerState})`,
    )
    await assertPictureCentred(DRAWER_BOT_ROW(profileId), "in the drawer")
    await press(DRAWER_BOT_ROW(profileId))
    await page.waitForURL(`**/c/${MAIN}`, { timeout: 20_000 })
    assert.equal(await rung(page), 0, "at the app's only entry, whatever the bot was last in")
    await shot("phone-main")
    pass("a bot pressed from the sidebar lands on its Main, at the app's only entry")
  },
  { viewport: { width: 1280, height: 900 } },
)
