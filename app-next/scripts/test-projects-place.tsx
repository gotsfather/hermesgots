/**
 * Projects with a real bot: the server's projects as a gallery that says which need you, and one
 * project's board from its sessions, their pull requests and the issues ready for the bot. Merge
 * shows only where the host offers it, and the … menu writes to the host.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter, Route, Routes } from "react-router"

import { db, type Conversation, type Profile } from "@/lib/db"
import { BotHubScreen } from "@/screens/bot-hub"
import { absent, click, find, leave, mount, settle } from "./component-kit"

const T = Date.now()
const profile = (base: string): Profile => ({
  id: "p1",
  name: "Hermes",
  baseUrl: `https://${base}.invalid/v1`,
  apiKey: "own",
  model: "",
  botId: "p1",
  createdAt: 1,
  updatedAt: 1,
})
const session = (id: string, title: string, over: Partial<Conversation> = {}): Conversation => ({
  id,
  profileId: "p1",
  hermesSessionId: `s-${id}`,
  title,
  projectId: "gots",
  createdAt: T - 3_600_000,
  updatedAt: T - 60_000,
  changedAt: T - 60_000,
  ...over,
})

const PROJECTS = [
  {
    id: "gots",
    name: "Gots",
    description: "The app over my agents",
    created_at: (T - 86_400_000 * 30) / 1000,
    status: "ready",
    folders: [{ path: "/w/hermesgots", git: true, repo: "gotsfather/hermesgots", branch: "main" }],
  },
  {
    id: "pending:garden",
    name: "Smart garden",
    created_at: T / 1000,
    status: "cloning",
    folders: [
      { path: "/w/a", git: true, repo: "gotsfather/smart-garden", status: "cloning" },
      { path: "/w/b", git: true, repo: "gotsfather/garden-sensors", status: "queued" },
    ],
  },
]

const main = () => find("main")?.textContent ?? ""
const button = (words: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === words) ?? null

/** A host with projects, one session whose pull request is ready, and one issue ready for Hermes. */
function host(features: string[], wrote: { url: string; body: unknown }[]) {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const path = url.slice(url.indexOf("/api/plugins/gots") + "/api/plugins/gots".length)
    if (init?.method === "POST" || init?.body) {
      wrote.push({ url: path, body: JSON.parse(String(init?.body ?? "{}")) })
      return new Response(JSON.stringify({ ok: true }))
    }
    if (path === "/info") return new Response(JSON.stringify({ features }))
    if (path === "/projects") return new Response(JSON.stringify({ projects: PROJECTS }))
    if (path === "/runs/live")
      return new Response(JSON.stringify({ sessions: { "s-run": "running" } }))
    if (path.startsWith("/prs?"))
      return new Response(
        JSON.stringify({
          prs: {
            "s-ready": [
              {
                repo: "gotsfather/hermesgots",
                number: 212,
                title: "Roster on tablet",
                state: "open",
                checks: "success",
                url: "https://github.com/gotsfather/hermesgots/pull/212",
              },
            ],
          },
        }),
      )
    if (path === "/projects/gots/tasks")
      return new Response(
        JSON.stringify({
          ready: [{ repo: "gotsfather/hermesgots", number: 231, title: "Dark mode for Canvas" }],
          blocked: [],
        }),
      )
    if (path === "/projects/gots/library")
      return new Response(
        JSON.stringify({
          folders: [
            {
              name: "roster-tablet",
              files: [
                { name: "roster-open.png", path: "/l/roster-open.png", at: T - 1000 },
                { name: "plan.md", path: "/l/plan.md", at: T - 2000 },
              ],
            },
          ],
        }),
      )
    return new Promise(() => undefined)
  }) as typeof fetch
}

const ALL = ["projects", "prs_batch", "afk", "library", "project_usage", "project_repos", "github"]

test("the gallery says which project needs you, and a cloning one says how far along it is", async () => {
  const wrote: { url: string; body: unknown }[] = []
  const realFetch = globalThis.fetch
  globalThis.fetch = host(ALL, wrote)
  await db.profiles.bulkPut([profile("gallery")])
  await db.conversations.bulkPut([
    session("ready", "Roster on tablet"),
    session("run", "Smoother drawer"),
  ])
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/projects"]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await settle()
      await settle()
      assert.match(main(), /1 project needs you, 1 session working/)
      const gots = find('button[aria-label="Gots: needs you"]')
      assert.ok(gots, "Gots's card wears what it needs")
      assert.match(gots?.textContent ?? "", /1 needs you1 working/)
      assert.match(gots?.textContent ?? "", /Latest: Roster on tablet · #212 passed its checks/)
      const garden = find('button[aria-label="Smart garden: cloning"]')
      assert.match(garden?.textContent ?? "", /Cloning 1 of 2 repositories/)
      assert.ok(button("New project"), "New project is at hand")
      await click(find('button[aria-label="Stop making Smart garden"]'))
      await settle()
      assert.deepEqual(wrote.at(-1), { url: "/projects/pending%3Agarden/remove", body: {} })
    },
  )
  globalThis.fetch = realFetch
  await db.conversations.clear()
  await db.profiles.clear()
})

test("a project's board: a pull request to look at, what runs, an issue ready, and the … menu", async () => {
  const wrote: { url: string; body: unknown }[] = []
  const realFetch = globalThis.fetch
  globalThis.fetch = host(ALL, wrote)
  await db.profiles.bulkPut([profile("board")])
  await db.conversations.bulkPut([
    session("ready", "Roster on tablet"),
    session("run", "Smoother drawer"),
  ])
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/projects"]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await settle()
      await settle()
      await click(find('button[aria-label="Gots: needs you"]'))
      await settle()
      await settle()
      const needs = find('section[aria-label="Needs you"]')?.textContent ?? ""
      assert.match(needs, /Roster on tablet#212 passed its checks and is ready to merge/)
      assert.ok(find('button[aria-label="Open on GitHub: Roster on tablet"]'))
      absent('button[aria-label="Merge: Roster on tablet"]', "no Merge the host can't do")
      assert.match(
        find('section[aria-label="Working"]')?.textContent ?? "",
        /Smoother drawerWorking/,
      )
      assert.match(
        find('section[aria-label="To do"]')?.textContent ?? "",
        /#231 on GitHubDark mode for CanvasReady for Hermes/,
      )
      assert.match(main(), /Made lately/)
      assert.ok(button("All 2 files"))
      absent('input[aria-label^="Ask Hermes"]', "no box until a session can start here")

      await click(find('button[aria-label="Project options"]'))
      await click(find('[role="menuitem"][aria-label="Pin"]') ?? button("Pin"))
      await settle()
      assert.deepEqual(wrote.at(-1), { url: "/projects/gots", body: { pinned: true } })

      await click(button("Smoother drawer"))
      await settle()
      assert.ok(find('button[aria-label="Back to Projects"]'), "the session opens as a thread")
      await click(find('button[aria-label="Back to Projects"]'))
      await leave()
      assert.ok(find('section[aria-label="Needs you"]'), "and Back is the board again")
    },
  )
  globalThis.fetch = realFetch
  await db.conversations.clear()
  await db.profiles.clear()
})

test("Merge shows where the host offers it, and asks the host to merge that session's pull request", async () => {
  const wrote: { url: string; body: unknown }[] = []
  const realFetch = globalThis.fetch
  globalThis.fetch = host([...ALL, "session_merge"], wrote)
  await db.profiles.bulkPut([profile("merge")])
  await db.conversations.bulkPut([session("ready", "Roster on tablet")])
  await mount(
    <MemoryRouter initialEntries={["/bot/p1/projects/gots"]}>
      <Routes>
        <Route path="/bot/:botId/*" element={<BotHubScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await settle()
      await settle()
      await click(find('button[aria-label="Merge: Roster on tablet"]'))
      await settle()
      assert.deepEqual(wrote.at(-1), { url: "/sessions/s-ready/merge", body: {} })
    },
  )
  globalThis.fetch = realFetch
  await db.conversations.clear()
  await db.profiles.clear()
})
