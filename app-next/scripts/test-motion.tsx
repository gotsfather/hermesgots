/**
 * A bot switch keeps its flag while it runs: an earlier switch that ends after a newer one began
 * leaves the flag in place, so the switch that lands still slides.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { morphFace, swapBot } from "@/lib/motion"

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

test("the face morph flag stays until the transition ends", async () => {
  const doc = document as Document & { startViewTransition?: unknown }
  const ends: (() => void)[] = []
  const seen: (string | undefined)[] = []
  doc.startViewTransition = (update: () => void) => {
    seen.push(document.documentElement.dataset.morph)
    update()
    return { finished: new Promise<void>((resolve) => ends.push(resolve)) }
  }
  const root = document.documentElement
  try {
    morphFace(() => undefined)
    morphFace(() => undefined)
    assert.equal(seen[0], "face", "the flag is on the root before the old snapshot")
    assert.equal(root.dataset.morph, "face")
    ends[0]()
    await new Promise((resolve) => setTimeout(resolve, 0))
    assert.equal(root.dataset.morph, "face", "the first morph ending leaves the second its flag")
    ends[1]()
    await new Promise((resolve) => setTimeout(resolve, 0))
    assert.equal(root.dataset.morph, undefined, "the last morph clears it")
  } finally {
    delete doc.startViewTransition
    delete root.dataset.morph
  }
})

test("a face morph that does not run leaves the running morph its flag", async () => {
  const doc = document as Document & { startViewTransition?: unknown }
  const ends: (() => void)[] = []
  doc.startViewTransition = (update: () => void) => {
    update()
    return { finished: new Promise<void>((resolve) => ends.push(resolve)) }
  }
  const root = document.documentElement
  try {
    morphFace(() => undefined)
    assert.equal(root.dataset.morph, "face")
    delete doc.startViewTransition
    let ran = false
    morphFace(() => {
      ran = true
    })
    assert.equal(ran, true, "the page still changes without a view transition")
    assert.equal(root.dataset.morph, "face")
    ends[0]()
    await new Promise((resolve) => setTimeout(resolve, 0))
    assert.equal(root.dataset.morph, undefined, "the running morph still clears its flag")
  } finally {
    delete doc.startViewTransition
    delete root.dataset.morph
  }
})
