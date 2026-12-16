/**
 * A reply's MEDIA tag draws the file it names through the chat's bot and opens it in the existing
 * Previewer, with the chat's other files a step away.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { act } from "react"
import { MemoryRouter, Route, Routes } from "react-router"

import { db, type Conversation, type Profile } from "@/lib/db"
import { BotHubScreen } from "@/screens/bot-hub"
import { click, find, leave, mount, settle } from "./component-kit"

const HOST = "https://media-media.invalid"
const T = Date.now()

const profile: Profile = {
  id: "p1",
  name: "Hermes",
  baseUrl: `${HOST}/v1`,
  apiKey: "test-key",
  model: "",
  botId: "p1",
  createdAt: 1,
  updatedAt: 1,
}

const chat: Conversation = {
  id: "c1",
  profileId: "p1",
  hermesSessionId: "s1",
  title: "Chart",
  createdAt: T - 60_000,
  updatedAt: T - 1_000,
  changedAt: T - 1_000,
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })

/** A host whose plugin signs both files, one picture and one PDF. */
function host() {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const method = init?.method ?? "GET"
    if (url.endsWith("/health")) return json({ status: "ok" })
    if (url.endsWith("/info"))
      return json({ features: ["media", "media_url"], dictation: { ready: true } })
    if (url.endsWith("/runs/live")) return json({ sessions: {}, run_ids: {} })
    if (url.includes("/messages?"))
      return json({
        data: [
          { id: 1, role: "user", content: "Draw it", timestamp: 1 },
          {
            id: 2,
            role: "assistant",
            content: "Here:\n\nMEDIA:/tmp/chart.png\nMEDIA:/tmp/notes.pdf",
            finish_reason: "stop",
            timestamp: 2,
          },
        ],
      })
    if (url.endsWith("/agents")) return json({ agents: [] })
    if (url.includes("/queue")) return json({ items: [] })
    if (url.includes("/prs")) return json({ prs: {} })
    if (method === "POST" && url.endsWith("/media/url")) {
      const body = JSON.parse(String(init?.body ?? "{}")) as { path?: string }
      const path = body.path ?? ""
      const picture = path.endsWith(".png")
      return json({
        url: `${HOST}/media?path=${encodeURIComponent(path)}`,
        type: picture ? "image/png" : "application/pdf",
        size: 1200,
        expires: Date.now() + 600_000,
      })
    }
    return json({}, 404)
  }) as typeof fetch
}

const until = async (ok: () => boolean, words: string) => {
  for (let i = 0; i < 100 && !ok(); i += 1)
    await act(async () => new Promise((resolve) => setTimeout(resolve, 10)))
  assert.ok(ok(), words)
}

test("a reply's MEDIA tag draws the file and opens the Previewer", async () => {
  const realFetch = globalThis.fetch
  globalThis.fetch = host()
  await db.conversations.clear()
  await db.profiles.clear()
  await db.profiles.put(profile)
  await db.conversations.put(chat)
  try {
    await mount(
      <MemoryRouter initialEntries={["/bot/p1/threads/c1"]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        await settle()
        await until(() => Boolean(find('[aria-label="Open chart.png"]')), "the picture's cell")
        assert.ok(find('[aria-label="Open notes.pdf"]'), "the PDF's row")
        assert.equal(
          (find('[role="log"]')?.textContent ?? "").includes("MEDIA:"),
          false,
          "no tag is left as text",
        )

        await click(find('[aria-label="Open chart.png"]'))
        await until(
          () => Boolean(document.querySelector('[role="dialog"] img[alt="chart.png"]')),
          "a tap opens the Previewer on the picture",
        )
        assert.match(
          document.querySelector('[role="dialog"]')?.textContent ?? "",
          /Same chat \(2\)/,
          "with both chat files one step away",
        )
        await click(find('[role="dialog"] button[aria-label="Close"]'))
        await leave()

        await click(find('[aria-label="Open notes.pdf"]'))
        await until(
          () =>
            (document.querySelector('[role="dialog"]')?.textContent ?? "").includes(
              "The app can’t show this kind of file.",
            ),
          "the Previewer is the one that opens the PDF",
        )
      },
    )
  } finally {
    globalThis.fetch = realFetch
    await db.conversations.clear()
    await db.profiles.clear()
  }
})
