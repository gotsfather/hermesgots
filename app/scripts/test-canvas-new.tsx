/**
 * New canvas is a screen of its own, at `/canvas/new` (ADR 0233): the list's foot opens it, it draws
 * the app's one form for starting a canvas, and at the split widths it stands in the item lane beside
 * the list whose foot asked for it — the third of the family New chat and New session belong to
 * (ADR 0230). An empty Canvas list's item lane lands on it rather than drawing the form inside the
 * list.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter, Route, Routes } from "react-router"

import { db } from "@/lib/db"
import { CanvasNew, CanvasPage } from "@/routes/canvas"

import {
  Nav,
  atWidth,
  botProfile,
  click,
  find,
  json,
  missing,
  mount,
  nav,
  seedSettings,
  until,
} from "./component-kit.tsx"

/** A host with no canvas at all, which is the list a reader has left to open. */
function serveNone() {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input))
    if (url.pathname.endsWith("/info")) return json({ version: "0.114.0", features: ["canvas"] })
    if (url.pathname.endsWith("/canvases")) return json({ object: "gots.canvases", canvases: [] })
    return json({ error: { message: "no route" } }, 404)
  }) as unknown as typeof fetch
}

async function seed() {
  await seedSettings({ activeProfileId: "bot-1" })
  await db.profiles.clear()
  await db.profiles.put(botProfile("canvas-new"))
}

/** The form's prompt, wherever the screen draws it. */
const prompt = () => find('textarea[aria-label="What the canvas should be"]')

/** Both of a canvas's addresses, so `/canvas/new` is read as the screen it is and never as an id. */
const routes = (start: string) => (
  <MemoryRouter initialEntries={[start]}>
    <Nav />
    <Routes>
      <Route path="/canvas" element={<CanvasPage />} />
      <Route path="/canvas/new" element={<CanvasNew />} />
      <Route path="/canvas/:id" element={<p data-canvas-id />} />
    </Routes>
  </MemoryRouter>
)

test("the foot's New opens the screen that makes one", async () => {
  serveNone()
  await seed()

  await atWidth(390, async () => {
    await mount(routes("/canvas"), async () => {
      await until(async () => Boolean(find("[data-new-menu]")), "the foot's New")
      await click(find("[data-new-menu]"))
      assert.equal(nav(), "PUSH:/canvas/new", "a phone steps onto the screen")
    })
  })
})

test("the screen draws the app's one form under a bar that names it", async () => {
  serveNone()
  await seed()

  await atWidth(390, async () => {
    await mount(routes("/canvas/new"), async () => {
      await until(async () => Boolean(prompt()), "the prompt")
      assert.equal(find("h1")?.textContent, "New canvas", "the bar's title is the screen's heading")
      assert.equal(
        find('a[aria-label="Back to Canvas"]')?.getAttribute("href"),
        "/canvas",
        "a phone's screen leads back to the list",
      )
      assert.ok(find('button[aria-label="Make it"]'), "and the form is the one every start screen has")
    })
  })
})

test("beside the list it stands in the item lane with nothing leading back", async () => {
  serveNone()
  await seed()

  // 1280 with the sidebar open: the list keeps its lane and the screen stands beside it.
  await atWidth(1280, async () => {
    await mount(routes("/canvas/new"), async () => {
      await until(async () => Boolean(prompt()), "the prompt beside the list")
      assert.ok(missing('a[aria-label="Back to Canvas"]'), "the list is already on screen")
    })
  })
})

test("an empty list's item lane lands on the screen that makes one", async () => {
  serveNone()
  await seed()

  await atWidth(1280, async () => {
    await mount(routes("/canvas"), async () => {
      await until(async () => Boolean(prompt()), "the start screen in the lane")
      assert.equal(nav(), "REPLACE:/canvas/new", "a replacement, so back never asks for an item again")
    })
  })
})
