/**
 * A bot switch keeps its flag while it runs: an earlier switch that ends after a newer one began
 * leaves the flag in place, so the switch that lands still slides.
 */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

import { slidePage, swapBot } from "@/lib/motion"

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

test("reduced motion fades a page briefly", () => {
  const doc = document as Document & { startViewTransition?: unknown }
  const root = document.documentElement
  const wasReduced = (globalThis as { __reducedMotion?: boolean }).__reducedMotion
  let started = 0
  doc.startViewTransition = (update: () => void | Promise<void>) => {
    started += 1
    void update()
    return { finished: Promise.resolve() }
  }
  ;(globalThis as { __reducedMotion?: boolean }).__reducedMotion = true
  try {
    slidePage(() => undefined, -1)
    assert.equal(started, 1, "reduced motion still starts a view transition for the CSS fade")
    assert.equal(root.style.getPropertyValue("--page-dir"), "-1", "the page keeps its direction")
  } finally {
    delete doc.startViewTransition
    root.style.removeProperty("--page-dir")
    if (wasReduced === undefined)
      delete (globalThis as { __reducedMotion?: boolean }).__reducedMotion
    else (globalThis as { __reducedMotion?: boolean }).__reducedMotion = wasReduced
  }
})

test("the motion tokens are the M3 easing and duration values", () => {
  const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8")
  const tokens: Record<string, string> = {
    "dur-short2": "100ms",
    "dur-short3": "150ms",
    "dur-short4": "200ms",
    "dur-medium1": "250ms",
    "dur-medium2": "300ms",
    "dur-long2": "500ms",
    "ease-standard": "cubic-bezier(0.2, 0, 0, 1)",
    "ease-standard-decelerate": "cubic-bezier(0, 0, 0, 1)",
    "ease-standard-accelerate": "cubic-bezier(0.3, 0, 1, 1)",
    "ease-emphasized-decelerate": "cubic-bezier(0.05, 0.7, 0.1, 1)",
    "ease-emphasized-accelerate": "cubic-bezier(0.3, 0, 0.8, 0.15)",
  }
  for (const [name, value] of Object.entries(tokens)) {
    const found = new RegExp(`--${name}:\\s*([^;]+);`).exec(css)?.[1].trim()
    assert.equal(found, value, `--${name} is the M3 value`)
  }
  assert.ok(!css.includes("--ease-glide"), "the old glide curve is gone")
})
