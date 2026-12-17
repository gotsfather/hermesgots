/**
 * A picture in the Previewer fills the room above its details, in a wider panel, and zooms with the
 * wheel, a pinch or a double click, never leaving its box. The next picture opens whole again.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { act, useState } from "react"

import { Previewer, type PreviewFile } from "@/components/previewer"
import { DeviceProvider } from "@/components/responsive"
import { click, find, mount } from "./component-kit"

const PICTURE = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="#335"/></svg>`,
)}`

const files: PreviewFile[] = [
  {
    key: "harbor",
    name: "harbor-sunset.png",
    type: "image/png",
    width: 300,
    height: 200,
    src: PICTURE,
  },
  {
    key: "map",
    name: "map.png",
    type: "image/png",
    width: 300,
    height: 200,
    src: PICTURE,
  },
]

const note: PreviewFile = {
  key: "plan",
  name: "launch-plan.md",
  type: "text/markdown",
  text: "# Launch plan",
}

/** The box around the picture, given the size a browser would lay out. */
function boxOf(name: string) {
  const img = find(`[role="dialog"] img[alt="${name}"]`) as HTMLImageElement | null
  assert.ok(img, "the picture is drawn")
  const box = img.parentElement as HTMLElement
  Object.defineProperty(box, "clientWidth", { value: 400, configurable: true })
  Object.defineProperty(box, "clientHeight", { value: 300, configurable: true })
  box.getBoundingClientRect = () =>
    ({
      left: 0,
      top: 0,
      width: 400,
      height: 300,
      right: 400,
      bottom: 300,
      x: 0,
      y: 0,
      toJSON() {},
    }) as DOMRect
  return { box, img }
}

const drawn = (img: HTMLImageElement) => {
  const match = /translate\(([-\d.e]+)px, ([-\d.e]+)px\) scale\(([-\d.e]+)\)/.exec(
    img.style.transform,
  )
  assert.ok(match, `a transform is drawn, got “${img.style.transform}”`)
  return { x: Number(match[1]), y: Number(match[2]), scale: Number(match[3]) }
}

const about = (got: number, want: number) =>
  assert.ok(Math.abs(got - want) < 1e-4, `expected ${want}, got ${got}`)

async function wheel(
  box: HTMLElement,
  init: { deltaY: number; clientX: number; clientY: number; ctrlKey?: boolean },
) {
  const event = new window.WheelEvent("wheel", { bubbles: true, cancelable: true, ...init })
  await act(async () => {
    box.dispatchEvent(event)
  })
  return event
}

async function gesture(
  box: HTMLElement,
  type: string,
  init: { pointerId: number; clientX: number; clientY: number },
) {
  await act(async () => {
    box.dispatchEvent(
      new window.PointerEvent(type, { bubbles: true, pointerType: "touch", ...init }),
    )
  })
}

async function doubleClick(box: HTMLElement, clientX: number, clientY: number) {
  await act(async () => {
    box.dispatchEvent(new window.MouseEvent("dblclick", { bubbles: true, clientX, clientY }))
  })
}

function TwoPictures() {
  const [index, setIndex] = useState(0)
  return <Previewer files={files} index={index} onIndex={setIndex} onClose={() => {}} />
}

test("a picture gets the wider panel; a note keeps the panel's own width", async () => {
  await mount(
    <DeviceProvider device="desktop">
      <Previewer files={[files[0]!]} index={0} onIndex={() => {}} onClose={() => {}} />
    </DeviceProvider>,
    async () => {
      assert.match(find('[role="dialog"]')?.getAttribute("class") ?? "", /w-\[min\(720px,56%\)\]/)
    },
  )
  await mount(
    <DeviceProvider device="desktop">
      <Previewer files={[note]} index={0} onIndex={() => {}} onClose={() => {}} />
    </DeviceProvider>,
    async () => {
      assert.match(find('[role="dialog"]')?.getAttribute("class") ?? "", /w-\[460px\]/)
    },
  )
})

test("the wheel zooms at the pointer, and at whole lets the details scroll", async () => {
  await mount(
    <DeviceProvider device="desktop">
      <Previewer files={[files[0]!]} index={0} onIndex={() => {}} onClose={() => {}} />
    </DeviceProvider>,
    async () => {
      const { box, img } = boxOf("harbor-sunset.png")

      const out = await wheel(box, { deltaY: 100, clientX: 300, clientY: 150 })
      assert.equal(out.defaultPrevented, false, "a wheel down at whole scrolls the details")
      assert.deepEqual(drawn(img), { x: 0, y: 0, scale: 1 })

      const pinched = await wheel(box, { deltaY: 100, clientX: 300, clientY: 150, ctrlKey: true })
      assert.equal(pinched.defaultPrevented, true, "a trackpad pinch is held from page zoom")
      assert.deepEqual(drawn(img), { x: 0, y: 0, scale: 1 })

      const into = await wheel(box, { deltaY: -100, clientX: 300, clientY: 150 })
      assert.equal(into.defaultPrevented, true, "a wheel up over the whole picture zooms in")
      const zoomed = drawn(img)
      about(zoomed.scale, Math.exp(0.15))
      about(zoomed.x, 100 - 100 * Math.exp(0.15))

      await wheel(box, { deltaY: 100, clientX: 300, clientY: 150 })
      assert.deepEqual(drawn(img), { x: 0, y: 0, scale: 1 }, "a wheel down zooms back to whole")
    },
  )
})

test("a double click zooms in or back to whole, and a zoomed picture drags no further than its box", async () => {
  await mount(
    <DeviceProvider device="desktop">
      <Previewer files={[files[0]!]} index={0} onIndex={() => {}} onClose={() => {}} />
    </DeviceProvider>,
    async () => {
      const { box, img } = boxOf("harbor-sunset.png")

      await doubleClick(box, 300, 150)
      assert.deepEqual(drawn(img), { x: -150, y: 0, scale: 2.5 })

      await gesture(box, "pointerdown", { pointerId: 1, clientX: 300, clientY: 150 })
      await gesture(box, "pointermove", { pointerId: 1, clientX: 350, clientY: 150 })
      about(drawn(img).x, -100)

      await gesture(box, "pointermove", { pointerId: 1, clientX: 3300, clientY: 150 })
      assert.equal(drawn(img).x, 300, "the picture stops at the box's edge")
      await gesture(box, "pointerup", { pointerId: 1, clientX: 3300, clientY: 150 })

      await doubleClick(box, 200, 150)
      assert.deepEqual(
        drawn(img),
        { x: 0, y: 0, scale: 1 },
        "a double click while zoomed goes back to whole",
      )
    },
  )
})

test("two fingers pinch the picture", async () => {
  await mount(
    <DeviceProvider device="desktop">
      <Previewer files={[files[0]!]} index={0} onIndex={() => {}} onClose={() => {}} />
    </DeviceProvider>,
    async () => {
      const { box, img } = boxOf("harbor-sunset.png")
      await gesture(box, "pointerdown", { pointerId: 11, clientX: 150, clientY: 150 })
      await gesture(box, "pointerdown", { pointerId: 12, clientX: 250, clientY: 150 })
      await gesture(box, "pointermove", { pointerId: 11, clientX: 100, clientY: 150 })
      about(drawn(img).scale, 1.5)
      await gesture(box, "pointermove", { pointerId: 12, clientX: 300, clientY: 150 })
      about(drawn(img).scale, 2)
      await gesture(box, "pointerup", { pointerId: 11, clientX: 100, clientY: 150 })
      await gesture(box, "pointerup", { pointerId: 12, clientX: 300, clientY: 150 })
    },
  )
})

test("the next picture opens whole", async () => {
  await mount(
    <DeviceProvider device="desktop">
      <TwoPictures />
    </DeviceProvider>,
    async () => {
      const first = boxOf("harbor-sunset.png")
      await doubleClick(first.box, 300, 150)
      about(drawn(first.img).scale, 2.5)

      await click(find('[role="dialog"] button[aria-label="Next file"]'))
      const second = boxOf("map.png")
      assert.deepEqual(drawn(second.img), { x: 0, y: 0, scale: 1 })
    },
  )
})

test("a picture opens on Same chat, with Details one tab away", async () => {
  await mount(
    <DeviceProvider device="desktop">
      <TwoPictures />
    </DeviceProvider>,
    async () => {
      const tabs = document.querySelectorAll('[role="tab"]')
      assert.equal(tabs.length, 2)
      assert.match(tabs[0]?.textContent ?? "", /^Same chat \(2\)$/, "Same chat is the first tab")
      assert.equal(tabs[0]?.getAttribute("aria-selected"), "true", "Same chat opens selected")
      assert.equal(tabs[1]?.textContent, "Details", "Details is the second tab")
      assert.ok(find('[aria-label="map.png"]'), "the chat's other picture is in the grid")
      assert.equal(find('[role="dialog"] dl'), null, "the details rows wait one tab away")

      await click(tabs[1]!)
      assert.equal(find('[role="dialog"] dl')?.textContent?.includes("Shape"), true)
    },
  )
})

test("a picture alone still shows its details", async () => {
  await mount(
    <DeviceProvider device="desktop">
      <Previewer files={[files[0]!]} index={0} onIndex={() => {}} onClose={() => {}} />
    </DeviceProvider>,
    async () => {
      assert.equal(find('[role="tab"]'), null, "no tab for one file")
      assert.equal(find('[role="dialog"] dl')?.textContent?.includes("Shape"), true)
    },
  )
})
