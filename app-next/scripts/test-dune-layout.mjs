/** The Dune transcript's geometry: whole lines only, and clear of the composer's footer controls. */
import assert from "node:assert/strict"
import test from "node:test"

import { DICTATION_FOOTER_INSET, duneLayout } from "../src/lib/dune-layout.ts"

const SIZES = [
  { name: "small phone", s: 0.82, w: 280 },
  { name: "phone", s: 342 / 390, w: 342 },
  { name: "tablet", s: 1.1, w: 512 },
]

test("the transcript viewport is a whole number of text lines, so scrolling never cuts the top line", () => {
  for (const size of SIZES) {
    for (const footer of [0, DICTATION_FOOTER_INSET]) {
      const layout = duneLayout(size.s, size.w, footer)
      assert.ok(layout.lines >= 1, `${size.name}: at least one line fits`)
      assert.ok(
        Math.abs(layout.textHeight - layout.lines * layout.lineHeight) < 0.001,
        `${size.name} (footer ${footer}): the viewport is ${layout.textHeight} px, not ${layout.lines} whole lines of ${layout.lineHeight} px`,
      )
    }
  }
})

test("with the composer footer the transcript ends above the controls, and the box keeps four lines", () => {
  for (const size of SIZES) {
    const layout = duneLayout(size.s, size.w, DICTATION_FOOTER_INSET)
    const inside = layout.h - 2 - layout.textTop - layout.textHeight
    assert.ok(
      inside >= DICTATION_FOOTER_INSET - 0.01,
      `${size.name}: the transcript keeps only ${inside.toFixed(1)} px below it, short of the footer's ${DICTATION_FOOTER_INSET} px`,
    )
    assert.ok(
      layout.h >= 2 + layout.textTop + layout.textHeight + DICTATION_FOOTER_INSET - 0.01,
      `${size.name}: the box is ${layout.h} px tall and crops the reserved footer space`,
    )
    assert.equal(layout.lines, 4, `${size.name}: four whole lines fit above the controls`)
  }
})
