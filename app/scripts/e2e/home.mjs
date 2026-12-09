// Home (ADR 0234): the tree of rooms, agents and their work at `/`. A seeded bot stands as one agent
// under the Agents heading, collapsed on a first visit; its arrow unfolds its projects alphabetically
// and then its chats by recent activity, an unread chat wearing the dot where its age would stand; a
// project's row is the way to the project, and its arrow unfolds the open sessions under it. Every
// row's icon leads it at one measure — the alert for a wait, the pin where the reader pinned it, the
// pull request's arrow where one is green, and the dotted circle where nothing is doing anything —
// while the news dot keeps the app's one marker's own size. Then a search opens the branch it matched
// in. Everything here is order, placement and a press — the geometry a DOM without layout cannot
// measure — so the phone, the tablet and the laptop are walked, light and dark.
import { app, assert, flow, pass } from "./lib.mjs"

const agents = '[data-slot="home-agents"] > li'
const threads = '[data-slot="home-threads"] > li'
const folders = '[data-slot="home-folders"] > li'
const sessions = '[data-slot="home-sessions"] > li'

/** A folder's own link, not the session links nested under it. */
const folderNames = (page) =>
  page
    .locator('[data-slot="home-folders"] > li > div > a')
    .evaluateAll((rows) => rows.map((row) => row.textContent?.trim() ?? ""))

async function drive({ page, seed, until, shot }) {
  const now = Date.now()
  await seed([
    { id: "home-new", title: "Newer chat", createdAt: now - 9_000, updatedAt: now },
    { id: "home-old", title: "Older chat", createdAt: now - 10_000, updatedAt: now - 5_000 },
    { id: "home-pin", title: "Pinned chat", pinned: true, createdAt: now - 15_000, updatedAt: now - 12_000 },
    {
      id: "home-session",
      title: "Fix the walls",
      projectId: "p_1a2b3c4d",
      createdAt: now - 20_000,
      updatedAt: now - 1_000,
    },
    {
      id: "home-ready",
      title: "Green pull request",
      projectId: "p_1a2b3c4d",
      createdAt: now - 30_000,
      updatedAt: now - 25_000,
      prs: [
        {
          repo: "mock-user/gots",
          number: 12,
          title: "Raise the walls",
          state: "open",
          checks: "success",
          url: null,
          at: now - 20_000,
        },
      ],
    },
    {
      id: "home-wait",
      title: "Waiting on a plan",
      projectId: "p_1a2b3c4d",
      createdAt: now - 40_000,
      updatedAt: now - 35_000,
      planPending: true,
    },
  ])
  // Read before its newest word, so the chat is news and its row wears the dot.
  await page.evaluate(async () => {
    const { acknowledgeRead } = await import("/src/lib/read-state.ts")
    acknowledgeRead("home-new", Date.now() - 60_000)
    // The session, too: a folder's count is the unread work under it.
    acknowledgeRead("home-session", Date.now() - 5_000)
  })
  await page.goto(`${app}/`)
  await until(async () => (await page.locator(agents).count()) === 1, 20_000, "the agent")

  // The Agent heading names the section, and a Rooms heading stands only over the rooms it holds.
  assert.equal(await page.getByRole("heading", { name: "Agents" }).count(), 1, "the Agents heading")
  const rooms = await page.locator('[data-slot="home-rooms"] > li').count()
  assert.equal(
    await page.getByRole("heading", { name: "Rooms" }).count(),
    rooms ? 1 : 0,
    "the Rooms heading stands only where it holds a row",
  )
  assert.equal(
    await page.locator('[data-slot="home-agent-body"]').count(),
    0,
    "a first visit opens every agent collapsed",
  )
  await shot("collapsed")

  // The arrow unfolds it: projects first, alphabetical, then chats by the last activity they had.
  await page.locator('button[aria-label^="Expand "]').first().click()
  await until(async () => (await page.locator(folders).count()) > 0, 10_000, "the folders")
  const listed = await folderNames(page)
  assert.deepEqual(listed, [...listed].sort((a, b) => a.localeCompare(b)), "projects alphabetically")
  assert.ok(listed.includes("Gots"), `the bot's own project stands (${listed.join(", ")})`)

  // The rows settle as the list's tail reads land, so the order is waited for rather than caught —
  // with the room the agent row's own read takes on a cold device. The ladder puts the pinned chat
  // first, then the chats by when each was last spoken in.
  await until(
    async () => {
      const rows = await page.locator(threads).allTextContents()
      return (
        rows.length === 3 &&
        (rows[0] ?? "").includes("Pinned chat") &&
        (rows[1] ?? "").includes("Newer chat")
      )
    },
    20_000,
    "the pinned chat first, then the newest",
  )
  const chatRows = await page.locator(threads).allTextContents()
  assert.ok(chatRows[0]?.includes("Pinned chat"), `the pinned chat leads (${chatRows[0]})`)
  assert.ok(chatRows[1]?.includes("Newer chat"), `then the newest (${chatRows[1]})`)
  assert.ok(chatRows[2]?.includes("Older chat"), `and the oldest last (${chatRows[2]})`)
  assert.equal(
    await page.locator(`${threads}`).nth(1).locator('[data-slot="home-lead"] [data-unread]').count(),
    1,
    "the unread chat leads with the dot",
  )
  // Every icon is the loader's own measure: the dotted circle where the row is at rest, the pin
  // where the reader pinned it, and the pull request's arrow where one is green.
  const markOf = (index, slot) =>
    page.locator(threads).nth(index).locator(`[data-slot="home-lead"] [data-slot="${slot}"]`)
  const sizeOf = async (mark) => {
    const box = await mark.boundingBox()
    return box ? [Math.round(box.width), Math.round(box.height)] : null
  }
  /**
   * A mark's 16px, waited for: a row mounts as the tree draws and as its own tail reads land, so a
   * first frame can catch a glyph a beat before it is laid out — the flow waits rather than catches,
   * as it does for the rows' order.
   */
  const sized = (mark, label) =>
    until(
      async () => {
        const box = await sizeOf(mark)
        return box?.[0] === 16 && box?.[1] === 16
      },
      5_000,
      label,
    )
  const idle = markOf(2, "home-idle")
  const pin = markOf(0, "home-pinned")
  assert.equal(await idle.count(), 1, "a chat at rest leads with the dotted circle")
  assert.equal(await pin.count(), 1, "a pinned chat leads with the pin, in its place")
  assert.equal(await markOf(0, "home-idle").count(), 0, "and the dotted circle gives way to it")
  await sized(idle, "the dotted circle at the loader's 16px")
  await sized(pin, "and the pin drawn at the same measure")
  assert.equal(
    await page.locator(`${threads}`).nth(0).locator('[data-slot="row-when"]').count(),
    1,
    "and keeps its age at the end",
  )
  assert.equal(
    await page.locator(`${threads}`).nth(1).locator('[data-slot="row-when"]').count(),
    1,
    "and a read chat keeps its age",
  )
  assert.equal(
    ((await page.locator(`${threads}`).nth(1).locator('[data-slot="row-when"]').textContent()) ?? "").trim(),
    "<1m",
    "the age in the tree's short hand",
  )
  assert.equal(
    ((await page.locator('[data-slot="home-unread-count"]').first().textContent()) ?? "").trim(),
    "2 unread",
    "the agent's unread count, before its fold",
  )
  const counts = await page.locator('[data-slot="home-agent-counts"]').first().textContent()
  assert.match(counts ?? "", /\d+ Projects?, \d+ Threads?/, `the agent says its work (${counts})`)
  await shot("expanded")

  // The folder's arrow unfolds the open sessions it holds; its own row is the way to the project.
  await page.locator('button[aria-label="Expand Gots"]').click()
  await until(async () => (await page.locator(sessions).count()) === 3, 10_000, "the sessions")
  // The ladder holds the folder too: the session a plan waits on, then the one a green pull request
  // left, then the one at rest.
  const sessionRows = await page.locator(sessions).allTextContents()
  assert.ok(sessionRows[0]?.includes("Waiting on a plan"), `the waiting session leads (${sessionRows[0]})`)
  assert.ok(sessionRows[1]?.includes("Green pull request"), `then the ready one (${sessionRows[1]})`)
  assert.ok(sessionRows[2]?.includes("Fix the walls"), `and the one at rest last (${sessionRows[2]})`)
  assert.equal(
    await page
      .locator(sessions)
      .filter({ hasText: "Fix the walls" })
      .locator("a")
      .getAttribute("href"),
    "/c/home-session",
    "and a press opens it at its chat's address",
  )
  // A session a green pull request left leads with its arrow, in place of the dotted circle, and at
  // the same measure as every other mark.
  const arrow = page
    .locator(sessions)
    .filter({ hasText: "Green pull request" })
    .locator('[data-slot="home-lead"] [data-slot="home-ready"]')
  assert.equal(await arrow.count(), 1, "a ready session leads with its pull request's arrow")
  await sized(arrow, "at the loader's own measure")
  // A session a plan waits on leads with the alert, at that measure too — the glyph that used to be
  // drawn larger than the loader.
  const alert = page
    .locator(sessions)
    .filter({ hasText: "Waiting on a plan" })
    .locator('[data-slot="home-lead"] [data-slot="home-waiting"]')
  assert.equal(await alert.count(), 1, "a waiting session leads with the alert")
  await sized(alert, "drawn at the loader's 16px")
  assert.equal(
    await page
      .locator(sessions)
      .filter({ hasText: "Green pull request" })
      .locator('[data-slot="home-lead"] [data-slot="home-idle"]')
      .count(),
    0,
    "in place of the dotted circle",
  )
  assert.equal(
    ((await page
      .locator(`${folders}`)
      .filter({ hasText: "Gots" })
      .locator('[data-slot="home-unread-count"]')
      .textContent()) ?? "").trim(),
    "1 unread",
    "and the folder counts its unread session, before its fold",
  )
  const projectHref = await page
    .locator(`${folders}`)
    .filter({ hasText: "Gots" })
    .locator("a")
    .first()
    .getAttribute("href")
  assert.ok(projectHref?.startsWith("/projects/"), `the folder opens the project (${projectHref})`)
  await shot("sessions")

  // Search opens the branch it matched in, and clearing it gives the reader's own arrangement back.
  await page.locator("[data-search-toggle]").click()
  await page.locator("#chats-search").fill("maze")
  await until(
    async () =>
      (await folderNames(page)).length === 1 && (await page.locator(threads).count()) === 0,
    5_000,
    "the search's branch",
  )
  assert.deepEqual(await folderNames(page), ["Maze"], "the matched folder")
  assert.equal(await page.locator(threads).count(), 0, "and no chat that did not answer")
  await page.locator("#chats-search").fill("")
  await until(async () => (await page.locator(folders).count()) > 1, 5_000, "every folder again")
  await shot("search")
}

for (const { width, dark } of [
  { width: 390, dark: false },
  { width: 390, dark: true },
  { width: 768, dark: false },
  { width: 1024, dark: false },
  { width: 1024, dark: true },
]) {
  await flow(`home-${width}${dark ? "-dark" : ""}`, drive, {
    viewport: { width, height: width === 390 ? 844 : 768 },
    dark,
    ...(width === 390 ? { touch: true } : {}),
  })
}

pass(
  "Home draws Agents and Rooms headings only where they hold something, unfolds an agent into its projects alphabetically, orders its chats and a folder's sessions pinned first, then what waits, what a green pull request left, what runs and what rests, leads an unread chat with the dot, a pinned one with its pin, a waiting session with the alert and a ready one with its pull request's arrow — every icon at the loader's 16px — keeps each row's short age at the end, says each agent's project and thread counts with the unread count before its fold, opens a project and its open sessions, and reveals a search's match",
)
