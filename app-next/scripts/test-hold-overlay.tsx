/**
 * The Mac app's compact overlay is narrower than the composer's voice bar and drawn larger, so it
 * shows only the newest of a take's level readings; the other states show no meter at all.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { HoldOverlayView } from "@/components/hold-overlay-view"
import { find, mount } from "./component-kit"

const levels = Array.from({ length: 32 }, (_, at) => at / 31)
const bars = () =>
  [...(find("[data-hold-card]")?.querySelectorAll<HTMLElement>("span[style]") ?? [])].map((one) =>
    parseFloat(one.style.height),
  )

test("the compact pill draws the newest eight readings and the clock", async () => {
  await mount(
    <HoldOverlayView look="compact" phase="listening" levels={levels} startedAt={Date.now()} />,
    async () => {
      const drawn = bars()
      assert.equal(drawn.length, 8)
      assert.equal(drawn.at(-1), 36, "the newest reading, at its loudest, is last")
      assert.match(find("[data-hold-card]")?.textContent ?? "", /0:0\d/)
    },
  )
})

test("while the words are written the pill says so, with no meter or clock", async () => {
  await mount(
    <HoldOverlayView look="compact" phase="writing" levels={levels} startedAt={Date.now()} />,
    async () => {
      assert.equal(bars().length, 0)
      assert.equal(find("[data-hold-card]")?.textContent, "Writing")
    },
  )
})

test("an outcome is one line in either look", async () => {
  for (const look of ["dune", "compact"] as const) {
    await mount(<HoldOverlayView look={look} phase="outcome" note="Copied" />, async () => {
      assert.equal(find('[data-hold-card][role="status"]')?.textContent, "Copied")
    })
  }
})
