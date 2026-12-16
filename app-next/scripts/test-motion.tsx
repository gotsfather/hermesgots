/**
 * A bot switch keeps its flag while it runs: an earlier switch that ends after a newer one began
 * leaves the flag in place, so the switch that lands still slides.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { swapBot } from "@/lib/motion"

test("an earlier bot switch ending late leaves the newer switch its slide", async () => {
  const doc = document as Document & { startViewTransition?: unknown }
  const ends: (() => void)[] = []
  doc.startViewTransition = (update: () => void) => {
    update()
    return { finished: new Promise<void>((resolve) => ends.push(resolve)) }
  }
  const root = document.documentElement
  try {
    swapBot(() => undefined)
    swapBot(() => undefined)
    assert.equal(root.dataset.swap, "bot")
    ends[0]()
    await new Promise((resolve) => setTimeout(resolve, 0))
    assert.equal(root.dataset.swap, "bot", "the first switch ending leaves the second its flag")
    ends[1]()
    await new Promise((resolve) => setTimeout(resolve, 0))
    assert.equal(root.dataset.swap, undefined, "the last switch clears it")
  } finally {
    delete doc.startViewTransition
    delete root.dataset.swap
  }
})
