/**
 * The composer's own layout: words that outgrow the controls' row move above them and grow there,
 * and the controls keep the bottom row; the mode pill sits clear of + and the words.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { act, useState } from "react"

import { BOTS } from "@/components/bots"
import { Composer } from "@/components/composer"
import { ModePill } from "@/components/code-parts"
import type { Mode } from "@/components/code-data"
import { HubScope } from "@/components/hub-scope"
import { click, find, mount, settle } from "./component-kit"

/** The box and its controls' widths, since jsdom has no layout to measure them. */
function withLayout(box: number) {
  const wasWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth")
  const wasRect = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "getBoundingClientRect")
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return this.tagName === "FORM" ? box : 0
    },
  })
  HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    const words = this.tagName === "SPAN" ? (this.textContent?.trim() ?? "") : ""
    const width =
      this.tagName === "FORM"
        ? box
        : this.tagName === "BUTTON"
          ? 44
          : this.tagName === "SPAN"
            ? words
              ? words.length * 8 + 24
              : 44
            : 0
    return {
      width,
      height: 44,
      top: 0,
      left: 0,
      right: width,
      bottom: 44,
      x: 0,
      y: 0,
      toJSON() {},
    } as DOMRect
  }
  return () => {
    if (wasWidth) Object.defineProperty(HTMLElement.prototype, "clientWidth", wasWidth)
    else delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth
    if (wasRect) Object.defineProperty(HTMLElement.prototype, "getBoundingClientRect", wasRect)
    else delete (HTMLElement.prototype as { getBoundingClientRect?: unknown }).getBoundingClientRect
  }
}

async function type(text: string) {
  const input = find("form textarea") as HTMLTextAreaElement
  await act(async () => {
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set
    set?.call(input, text)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
  await settle()
}

/** Fires every live ResizeObserver, as a browser does when a watched box changes size. */
function reportResize() {
  const watchers = (globalThis as unknown as { __resizeObservers: { report: () => void }[] })
    .__resizeObservers
  for (const one of watchers) one.report()
}

function Box({ start = "" }: { start?: string }) {
  const [value, setValue] = useState(start)
  return (
    <HubScope bot={BOTS[0]} className="flex w-[390px] flex-col gap-4">
      <Composer
        botName="Hermes"
        value={value}
        onChange={setValue}
        tools={<ModePill inBox mode="auto" />}
      />
    </HubScope>
  )
}

function ModeBox({ start, mode }: { start: string; mode: Mode }) {
  const [value, setValue] = useState(start)
  const [now, setNow] = useState(mode)
  return (
    <HubScope bot={BOTS[0]} className="flex w-[390px] flex-col gap-4">
      <Composer
        botName="Hermes"
        value={value}
        onChange={setValue}
        tools={<ModePill inBox mode={now} />}
      />
      <button type="button" onClick={() => setNow(now === "edits" ? "auto" : "edits")}>
        switch mode
      </button>
    </HubScope>
  )
}

test("words that outgrow the controls' row move above them and keep focus", async () => {
  const back = withLayout(360)
  try {
    await mount(<Box />, async () => {
      const form = () => find("form") as HTMLFormElement
      const field = find("form textarea") as HTMLTextAreaElement
      field.focus()
      assert.equal(document.activeElement, field)
      assert.ok(!field.classList.contains("order-first"), "short words sit beside the controls")
      await type("x".repeat(30))
      assert.ok(form().classList.contains("flex-wrap"), "the row wraps")
      assert.ok(field.classList.contains("order-first"), "long words take the line above")
      assert.ok(field.classList.contains("w-full"), "and grow across it")
      assert.equal(find("form textarea"), field, "the textarea is not remounted")
      assert.equal(document.activeElement, field, "and keeps focus")
      const end = form().lastElementChild as HTMLElement
      assert.ok(end.classList.contains("ml-auto"), "Send is pushed past the empty gap")
      assert.ok(end.querySelector('[aria-label="Send"]'), "Send stays below")
      assert.ok(
        form().querySelector('[aria-label="Change mode: Auto"]'),
        "the mode pill stays below",
      )
      await type("short")
      assert.ok(!field.classList.contains("order-first"), "short words return beside the controls")
      assert.equal(find("form textarea"), field, "the same field returns inline")
      assert.equal(document.activeElement, field, "and keeps focus there too")
    })
  } finally {
    back()
  }
})

test("a line break keeps the words above the controls", async () => {
  const back = withLayout(360)
  try {
    await mount(<Box />, async () => {
      const field = find("form textarea") as HTMLTextAreaElement
      field.focus()
      await type("a\nb")
      assert.ok(field.classList.contains("order-first"))
      assert.equal(find("form textarea"), field)
      assert.equal(document.activeElement, field)
    })
  } finally {
    back()
  }
})

test("a control that changes width lets words that now fit return beside it", async () => {
  const back = withLayout(360)
  try {
    await mount(<ModeBox start={"x".repeat(20)} mode="edits" />, async () => {
      const field = find("form textarea") as HTMLTextAreaElement
      field.focus()
      assert.ok(field.classList.contains("order-first"), "the wider mode pill leaves less room")
      await click(
        [...document.querySelectorAll("button")].find((b) => b.textContent === "switch mode") ??
          null,
      )
      await act(async () => reportResize())
      await settle()
      assert.ok(
        !field.classList.contains("order-first"),
        "the narrower pill gives the words their room back",
      )
      assert.equal(document.activeElement, field)
    })
  } finally {
    back()
  }
})

test("the mode pill sits clear of + and the words", async () => {
  const back = withLayout(360)
  try {
    await mount(<Box />, async () => {
      const pill = find('[aria-label="Change mode: Auto"]')
      const wrap = pill?.parentElement
      assert.ok(wrap?.classList.contains("ml-1"), "space on the left of the pill")
      assert.ok(wrap?.classList.contains("mr-2"), "space between the pill and the words")
      assert.equal(find('[aria-label="Add a photo, file or skill"]')?.nextElementSibling, wrap)
    })
  } finally {
    back()
  }
})
