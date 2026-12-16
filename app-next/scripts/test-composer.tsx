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
import { HubScope } from "@/components/hub-scope"
import { find, mount, settle } from "./component-kit"

/** The room the field has beside the controls and the box's own width, since jsdom has no layout. */
function withRoom(field: number, box: number) {
  const was = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth")
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: HTMLElement) {
      if (this.tagName === "TEXTAREA") return field
      if (this.tagName === "FORM") return box
      return 0
    },
  })
  return () => {
    if (was) Object.defineProperty(HTMLElement.prototype, "clientWidth", was)
    else delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth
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

function Box({ start = "", tools = false }: { start?: string; tools?: boolean }) {
  const [value, setValue] = useState(start)
  return (
    <HubScope bot={BOTS[0]} className="flex w-[390px] flex-col gap-4">
      <Composer
        botName="Hermes"
        value={value}
        onChange={setValue}
        tools={tools ? <ModePill inBox mode="auto" /> : undefined}
      />
    </HubScope>
  )
}

test("words that outgrow the controls' row move above them and grow there", async () => {
  const back = withRoom(170, 358)
  try {
    await mount(<Box tools />, async () => {
      const form = () => find("form") as HTMLFormElement
      assert.equal(
        form().firstElementChild?.tagName,
        "BUTTON",
        "short words sit beside the controls",
      )
      await type("x".repeat(40))
      const field = form().firstElementChild
      assert.equal(field?.tagName, "TEXTAREA", "long words take the line above")
      assert.ok((field as HTMLElement).className.includes("w-full"), "and grow across it")
      const row = form().lastElementChild as HTMLElement
      assert.equal(row.tagName, "DIV")
      assert.ok(row.querySelector('[aria-label="Change mode: Auto"]'), "the mode pill stays below")
      assert.ok(row.querySelector('[aria-label="Send"]'), "Send stays below")
      assert.ok(row.querySelector("[aria-hidden]"), "an empty gap holds the two apart")
      await type("short")
      assert.equal(form().firstElementChild?.tagName, "BUTTON", "short words return beside them")
    })
  } finally {
    back()
  }
})

test("a line break keeps the words above the controls", async () => {
  const back = withRoom(170, 358)
  try {
    await mount(<Box tools />, async () => {
      await type("a\nb")
      assert.equal((find("form") as HTMLFormElement).firstElementChild?.tagName, "TEXTAREA")
    })
  } finally {
    back()
  }
})

test("the mode pill sits clear of + and the words", async () => {
  const back = withRoom(170, 358)
  try {
    await mount(<Box tools />, async () => {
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
