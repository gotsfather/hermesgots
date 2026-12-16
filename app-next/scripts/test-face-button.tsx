/**
 * The header face: 1.25× the old 48 px coin in a 56 px button, with its hold ring and status dot
 * scaled to match. In the phone header the menu and search keep their place as the face grows.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { BOTS } from "@/components/bots"
import { FaceButton } from "@/components/face-button"
import { FloatingHeader } from "@/components/floating-header"
import { Hub } from "@/components/hub"
import { mount } from "./component-kit"

const hermes = BOTS[0]

test("the header face is 1.25 times larger, with its ring and status dot", async () => {
  await mount(<FaceButton bot={hermes} others={0} />, async () => {
    const button = document.querySelector('button[aria-haspopup="dialog"]')
    assert.ok(button?.classList.contains("size-[70px]"), "70 px button, 1.25 × 56")
    const coin = button?.querySelector("svg.bc")
    assert.equal(coin?.getAttribute("width"), "60")
    assert.equal(coin?.getAttribute("height"), "60")
    const ring = [...(button?.querySelectorAll("svg") ?? [])].find(
      (svg) => svg.getAttribute("viewBox") === "0 0 60 60",
    )
    assert.equal(ring?.style.width, "75px")
    assert.equal(ring?.style.height, "75px")
    assert.ok(ring?.classList.contains("-inset-[2.5px]"), "2.5 px outside the larger button")
    const dot = [...(button?.querySelectorAll("span") ?? [])].find(
      (span) => span.style.width === "15px",
    )
    assert.ok(dot, "15 px status dot")
    assert.ok(dot?.classList.contains("right-[2.5px]"), "on the larger face's rim")
    assert.ok(dot?.classList.contains("bottom-[2.5px]"), "on the larger face's rim")
  })
})

test("the phone header's menu and search keep their place while the face grows", async () => {
  await mount(
    <FloatingHeader bot={hermes} others={0} onMenu={() => undefined} onSearch={() => undefined}>
      <div data-roster-slot />
    </FloatingHeader>,
    async () => {
      const face = document.querySelector('button[aria-haspopup="dialog"]')
      assert.ok(face?.parentElement?.classList.contains("items-start"), "the row is top aligned")
      const menu = document.querySelector('button[aria-label="Menu"]')
      const search = document.querySelector('button[aria-label="Search Hermes"]')
      assert.ok(menu?.classList.contains("mt-1"), "menu keeps its 4 px offset")
      assert.ok(search?.classList.contains("mt-1"), "search keeps its 4 px offset")
      const slot = document.querySelector("[data-roster-slot]")
      assert.ok(
        slot?.parentElement?.classList.contains("top-[calc(var(--safe-top)+90px)]"),
        "Roster sits 12 px under the 70 px face",
      )
    },
  )
})

test("the phone page starts below the enlarged header", async () => {
  await mount(
    <Hub bot={hermes}>
      <div data-chat-row />
    </Hub>,
    async () => {
      const main = document.querySelector("main")
      assert.ok(
        main?.classList.contains("pt-[calc(var(--safe-top)+94px)]"),
        "a chat starts 94 px down, 16 px under the 70 px face",
      )
    },
  )
})
