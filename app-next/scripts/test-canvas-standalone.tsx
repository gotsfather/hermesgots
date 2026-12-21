/**
 * A chromeless canvas in app-next (ADR 0233): a canvas opened from its home-screen shortcut is the
 * page alone — no head, no places row, no drawer — and its back press arms the exit. Its standing
 * belongs to the visit, so leaving the app puts the canvas back on its app address.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { act } from "react"
import { MemoryRouter, Route, Routes, useLocation } from "react-router"

import { mount, settle, until, absent, find } from "./component-kit"

// Make the app's platform check read this webview as Android before the app's own modules load, with
// the shortcut plugin registered as the APK's MainActivity registers it.
;(globalThis as { androidBridge?: Record<string, never> }).androidBridge = {}
;(globalThis as { Capacitor?: unknown }).Capacitor = {
  Plugins: {},
  PluginHeaders: [
    {
      name: "App",
      methods: [
        { name: "addListener", rtype: "promise" },
        { name: "removeListener", rtype: "promise" },
        { name: "getLaunchUrl", rtype: "promise" },
        { name: "minimizeApp", rtype: "promise" },
      ],
    },
    { name: "HomeShortcut", methods: [{ name: "pin", rtype: "promise" }] },
    { name: "Toast", methods: [{ name: "show", rtype: "promise" }] },
  ],
  nativePromise: async () => ({}),
}

const PAGE = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Tip</title></head>
  <body><h1>Tip</h1></body>
</html>`

const RECORD = {
  id: "c1",
  title: "A tip calculator",
  session_id: "s1",
  chat_id: "",
  version: 3,
  pinned: true,
  archived: false,
  vault: false,
  builds: true,
  foreign: false,
  at: Date.now(),
  docs_at: 0,
  has_widget: false,
  widget: null,
}

function Here() {
  const { pathname, search } = useLocation()
  return <span data-here>{`${pathname}${search}`}</span>
}

async function seed() {
  const { db } = await import("@/lib/db")
  await db.profiles.clear()
  await db.profiles.put({
    id: "p1",
    name: "Hermes",
    baseUrl: "https://standalone.invalid/v1",
    ["apiKey"]: "test-key",
    model: "",
    botId: "p1",
    createdAt: 1,
    updatedAt: 1,
  })
}

function serveCanvas() {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)
    const at = url.indexOf("/api/plugins/gots")
    const path = at >= 0 ? url.slice(at + "/api/plugins/gots".length) : new URL(url).pathname
    if (path === "/info") return new Response(JSON.stringify({ features: ["canvas"] }))
    if (path === "/canvases") return new Response(JSON.stringify({ canvases: [RECORD] }))
    if (path.startsWith("/canvases/c1?") || path === "/canvases/c1")
      return new Response(
        JSON.stringify({ canvas: { ...RECORD, html: PAGE, tools: [], grants: [] } }),
      )
    if (path === "/canvases/c1/builds") return new Response(JSON.stringify({ builds: [] }))
    if (path === "/canvases/c1/data")
      return new Response(JSON.stringify({ collections: [] }))
    return new Response(JSON.stringify({}), { status: 404 })
  }) as typeof fetch
}

async function hide() {
  await act(async () => {
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true })
    document.dispatchEvent(new Event("visibilitychange"))
  })
}

test("a standalone canvas draws the page alone", async () => {
  const realFetch = globalThis.fetch
  serveCanvas()
  await seed()
  const { BotHubScreen } = await import("@/screens/bot-hub")
  try {
    await mount(
      <MemoryRouter initialEntries={["/bot/p1/canvas/c1?standalone=1"]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        for (let i = 0; i < 10; i++) await settle()
        assert.ok(find("iframe[data-canvas-frame]"), "the page frame is drawn")
        absent("header", "no head sits over a standalone canvas")
        absent('nav[aria-label="Places"]', "no places row sits beside a standalone canvas")
        assert.equal(
          document.querySelector('button[aria-label^="Back to "]'),
          null,
          "no control leads back into the app",
        )

        // A forward entry behind this screen still arms the exit instead of stepping back into it.
        const { answerBackPress } = await import("@/lib/native")
        window.history.replaceState({ idx: 2 }, "")
        assert.equal(answerBackPress(), "screen", "the first press arms the exit in place")
        assert.equal(answerBackPress(), "leave", "the second press leaves")
        window.history.replaceState({ idx: 0 }, "")
      },
    )
  } finally {
    globalThis.fetch = realFetch
    const { db } = await import("@/lib/db")
    await db.profiles.clear()
  }
})

test("a standing ends when the app leaves the screen", async () => {
  const { db } = await import("@/lib/db")
  const { CanvasShortcutLinks } = await import("@/components/canvas-shortcut-links")
  await seed()
  try {
    await mount(
      <MemoryRouter initialEntries={["/bot/p1/canvas/c1?standalone=1"]}>
        <Routes>
          <Route path="*" element={null} />
        </Routes>
        <CanvasShortcutLinks />
        <Here />
      </MemoryRouter>,
      async () => {
        await settle()
        assert.equal(
          find("[data-here]")?.textContent,
          "/bot/p1/canvas/c1?standalone=1",
          "the shortcut opened the canvas alone",
        )
        await hide()
        await until(
          () => find("[data-here]")?.textContent === "/bot/p1/canvas/c1",
          "the standing to end on leaving",
        )
      },
    )
  } finally {
    await db.profiles.clear()
  }
})
