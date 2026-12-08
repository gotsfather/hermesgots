/**
 * The frame is the card's width at every size (ADR 0228): a 1280px page on a phone is a whole page
 * and a small one, so what a reader does instead of squinting is zoom — pinch, or the modifier's
 * wheel, up to four times fit — and the card pans over the page while it is drawn in. The level is
 * the reader's to see and to reset, which is the percentage chip on the frame's foot.
 *
 * These cases drive the native wheel listener the zoom is bound to, which is why they dispatch the
 * event rather than pressing a control: the modifier's wheel is a gesture no button can stand for.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { act } from "react"
import { MemoryRouter, Route, Routes } from "react-router"

import { db, type Profile } from "@/lib/db"
import { BrowserPage } from "@/routes/browser"

import {
  botProfile,
  click,
  find,
  json,
  missing,
  mount,
  Path,
  seedSettings,
  settle,
  until,
  wordsOf,
} from "./component-kit.tsx"

/** What the host answers: a live page at the pump's 16:9, with a frame to draw. */
const page = () => ({
  object: "gots.browser",
  alive: true,
  url: "https://example.com/",
  title: "Example",
  viewport: { w: 1280, h: 720 },
  control: "human",
  frame_url: "http://browser.test/api/plugins/gots/browser/frame?token=t",
})

/** A bot on a host of its own, answering the browser's routes. */
async function device(bot: Profile) {
  await seedSettings({ activeProfileId: bot.id })
  await db.profiles.clear()
  await db.profiles.put(bot)
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input))
    if (url.pathname.endsWith("/plugins/gots/info"))
      return json({ name: "gots", features: ["browser"] })
    return json(page())
  }) as typeof fetch
}

const screen = (bot: Profile) => (
  <MemoryRouter initialEntries={[`/browser?bot=${bot.id}`]}>
    <Routes>
      <Route path="/browser" element={<BrowserPage botId={bot.id} />} />
      <Route path="*" element={<Path />} />
    </Routes>
  </MemoryRouter>
)

const frame = () => find("[data-browser-frame]") as HTMLElement | null
const chip = () => find("[data-browser-zoom-chip]")
const level = () => Number(frame()?.getAttribute("data-browser-zoom") ?? "1")
const address = () => find('input[aria-label="Address"]') as HTMLInputElement | null
const picture = () => find("[data-browser-frame] img") as HTMLImageElement | null

/** A wheel event the test can raise: the DOM here has no `WheelEvent`, and the listener reads four fields. */
function wheelEvent(deltaY: number, ctrlKey = true) {
  const event = new Event("wheel", { bubbles: true, cancelable: true }) as unknown as WheelEvent
  Object.defineProperties(event, {
    ctrlKey: { value: ctrlKey },
    metaKey: { value: false },
    deltaY: { value: deltaY },
    clientX: { value: 0 },
    clientY: { value: 0 },
  })
  return event
}

/** The zoom gesture: a wheel with the modifier held, which is what a trackpad's pinch sends too. */
async function wheelZoom(deltaY: number) {
  const box = frame()
  assert.ok(box, "the frame is on screen")
  await act(async () => {
    box.dispatchEvent(wheelEvent(deltaY))
  })
  await settle()
}

/** The page's address in the field, which is how a case knows the bar has read the host. */
async function read() {
  await until(
    async () => address()?.value === "https://example.com/",
    "the page's address in the bar",
  )
}

test("the page is the card's width, and the wheel with the modifier draws it in", async () => {
  const bot = botProfile("browsed", { id: "bot-zoom", botId: "crumb", createdAt: 20 })
  await device(bot)

  await mount(screen(bot), async () => {
    await read()
    await until(async () => Boolean(picture()), "the page's picture")
    assert.equal(level(), 1, "a page opens at fit")
    assert.ok(missing("[data-browser-zoom-chip]"), "and nothing says a zoom it is not at")
    assert.equal((picture() as HTMLImageElement).style.width, "100%")

    // The FAB in the same corner says who holds the browser with its mark alone: one pill, not two.
    const fab = find("[data-control-fab]") as HTMLElement | null
    assert.ok(fab, "the holder's FAB is on the frame's foot")
    assert.equal(wordsOf(fab as HTMLElement), "", "the FAB carries no word beside its mark")
    assert.ok((fab as HTMLElement).getAttribute("aria-label"), "and says what it does to a reader")

    await wheelZoom(-300)
    await until(async () => level() > 1, "the page drawn in")
    assert.ok(
      Math.abs(level() - Math.exp(300 / 300)) < 0.02,
      `one notch is one step of ${Math.exp(1).toFixed(2)}, not ${level()}`,
    )
    assert.equal(
      (picture() as HTMLImageElement).style.width,
      `${level() * 100}%`,
      "the picture is drawn at the level the frame says",
    )
    assert.equal(chip()?.getAttribute("data-browser-zoom-chip"), String(Math.round(level() * 100)))

    // A wheel without the modifier is the card's own scroll, not a zoom: it moves nothing.
    const before = level()
    await act(async () => {
      frame()?.dispatchEvent(wheelEvent(-300, false))
    })
    await settle()
    assert.equal(level(), before, "a plain wheel leaves the zoom alone")

    // Held at four times fit, whichever way the reader keeps scrolling.
    for (let step = 0; step < 12; step += 1) await wheelZoom(-300)
    assert.equal(level(), 4, "the page is drawn in no further than four times fit")

    await click(chip())
    await until(async () => level() === 1, "the page fitted again")
    assert.ok(missing("[data-browser-zoom-chip]"), "and the chip goes with the zoom")
  })
})
