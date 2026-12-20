/**
 * The Code board says a session's wait and its resting/done state in the Sidebar's words: the same
 * shared wait sentence, and the Idle and Done band names the Sidebar's groups use.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter, Route, Routes } from "react-router"

import { db, type Conversation, type Profile } from "@/lib/db"
import { reasonText, type WaitingReason } from "@/lib/wait-text"
import { BotHubScreen } from "@/screens/bot-hub"
import { find, mount, settle, until } from "./component-kit"

const T = Date.now()
const profile: Profile = {
  id: "p1",
  name: "Hermes",
  baseUrl: "https://code-terms.invalid/v1",
  apiKey: "own",
  model: "",
  botId: "p1",
  createdAt: 1,
  updatedAt: 1,
}
const session = (id: string, title: string, over: Partial<Conversation> = {}): Conversation => ({
  id,
  profileId: "p1",
  hermesSessionId: `s-${id}`,
  title,
  projectId: "gots",
  createdAt: T - 86_400_000 * 3,
  updatedAt: T - 60_000,
  changedAt: T - 60_000,
  ...over,
})
const PROJECTS = [
  {
    id: "gots",
    name: "Gots",
    created_at: (T - 86_400_000 * 30) / 1000,
    status: "ready",
    folders: [{ path: "/w/hermesgots", git: true, repo: "gotsfather/hermesgots", branch: "main" }],
  },
]

function host(waits: Record<string, WaitingReason>) {
  return (async (input: RequestInfo | URL) => {
    const url = String(input)
    const at = url.indexOf("/api/plugins/gots")
    const path = at >= 0 ? url.slice(at + "/api/plugins/gots".length) : new URL(url).pathname
    if (path === "/info")
      return new Response(
        JSON.stringify({ features: ["projects", "prs_batch", "sessions", "todos"], dictation: { ready: true } }),
      )
    if (path === "/projects") return new Response(JSON.stringify({ projects: PROJECTS }))
    if (path === "/runs/live") return new Response(JSON.stringify({ waiting: waits }))
    if (path.startsWith("/prs?")) return new Response(JSON.stringify({ prs: {} }))
    if (/^\/api\/sessions\/[^/]+\/messages$/.test(path)) return new Response(JSON.stringify({ data: [] }))
    return new Promise(() => undefined)
  }) as typeof fetch
}

async function onCode(body: () => Promise<void>) {
  const realRect = Element.prototype.getBoundingClientRect
  Element.prototype.getBoundingClientRect = function () {
    return { ...realRect.call(this), width: 1440, height: 900 }
  } as typeof realRect
  try {
    await mount(
      <MemoryRouter initialEntries={["/bot/p1/code"]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      body,
    )
  } finally {
    Element.prototype.getBoundingClientRect = realRect
  }
}

test("the Code board and the sidebar word a waiting session alike", async () => {
  const waits: Record<string, WaitingReason> = {
    "s-approval": { kind: "approval", command: "npm install" },
    "s-question": { kind: "question", count: 2 },
    "s-one": { kind: "question", count: 1 },
    "s-plan": { kind: "plan" },
  }
  const rows = [
    ["approval", "Add the drawer"],
    ["question", "Fix the sync test"],
    ["one", "Bot faces in the switcher"],
    ["plan", "Smoother drawer"],
  ] as const
  const realFetch = globalThis.fetch
  globalThis.fetch = host(waits)
  await db.conversations.clear()
  await db.profiles.bulkPut([profile])
  await db.conversations.bulkPut(rows.map(([id, title]) => session(id, title)))
  try {
    await onCode(async () => {
      await until(
        () =>
          Boolean(find('aside[aria-label="Sidebar"]')) &&
          Boolean(find('main section[aria-label="Needs you"]')?.textContent?.includes("Add the drawer")) &&
          Boolean(find('aside[aria-label="Sidebar"]')?.textContent?.includes("Add the drawer")),
        "the Code board and the sidebar draw the waiting sessions",
      )
      await settle()
      const side = find('aside[aria-label="Sidebar"]')?.textContent ?? ""
      const code = [...document.querySelectorAll('main section[aria-label="Needs you"]')]
        .map((node) => node.textContent ?? "")
        .join(" ")
      for (const [id, title] of rows) {
        const expected = reasonText(waits[`s-${id}`])
        assert.ok(side.includes(title), `the sidebar lists ${title}`)
        assert.ok(side.includes(expected), `the sidebar words ${title} with ${expected}`)
        assert.ok(code.includes(title), `the Code board lists ${title}`)
        assert.ok(
          code.includes(expected),
          `the Code board words ${title} with ${expected}, not ${JSON.stringify(code.slice(0, 400))}`,
        )
      }
    })
  } finally {
    globalThis.fetch = realFetch
    await db.conversations.clear()
    await db.profiles.clear()
  }
})
