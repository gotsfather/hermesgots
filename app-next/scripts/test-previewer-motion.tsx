/**
 * Stepping the Previewer to a file still loading keeps the lateral swap name on its constant body
 * wrapper, so React rewriting the inner content class never strips `m-tab`.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { useState } from "react"

import type { PreviewFile } from "@/lib/preview-file"
import { Previewer } from "@/components/previewer"
import { click, find, installViewTransitions, mount, settle } from "./component-kit"

const files: PreviewFile[] = [
  { key: "a", name: "a.md", type: "text/markdown", text: "# Ready" },
  { key: "b", name: "b.md", type: "text/markdown", loading: true },
]

function Harness() {
  const [index, setIndex] = useState(0)
  return <Previewer files={files} index={index} onIndex={setIndex} onClose={() => undefined} />
}

test("stepping to a loading file keeps the swap name on the content wrapper", async () => {
  const vt = installViewTransitions()
  try {
    await mount(<Harness />, async () => {
      await settle()
      await click(find('button[aria-label="Next file"]'))
      const named = document.querySelector(".m-tab")
      if (!named)
        return assert.fail("the content wrapper keeps the swap name after the file changes")
      assert.ok(named.classList.contains("flex-1"), "it is the Previewer's content wrapper")
      assert.ok(!named.classList.contains("m-loaded"), "a loading file draws no loaded fade")
      assert.ok(named.children.length > 0, "the inner content sits inside the named wrapper")
      await vt.endAll()
      assert.equal(document.querySelector(".m-tab"), null, "the swap name resets after the swap")
    })
  } finally {
    vt.restore()
  }
})
