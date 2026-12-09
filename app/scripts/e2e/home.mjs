// Home (ADR 0234): the tree of rooms, agents and their work at `/`. A seeded bot stands as one agent
// under the Agents heading, collapsed on a first visit; its arrow unfolds its projects alphabetically
// and then its chats by recent activity, an unread chat wearing the dot where its age would stand; a
// project's row is the way to the project, and its arrow unfolds the open sessions under it. Then a
// search opens the branch it matched in. Everything here is order, placement and a press — the
// geometry a DOM without layout cannot measure — so the phone, the tablet and the laptop are walked,
// light and dark.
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
    // The bot's Main: no row of the tree, and the conversation a two-pane width opens when this
    // device drew none (ADR 0239).
    {
      id: "home-main",
      title: "Bot Chat",
      main: true,
      createdAt: now - 30_000,
      updatedAt: now - 30_000,
    },
    {
      id: "home-session",
      title: "Fix the walls",
      projectId: "p_1a2b3c4d",
      createdAt: now - 20_000,
      updatedAt: now - 1_000,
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

  // A width that holds two panes opens the conversation the bot was last in beside the tree — its
  // Main, on a device that has drawn none — rather than an empty pane; a single pane opens nothing
  // and stays on Home's own address (ADR 0239).
  const wide = (page.viewportSize()?.width ?? 0) >= 1280
  if (wide) {
    await until(
      async () => new URL(page.url()).pathname === "/c/home-main",
      20_000,
      "the bot's Main beside the tree",
    )
    assert.equal(
      await page.locator('[data-slot="list-lane"] [data-slot="home-agents"]').count(),
      1,
      "and the tree keeps its lane",
    )
  } else {
    assert.equal(new URL(page.url()).pathname, "/", "a single pane opens nothing over the tree")
  }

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

  // The rows settle as the list's tail reads land, so the order is waited for rather than caught.
  await until(
    async () => ((await page.locator(threads).nth(0).textContent()) ?? "").includes("Newer chat"),
    10_000,
    "the newest chat first",
  )
  const chatRows = await page.locator(threads).allTextContents()
  assert.ok(chatRows[0]?.includes("Newer chat"), `the newest chat is first (${chatRows[0]})`)
  assert.ok(chatRows[1]?.includes("Older chat"), `and the older one under it (${chatRows[1]})`)
  assert.equal(
    await page.locator(`${threads}`).nth(0).locator('[data-slot="home-lead"] [data-unread]').count(),
    1,
    "the unread chat leads with the dot",
  )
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
  await until(async () => (await page.locator(sessions).count()) === 1, 10_000, "the session")
  assert.ok((await page.locator(sessions).first().textContent())?.includes("Fix the walls"), "the session")
  assert.equal(
    await page.locator(`${sessions} a`).first().getAttribute("href"),
    "/c/home-session",
    "and a press opens it at its chat's address",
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
  // From the laptop width the field stands in the bar rather than the foot, so there is no toggle.
  if (!wide) await page.locator("[data-search-toggle]").click()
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
  { width: 1280, dark: false },
  { width: 1280, dark: true },
]) {
  await flow(`home-${width}${dark ? "-dark" : ""}`, drive, {
    viewport: { width, height: width === 390 ? 844 : 768 },
    dark,
    ...(width === 390 ? { touch: true } : {}),
  })
}

pass(
  "Home draws Agents and Rooms headings only where they hold something, unfolds an agent into its projects alphabetically and its chats by activity, leads an unread chat with the dot and keeps its short age at the end, says each agent's project and thread counts with the unread count before its fold, opens a project and its open sessions, and reveals a search's match — and at a two-pane width opens the bot's Main beside the tree while a single pane opens nothing",
)
