/**
 * The + button's menu: a bottom sheet on a phone, and a card standing beside its button on a
 * tablet or desktop, which leaves on Escape or a press elsewhere.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { act, useRef, useState } from "react"

import { PlusSheet } from "@/components/sheets"
import { DeviceProvider, type Device } from "@/components/responsive"
import { click, find, mount, settle } from "./component-kit"

function Board({ device, onKey }: { device: Device; onKey?: (key: string) => void }) {
  const anchor = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(true)
  return (
    <DeviceProvider device={device}>
      <button
        ref={anchor}
        type="button"
        aria-label="Add a photo, file or skill"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        +
      </button>
      <button type="button">Elsewhere</button>
      {open && (
        <PlusSheet
          botName="Hermes"
          anchor={anchor}
          onClose={() => setOpen(false)}
          onKey={(key) => {
            onKey?.(key)
            setOpen(false)
          }}
        />
      )}
    </DeviceProvider>
  )
}

/** Gives the anchor button a box near the composer's foot and the menu a size to place by. */
function withBox() {
  const wasRect = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "getBoundingClientRect")
  const wasScroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollHeight")
  const wasWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth")
  const wasWide = Object.getOwnPropertyDescriptor(window, "innerWidth")
  const wasTall = Object.getOwnPropertyDescriptor(window, "innerHeight")
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 })
  Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 })
  HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    if (this.getAttribute("aria-label") === "Add a photo, file or skill")
      return {
        top: 700,
        bottom: 744,
        left: 20,
        right: 64,
        width: 44,
        height: 44,
        x: 20,
        y: 700,
        toJSON() {},
      } as DOMRect
    return {
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
      width: 0,
      height: 0,
      x: 0,
      y: 0,
      toJSON() {},
    } as DOMRect
  }
  Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
    configurable: true,
    get(this: HTMLElement) {
      return this.getAttribute("role") === "dialog" ? 240 : 0
    },
  })
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return this.getAttribute("role") === "dialog" ? 320 : 0
    },
  })
  return () => {
    if (wasRect) Object.defineProperty(HTMLElement.prototype, "getBoundingClientRect", wasRect)
    else delete (HTMLElement.prototype as { getBoundingClientRect?: unknown }).getBoundingClientRect
    if (wasScroll) Object.defineProperty(HTMLElement.prototype, "scrollHeight", wasScroll)
    else delete (HTMLElement.prototype as { scrollHeight?: unknown }).scrollHeight
    if (wasWidth) Object.defineProperty(HTMLElement.prototype, "offsetWidth", wasWidth)
    else delete (HTMLElement.prototype as { offsetWidth?: unknown }).offsetWidth
    if (wasWide) Object.defineProperty(window, "innerWidth", wasWide)
    else delete (window as { innerWidth?: unknown }).innerWidth
    if (wasTall) Object.defineProperty(window, "innerHeight", wasTall)
    else delete (window as { innerHeight?: unknown }).innerHeight
  }
}

const dialog = () => find('[role="dialog"][aria-label="Add to your message"]')
const anchor = () => find('[aria-label="Add a photo, file or skill"]')

test("on a phone the + menu rises from the bottom edge as a sheet", async () => {
  await mount(<Board device="phone" />, async () => {
    assert.ok(dialog()?.classList.contains("m-sheet"), "the phone's bottom sheet")
    assert.ok(!dialog()?.classList.contains("fixed"), "nothing stands beside the button")
    assert.match(dialog()?.textContent ?? "", /Photos\s+Camera\s+Files/, "the tiles are there")
    assert.ok(
      [...(dialog()?.querySelectorAll("button") ?? [])].some((b) =>
        b.textContent?.includes("Skills and commands"),
      ),
      "with the skills row",
    )
  })
})

for (const device of ["tablet", "desktop"] as const)
  test(`on a ${device} the + menu stands beside its button, and leaves on Escape or a press away`, async () => {
    const back = withBox()
    try {
      const keys: string[] = []
      await mount(<Board device={device} onKey={(key) => keys.push(key)} />, async () => {
        const menu = dialog()
        assert.ok(menu?.classList.contains("fixed"), "a card standing beside its button, not a sheet")
        assert.ok(!menu?.classList.contains("m-sheet"))
        assert.equal(
          menu?.getAttribute("style")?.includes("top: 454px"),
          true,
          "6px above the button",
        )
        assert.equal(menu?.getAttribute("style")?.includes("left: 20px"), true, "aligned with +")
        assert.equal(document.activeElement, menu, "focus starts on the menu")
        assert.equal(anchor()?.getAttribute("aria-expanded"), "true", "+ says the menu is open")

        await click(dialog())
        await settle()
        assert.ok(dialog(), "a press inside keeps it open")

        await act(async () => {
          document.activeElement?.dispatchEvent(
            new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
          )
        })
        await settle()
        assert.equal(dialog(), null, "Escape closes it")
        assert.equal(document.activeElement, anchor(), "and focus returns to +")

        await click(anchor())
        assert.ok(dialog(), "+ opens it again")
        await settle()
        const elsewhere = [...document.querySelectorAll("button")].find(
          (b) => b.textContent === "Elsewhere",
        )
        await act(async () => {
          elsewhere?.dispatchEvent(new window.PointerEvent("pointerdown", { bubbles: true }))
        })
        await settle()
        assert.equal(dialog(), null, "a press outside closes it")

        await click(anchor())
        const row = [...(dialog()?.querySelectorAll("button") ?? [])].find((b) =>
          b.textContent?.includes("Skills and commands"),
        )
        await click(row ?? null)
        assert.deepEqual(keys, ["/"], "picking a row hands its key over")
        assert.equal(dialog(), null, "and closes the menu")
        assert.equal(document.activeElement, anchor(), "with focus back on +")
      })
    } finally {
      back()
    }
  })
