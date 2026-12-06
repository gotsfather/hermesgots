// The app's one Chat list (ADR 0182): every enabled bot's chats and rooms as one flat band at
// `/chat` — the pins on top, the rest by when each chat last moved — each row wearing its bot's face,
// a routine's run among the rows, and no bot's Main anywhere. At the split width the list keeps the
// lane and the item lane asks for a chat until a row is opened; on a phone the list is the screen and
// a row opens one step above it.
//
// Two bots are seeded, because the claim is that one list holds every bot's chats at once: a row of
// each bot's must be in the one list, and each must wear its own bot's face. What only a browser can
// say is the geometry of the lane and the drawer, and that a real press walks the address it says.
//
// The last leg is the Bar's own claim (ADR 0187): every feature's list — Chat, Projects, Canvas,
// Research and Meetings — stands its title at one step, and that step is Code's, measured against
// Code's own bar; the three lab features' bars wear the Labs mark the Bar draws rather than the screen.
import { app, assert, flow, pass, rung } from "./lib.mjs"

const LANE = '[data-slot="list-lane"]'
const ITEM = '[data-slot="item-lane"]'
const rowsIn = (scope) => `${scope} ul a[href^="/c/"]`
const FACES = '[data-slot="row-mark"] [role="img"]'

const FIRST = { id: "e2e-chat-first", title: "Trip to Lisbon" }
const SECOND = { id: "e2e-chat-second", title: "Sourdough starter" }
const PINNED = { id: "e2e-chat-pinned", title: "The pinned one" }
const RUN = { id: "e2e-chat-run", title: "Morning watch" }

await flow("chat", async ({ page, until, shot }) => {
  const now = Date.now()

  // A second bot of the same host, so the list has two faces to draw.
  const second = await page.evaluate(async () => {
    const { db } = await import("/src/lib/db.ts")
    const first = (await db.profiles.toArray())[0]
    const twin = { ...first, id: "e2e-chat-twin", name: "Second bot", botId: "pixel" }
    await db.profiles.put(twin)
    return { id: twin.id, botId: twin.botId }
  })

  // Four chats: two of the first bot's, one of them pinned, one of the second bot's, and a routine's
  // run. Each is written with its own clock, so the order the list draws is the claim.
  await page.evaluate(
    async ({ FIRST, SECOND, PINNED, RUN, secondId, at }) => {
      const { db } = await import("/src/lib/db.ts")
      const first = (await db.profiles.toArray()).find((bot) => bot.id !== secondId)
      const row = (chat, profileId, updatedAt, extra = {}) => ({
        profileId,
        hermesSessionId: `${chat.id}-session`,
        createdAt: at - 60_000,
        updatedAt,
        changedAt: updatedAt,
        titleEdited: true,
        ...extra,
        ...chat,
      })
      await db.conversations.bulkPut([
        row(FIRST, first.id, at - 40_000),
        row(SECOND, first.id, at - 20_000),
        row(PINNED, first.id, at - 50_000, { pinned: true, pinnedAt: at - 50_000 }),
        row(RUN, first.id, at - 10_000, { routine: true, line: "Watching the garden." }),
      ])
      await db.conversations.put({
        ...row({ id: "e2e-chat-twin-chat", title: "Colour study" }, secondId, at - 30_000),
      })
      // Every row says something, since a chat nothing was said in is no row of any list (ADR 0158).
      await db.messages.bulkPut(
        [
          [FIRST.id, "Booked the flights.", at - 40_000],
          [SECOND.id, "It doubled overnight.", at - 20_000],
          [PINNED.id, "Do not lose this one.", at - 50_000],
          [RUN.id, "Watching the garden.", at - 10_000],
          ["e2e-chat-twin-chat", "Two greys and a blue.", at - 30_000],
        ].map(([id, text, createdAt]) => ({
          id: `${id}-said`,
          conversationId: id,
          role: "assistant",
          status: "done",
          content: text,
          createdAt,
        })),
      )
    },
    { FIRST, SECOND, PINNED, RUN, secondId: second.id, at: now },
  )

  // The split width: the list in the lane, the item lane asking for a chat.
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto(`${app}/chat`)
  // The mock seeds a chat of its own ("Planning"), so the wait is for this flow's rows, not a count.
  await until(
    async () => (await page.locator(rowsIn(LANE)).count()) >= 5,
    20_000,
    "the list",
  )
  assert.equal(
    await page.locator(`${ITEM} a[href^="/c/"]`).count(),
    0,
    "nothing is open beside it",
  )
  assert.match(
    await page.locator(ITEM).innerText(),
    /Pick a chat/i,
    "and the item lane asks for one",
  )
  // The pins stand on top, whatever their clock, and the rest follow newest first.
  const mine = [PINNED.id, FIRST.id, SECOND.id, "e2e-chat-twin-chat", RUN.id]
  const order = await page
    .locator(rowsIn(LANE))
    .evaluateAll((rows) => rows.map((row) => row.getAttribute("href")))
  assert.deepEqual(
    order.filter((href) => mine.some((id) => href === `/c/${id}`)),
    [
      `/c/${PINNED.id}`,
      `/c/${RUN.id}`,
      `/c/${SECOND.id}`,
      `/c/e2e-chat-twin-chat`,
      `/c/${FIRST.id}`,
    ],
    "pins on top, then by when each chat last moved at all",
  )
  // Two bots, two faces: the list is every bot's, not one bot's, and each face announces the device's
  // label for its bot, so two bots of one name are still told apart (ADR 0149, ADR 0182).
  assert.ok((await page.locator(FACES).count()) >= 5, "each row wears a face")
  const faceOf = (id) =>
    page
      .locator(`${LANE} a[href="/c/${id}"] [data-slot="row-mark"] [role="img"]`)
      .first()
      .getAttribute("aria-label")
  const firstFace = await faceOf(FIRST.id)
  const twinFace = await faceOf("e2e-chat-twin-chat")
  assert.equal(twinFace, "Second bot", `the second bot's row says its label (${twinFace})`)
  assert.ok(firstFace && firstFace !== twinFace, `and the first bot's its own (${firstFace})`)
  await shot("split")

  // The same screen in the dark mode, since the list's faces, its pills and its row lines are the
  // only things on it and each has a token of its own in either mode.
  await page.evaluate(() => localStorage.setItem("theme", "dark"))
  await page.reload()
  await until(
    async () => (await page.locator(rowsIn(LANE)).count()) >= 5,
    20_000,
    "the list in the dark",
  )
  await shot("split-dark")
  await page.evaluate(() => localStorage.setItem("theme", "light"))
  await page.reload()
  await until(
    async () => (await page.locator(rowsIn(LANE)).count()) >= 5,
    20_000,
    "the list again",
  )

  // A row opens beside the list, and the list keeps its lane with that row marked.
  await page.locator(`${LANE} a[href="/c/${SECOND.id}"]`).click()
  await until(async () => new URL(page.url()).pathname === `/c/${SECOND.id}`, 20_000, "the chat")
  await until(
    async () =>
      (await page.locator(`${LANE} a[aria-current="page"][href="/c/${SECOND.id}"]`).count()) === 1,
    20_000,
    "the row marked",
  )
  assert.equal(await page.locator(`${LANE}`).count(), 1, "and the list still beside it")
  await shot("split-open")

  // The two screens this list starts something on are its item, not pages of their own: New chat and
  // New room keep the list in its lane and stand in the item lane beside it, with no way back to a
  // list that is already on screen — as Code's New session stands beside Code's list.
  const itemTitle = () =>
    page.evaluate(
      () =>
        document
          .querySelector('[data-slot="item-lane"] [data-slot="header-title"]')
          ?.textContent?.trim() ?? "",
    )
  const laneWidth = () =>
    page.locator(LANE).evaluate((element) => Math.round(element.getBoundingClientRect().width))

  await page.getByRole("button", { name: "New", exact: true }).click()
  await page.getByRole("button", { name: "New chat", exact: true }).click()
  await until(async () => new URL(page.url()).pathname === "/new-chat", 20_000, "New chat")
  await until(async () => (await itemTitle()) === "New chat", 20_000, "New chat in the item lane")
  assert.equal(await page.locator(LANE).count(), 1, "the list keeps its lane beside New chat")
  const chatLane = await laneWidth()
  assert.ok(Math.abs(chatLane - 412) <= 1, `in its own 412px lane (${chatLane})`)
  assert.equal(
    await page.getByRole("button", { name: "Back to Chat" }).count(),
    0,
    "and New chat's bar offers no way back to a list on screen",
  )
  await shot("split-new-chat")

  await page.getByRole("button", { name: "New", exact: true }).click()
  await page.getByRole("button", { name: "New room", exact: true }).click()
  // This list is no bot's, so a room asks which bot to start in before it opens.
  await page.locator("[data-bot-chooser] [data-bot] button").first().click()
  await until(async () => new URL(page.url()).pathname === "/new-room", 20_000, "New room")
  await until(async () => (await itemTitle()) === "New room", 20_000, "New room in the item lane")
  assert.equal(await page.locator(LANE).count(), 1, "the list keeps its lane beside New room")
  assert.equal(
    await page.getByRole("button", { name: "Back to Chat" }).count(),
    0,
    "and New room's bar offers no way back to a list on screen",
  )
  await shot("split-new-room")

  // The phone: the list is the screen, a row opens one step above it, and the way back lands it.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${app}/chat`)
  await until(async () => (await page.locator(rowsIn("main")).count()) >= 5, 20_000, "the list")
  assert.equal(await page.locator(LANE).count(), 0, "no lane on a phone")
  assert.equal(await rung(page), 0, "the list stands at the app's only entry")
  await shot("phone")

  await page.locator(`main a[href="/c/${FIRST.id}"]`).click()
  await until(async () => new URL(page.url()).pathname === `/c/${FIRST.id}`, 20_000, "the chat")
  await page.goBack()
  await until(async () => new URL(page.url()).pathname === "/chat", 20_000, "the list again")

  // Every feature's list stands its title at one step, and that step is Code's own: each bar is
  // measured against Code's, so no two can drift apart. The three lab features also wear the Labs mark
  // the Bar draws itself, so the mark is the component's rather than a screen's (ADR 0187).
  await page.evaluate(async () => {
    const { db } = await import("/src/lib/db.ts")
    await db.settings.update("settings", { meetings: true })
  })
  const barOf = async (path) => {
    await page.goto(`${app}${path}`)
    const title = page.locator('[data-slot="header-title"]').first()
    await title.waitFor({ timeout: 20_000 })
    return {
      step: await title.evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
      words: await title.innerText(),
    }
  }
  const code = await barOf("/code")
  for (const [path, lab] of [
    ["/chat", false],
    ["/projects", false],
    ["/canvas", true],
    ["/research", true],
    ["/meetings", true],
  ]) {
    const bar = await barOf(path)
    assert.equal(
      bar.step,
      code.step,
      `${path}'s bar stands at Code's step (${bar.step}px against ${code.step}px)`,
    )
    assert.equal(
      /Labs/.test(bar.words),
      lab,
      `${path}'s bar ${lab ? "wears" : "wears no"} the Labs mark`,
    )
  }

  pass("Chat draws every bot's chats at once, pins on top, and keeps its lane")
})
