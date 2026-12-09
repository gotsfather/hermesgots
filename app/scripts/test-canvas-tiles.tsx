/**
 * The Canvas list is tiles, not rows (issue #934): what a reader picks from is a page, so the thing
 * that tells two canvases apart at a glance is the picture on the tile — the one the bot wrote with
 * the canvas, or the canvas's own mark when it never named one. The columns follow the display: two
 * on a phone, more as the window grows.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { MemoryRouter, Route, Routes } from "react-router"

import { db } from "@/lib/db"
import { CanvasPage, CanvasPane } from "@/routes/canvas"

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
  text,
  type,
  until,
} from "./component-kit.tsx"

const PICTURE = "data:image/svg+xml;base64,PHN2Zy8+"

const PICTURED = {
  id: "x1",
  title: "A pictured checklist",
  session_id: "gots-chat-x1",
  chat_id: "chat-x1",
  version: 3,
  pinned: false,
  archived: false,
  image: PICTURE,
  at: 20,
  created_at: 1,
}

const PLAIN = {
  id: "x2",
  title: "A canvas with no picture",
  session_id: "gots-chat-x2",
  chat_id: "chat-x2",
  version: 1,
  pinned: false,
  archived: false,
  at: 10,
  created_at: 2,
}

/** A canvas whose reader chose an icon for it and never gave it a picture. */
const MARKED = {
  id: "x3",
  title: "A marked checklist",
  session_id: "gots-chat-x3",
  chat_id: "chat-x3",
  version: 2,
  pinned: true,
  archived: false,
  mark: "heart",
  at: 30,
  created_at: 3,
}

/** A canvas whose bot has not written the first version yet. */
const BUILDING = {
  id: "x4",
  title: "A canvas being built",
  session_id: "gots-chat-x4",
  chat_id: "chat-x4",
  version: 0,
  pinned: false,
  archived: false,
  at: 40,
  created_at: 4,
}

function serveCanvases() {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input))
    if (url.pathname.endsWith("/info")) return json({ version: "0.114.0", features: ["canvas"] })
    if (url.pathname.endsWith("/canvases"))
      return json({ object: "gots.canvases", canvases: [PICTURED, PLAIN, MARKED, BUILDING] })
    return json({ error: { message: "no route" } }, 404)
  }) as unknown as typeof fetch
}

async function seed() {
  await seedSettings({ activeProfileId: "bot-1" })
  await db.profiles.clear()
  await db.profiles.put(botProfile("canvas-tiles"))
}

const tile = (id: string) => find(`a[data-canvas-tile][href="/canvas/${id}"]`)
const tiles = () => [...document.querySelectorAll("a[data-canvas-tile]")]
const fields = () => [...document.querySelectorAll("input[type=search]")]
const picture = (id: string) =>
  tile(id)?.querySelector("[data-canvas-tile-image]") as HTMLElement | null

test("a canvas is a tile, with its picture or its own mark", async () => {
  serveCanvases()
  await seed()

  await mount(
    <MemoryRouter initialEntries={["/canvas"]}>
      <CanvasPage />
    </MemoryRouter>,
    async () => {
      await until(
        async () => Boolean(tile("x1") && tile("x2") && tile("x3") && tile("x4")),
        "every canvas as a tile",
      )

      const grid = find('ul[aria-label="Canvases"]')!
      assert.match(grid.className, /grid-cols-2\b/, "a phone holds two columns")
      assert.equal(
        grid.querySelectorAll(":scope > li a[data-canvas-tile]").length,
        4,
        "each canvas is a tile of the grid",
      )

      // The picture the bot wrote rides the tile as the image itself, and nothing is fetched.
      const pictured = picture("x1")!
      assert.equal(pictured.dataset.canvasTileImage, "picture")
      assert.equal(pictured.querySelector(":scope > img")?.getAttribute("src"), PICTURE)
      assert.equal(pictured.querySelector("iframe"), null, "a tile never draws the page itself")

      // A canvas that never named one keeps its own mark, so the tile is still a tile.
      const plain = picture("x2")!
      assert.equal(plain.dataset.canvasTileImage, "mark")
      assert.equal(plain.querySelector(":scope > img"), null, "no picture, only the mark")
      assert.ok(plain.querySelector("svg"), "the mark is drawn")

      // A mark the reader chose is what the tile draws where the record holds no picture (#1074):
      // the icon's own name, in the tile's size, rather than the app's frame.
      const marked = picture("x3")!
      assert.equal(marked.dataset.canvasTileImage, "mark", "a mark, since there is no picture")
      assert.equal(marked.querySelector(":scope > img"), null, "and nothing is drawn as an image")
      const icon = marked.querySelector("svg")
      assert.ok(icon, "the mark takes the picture's place")
      assert.match(icon!.getAttribute("class") ?? "", /\blucide-heart\b/, "the heart it was given")
      assert.match(icon!.getAttribute("class") ?? "", /\bsize-7\b/, "in the tile's own size")

      // The line under the name says whose it is and how long since it moved, and names no version:
      // the host keeps them and the app shows none (ADR 0231).
      assert.match(tile("x1")!.textContent ?? "", /A bot · \d/, "the bot and the age")
      assert.doesNotMatch(tile("x1")!.textContent ?? "", /\bv\d+\b|version/i)

      // A canvas with no page yet says so in the same words the page screen's empty page uses; its
      // mark still stands in for the picture it hasn't got.
      assert.match(
        tile("x4")!.textContent ?? "",
        /Canvas is building…/,
        "a canvas being built says so",
      )
      assert.equal(picture("x4")!.dataset.canvasTileImage, "mark", "and keeps its mark")
    },
  )

  // A wider display holds more of them across, and the app doesn't change which canvases they are.
  // Three is the cap: a fourth column squeezed the line a tile has to say.
  await atWidth(1440, async () => {
    await mount(
      <MemoryRouter initialEntries={["/canvas"]}>
        <CanvasPage />
      </MemoryRouter>,
      async () => {
        await until(async () => Boolean(tile("x1")), "the tiles at a desktop's width")
        const grid = find('ul[aria-label="Canvases"]')!
        assert.match(grid.className, /sm:grid-cols-3\b/, "a tablet holds three")
        assert.doesNotMatch(grid.className, /grid-cols-4/, "and a desktop holds no fourth")
      },
    )
  })
})

/**
 * One field at each width, and one only: below the laptop's the list draws it under the hero (the
 * foot's circle opens the same words), and from 1280 the bar holds it and the list draws none
 * (ADR 0145). What the words narrow is a canvas's title or its bot's name.
 */
test("the list narrows from one field, wherever the width puts it", async () => {
  serveCanvases()
  await seed()

  await atWidth(390, async () => {
    await mount(
      <MemoryRouter initialEntries={["/canvas"]}>
        <CanvasPage />
      </MemoryRouter>,
      async () => {
        await until(async () => tiles().length === 4, "the tiles to narrow")
        assert.equal(fields().length, 1, "a phone draws the one field, under the hero")
        assert.ok(find("[data-search-toggle]"), "and the foot's circle opens the same words")

        await type(fields()[0]!, "pictured")
        await until(async () => tiles().length === 1, "the tile the title keeps")
        assert.equal(tiles()[0]!.getAttribute("href"), "/canvas/x1")

        // The bot's name is the other half of a tile's haystack: every canvas here is its bot's.
        await type(fields()[0]!, "a bot")
        await until(async () => tiles().length === 4, "the tiles the bot's name keeps")

        await type(fields()[0]!, "nothing like this")
        await until(async () => tiles().length === 0, "no tile at all")
        assert.match(text(), /No canvases match\./, "and the search says so in its own words")
      },
    )
  })

  await atWidth(1280, async () => {
    await mount(
      <MemoryRouter initialEntries={["/canvas"]}>
        <CanvasPage />
      </MemoryRouter>,
      async () => {
        await until(async () => tiles().length === 4, "the tiles at the laptop's width")
        assert.equal(fields().length, 1, "the bar holds the one field")
        assert.equal(find("#chats-search")?.getAttribute("aria-label"), "Search canvases")
        assert.ok(missing("[data-search-toggle]"), "the foot draws no second search")
        await type(fields()[0]!, "marked")
        await until(async () => tiles().length === 1, "the tile the words keep")
      },
    )
  })
})

/**
 * The foot's New starts nothing of its own: the hero is the screen's one form, so the press puts the
 * caret in it rather than opening a second one.
 */
test("the foot's New puts the caret in the hero's field", async () => {
  serveCanvases()
  await seed()

  await atWidth(390, async () => {
    await mount(
      <MemoryRouter initialEntries={["/canvas"]}>
        <CanvasPage />
      </MemoryRouter>,
      async () => {
        await until(async () => tiles().length === 4, "the tiles")
        assert.equal(document.querySelectorAll("textarea").length, 1, "one form, and the hero's")
        await click(find("[data-new-menu]"))
        assert.equal(
          document.activeElement?.getAttribute("aria-label"),
          "What the canvas should be",
          "the press lands the caret in the prompt",
        )
        assert.equal(find("[data-new-menu]")?.getAttribute("aria-label"), "New canvas")
      },
    )
  })
})

/**
 * Where the Canvas list stands beside the item, a tile's press takes that item's place: the canvas
 * swapped in is the lane's, so no rung is kept per canvas and back is the list's own (ADR 0130,
 * amended 2026-12-08). On a phone the page is a rung above the list, so the same press is a step.
 */
test("a tile's press replaces the lane's canvas, and steps on a phone", async () => {
  serveCanvases()
  await seed()
  /** The screen at one width, with the lane's list and a bare address where the canvas lands. */
  const screen = (pane: boolean) => (
    <MemoryRouter initialEntries={["/canvas"]}>
      <Nav />
      <Routes>
        <Route
          path="/canvas"
          element={pane ? <CanvasPane pane={{ open: true }} /> : <CanvasPage />}
        />
        <Route path="/canvas/:id" element={<p data-arrived />} />
      </Routes>
    </MemoryRouter>
  )

  await atWidth(390, async () => {
    await mount(screen(false), async () => {
      await until(async () => tiles().length === 4, "the tiles")
      await click(tile("x1"))
      assert.equal(nav(), "PUSH:/canvas/x1", "a phone's tile steps onto the page")
    })
  })()

  // 1280 with the sidebar open: the list keeps its lane and an item stands beside it.
  await atWidth(1280, async () => {
    await mount(screen(true), async () => {
      await until(async () => tiles().length === 4, "the tiles beside the lane")
      await click(tile("x2"))
      assert.equal(
        nav(),
        "REPLACE:/canvas/x2",
        "the lane's tile takes the canvas's place, adding no rung",
      )
    })
  })()
})
