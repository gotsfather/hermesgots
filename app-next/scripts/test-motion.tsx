/**
 * A bot switch keeps its flag while it runs: an earlier switch that ends after a newer one began
 * leaves the flag in place, so the switch that lands still fades.
 */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

import { changePage, morphFace, swapBot, swapTabs } from "@/lib/motion"

test("an earlier bot switch ending late leaves the newer switch its fade", async () => {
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
    assert.equal(root.style.getPropertyValue("--swap-dir"), "", "no lateral direction")
    ends[0]()
    await new Promise((resolve) => setTimeout(resolve, 0))
    assert.equal(root.dataset.swap, "bot", "the first switch ending leaves the second its flag")
    ends[1]()
    await new Promise((resolve) => setTimeout(resolve, 0))
    assert.equal(root.dataset.swap, undefined, "the last switch clears it")
  } finally {
    delete doc.startViewTransition
    delete root.dataset.swap
    root.style.removeProperty("--swap-dir")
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
    changePage(() => undefined, "back", -1)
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
    "dur-medium4": "400ms",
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

test("Roster expands from the face and keeps its 200ms stagger", () => {
  const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8")
  const block = (selector: string) => {
    const start = css.indexOf(selector)
    assert.notEqual(start, -1, `${selector} is missing`)
    let depth = 0
    for (let i = css.indexOf("{", start); i < css.length; i++) {
      if (css[i] === "{") depth++
      else if (css[i] === "}" && --depth === 0) return css.slice(start, i + 1)
    }
    assert.fail(`${selector} has no closing brace`)
  }
  const grow = block("@keyframes m-grow")
  const shrink = block("@keyframes m-shrink")
  assert.ok(!/\bscale\w*\b/.test(grow), "Roster grows without scaling")
  assert.ok(!/\bscale\w*\b/.test(shrink), "Roster shrinks without scaling")
  assert.ok(grow.includes("clip-path"), "Roster expands along y from the face")
  assert.ok(shrink.includes("clip-path"), "Roster collapses along y back to the face")
  const roster = block(".m-roster {")
  assert.ok(roster.includes("transform-origin: top center"), "Roster expands from the face")
  assert.match(
    roster,
    /animation:\s*m-grow\s+var\(--dur-short4\)\s+var\(--ease-emphasized-decelerate\)/,
    "Roster keeps its 200ms enter duration and decelerate ease",
  )
  const row = block(".m-roster-row {")
  assert.match(
    row,
    /animation:\s*m-row-in\s+var\(--dur-short4\)\s+var\(--ease-emphasized-decelerate\)/,
    "Roster rows keep the enter duration and decelerate ease",
  )
  assert.match(
    row,
    /animation-delay:\s*calc\(var\(--i,\s*0\)\s*\*\s*24ms\)/,
    "Roster rows stay 24ms apart",
  )
  const closing = block("[data-closing] .m-roster,\n[data-closing].m-roster {")
  assert.match(
    closing,
    /animation:\s*m-shrink\s+var\(--dur-short4\)\s+var\(--ease-emphasized-accelerate\)/,
    "Roster leaves on the M3 exit duration and accelerate ease",
  )
})

test("a tab swap leaves the always-named page still", () => {
  const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8")
  const start = css.indexOf(':root[data-swap="tabs"]::view-transition-group(hub-page)')
  assert.notEqual(start, -1, "the tabs swap suppresses hub-page")
  const rule = css.slice(start, css.indexOf("}", start) + 1)
  for (const part of ["group", "old", "new"])
    assert.ok(
      rule.includes(`:root[data-swap="tabs"]::view-transition-${part}(hub-page)`),
      `the ${part} hub-page snapshot is still during a tab swap`,
    )
  assert.match(rule, /animation:\s*none;/, "the page has no animation during a tab swap")
  const bodyRule = css.indexOf(':root[data-swap="tabs"]::view-transition-old(hub-tab),\n:root[data-swap="tabs"]::view-transition-new(hub-tab)')
  assert.notEqual(bodyRule, -1, "both tab snapshots paint the surface behind them")
  assert.match(
    css.slice(bodyRule, css.indexOf("}", bodyRule) + 1),
    /background:\s*var\(--swap-bg,\s*var\(--background\)\)/,
    "old and new tab content never show through each other",
  )
  for (const name of ["hub-tab", "root"]) {
    const group = css.indexOf(`:root[data-swap="tabs"]::view-transition-group(${name})`)
    assert.notEqual(group, -1, `the tab swap stills the ${name} group`)
    assert.match(
      css.slice(group, css.indexOf("}", group) + 1),
      /animation:\s*none/,
      `the ${name} group never stretches between tab heights`,
    )
  }
  const afterBackground = css.indexOf("}", bodyRule)
  for (const part of ["out", "in"]) {
    const at = css.indexOf(
      `:root[data-swap="tabs"]::view-transition-${part === "out" ? "old" : "new"}(hub-tab) {`,
      afterBackground,
    )
    assert.notEqual(at, -1, `the ${part}going tab snapshot has its own rule`)
    assert.match(
      css.slice(at, css.indexOf("}", at) + 1),
      /animation:\s*m-lateral-(?:out|in) var\(--dur-medium4\) var\(--ease-standard\)/,
      `the ${part}going tab snapshot uses the same timing so the two tile`,
    )
  }
  assert.ok(
    css.includes("translateX(calc(var(--swap-dir, 1) * -100%))") &&
      css.includes("translateX(calc(var(--swap-dir, 1) * 100%))"),
    "both tab snapshots travel by the body's full width",
  )
  assert.match(
    css,
    /:root\[data-swap="tabs"\]::view-transition-group\(hub-tab\)\s*\{\s*clip-path:\s*inset\(-100vh 0 -100vh 0\);\s*\}/,
    "the sliding tab bodies stay clipped horizontally to the tab's own box",
  )
})

test("a tab swap paints both snapshots with the surface behind the tab body", async () => {
  const doc = document as Document & { startViewTransition?: unknown }
  const ends: (() => void)[] = []
  doc.startViewTransition = (update: () => void) => {
    update()
    return { finished: new Promise<void>((resolve) => ends.push(resolve)) }
  }
  const root = document.documentElement
  const shell = document.createElement("div")
  shell.style.backgroundColor = "rgb(10, 20, 30)"
  const body = document.createElement("div")
  shell.appendChild(body)
  document.body.appendChild(shell)
  try {
    swapTabs(() => undefined, 1, body)
    assert.equal(
      root.style.getPropertyValue("--swap-bg"),
      "rgb(10, 20, 30)",
      "the nearest solid surface becomes the snapshot background",
    )
    ends[0]()
    await new Promise((resolve) => setTimeout(resolve, 0))
    assert.equal(root.style.getPropertyValue("--swap-bg"), "", "the surface clears when the swap ends")
  } finally {
    delete doc.startViewTransition
    delete root.dataset.swap
    root.style.removeProperty("--swap-bg")
    root.style.removeProperty("--swap-dir")
    shell.remove()
  }
})

test("a bot swap fades its sidebar list and page through, out then in", () => {
  const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8")
  const rule = (selector: string, name: string) => {
    const at = css.indexOf(selector)
    assert.notEqual(at, -1, `the bot swap names ${name}`)
    return css.slice(at, css.indexOf("}", at) + 1)
  }
  for (const name of ["hub-page", "hub-side"]) {
    assert.match(
      rule(`:root[data-swap="bot"]::view-transition-old(${name})`, name),
      /animation:\s*m-page-top-out var\(--dur-short3\) var\(--ease-emphasized-accelerate\)/,
      `the old ${name} fades out first`,
    )
    assert.match(
      rule(`:root[data-swap="bot"]::view-transition-new(${name})`, name),
      /animation:\s*m-page-top-in var\(--dur-short3\) var\(--ease-emphasized-decelerate\)\s+var\(--dur-short3\)/,
      `the new ${name} fades in after it`,
    )
    assert.match(
      rule(`:root[data-swap="bot"]::view-transition-group(${name})`, name),
      /animation:\s*none/,
      `the ${name} group never moves or stretches`,
    )
  }
})

test("reduced motion fades a closing scrim or Roster on the same element", () => {
  const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8")
  const blocks: string[] = []
  let at = 0
  while ((at = css.indexOf("@media (prefers-reduced-motion: reduce) {", at)) !== -1) {
    let depth = 0
    for (let i = css.indexOf("{", at); i < css.length; i += 1) {
      if (css[i] === "{") depth += 1
      else if (css[i] === "}" && --depth === 0) {
        blocks.push(css.slice(at, i + 1))
        at = i + 1
        break
      }
    }
  }
  const closing = blocks.find((block) => block.includes("[data-closing] .m-scrim"))
  assert.ok(closing, "there is a reduced-motion closing block")
  if (!closing) return
  assert.ok(closing.includes("[data-closing].m-scrim"), "a closing scrim fades out on itself")
  assert.ok(closing.includes("[data-closing].m-roster"), "a closing Roster fades out on itself")
})
