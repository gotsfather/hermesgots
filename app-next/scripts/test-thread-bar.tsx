/**
 * The open thread's header pill: a code session's progress ring round the bot coin, the phone's
 * line and its press onto the work sheet, and the widest layout's project and branch kept beside it.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { act } from "react"

import type { Bot } from "@/components/bots"
import { ThreadBar, type ThreadProgress } from "@/components/thread-bar"
import { mount } from "./component-kit"

const bot = {
  id: "p1",
  name: "Hermes",
  host: "hermes.invalid",
  face: { hue: 140, tone: 0, glyph: 0, lobes: 5, phase: 0.2 },
  presence: "online",
} as unknown as Bot

const progress = (over: Partial<ThreadProgress> = {}): ThreadProgress => ({
  frac: 5 / 7,
  spin: false,
  line: "5 of 7 · Update the changelog",
  lineTone: "muted",
  dot: null,
  label: "Smoother drawer. 5 of 7 steps done. Now: Update the changelog. Open the work.",
  open: () => {
    opened += 1
  },
  ...over,
})

let opened = 0

const bar = (props: Partial<Parameters<typeof ThreadBar>[0]> = {}) => (
  <ThreadBar
    bot={bot}
    title="Smoother drawer"
    line="Gots · feat/smoother-drawer"
    lineTone="mono"
    backTo="Code"
    onBack={() => {}}
    phone
    {...props}
  />
)

test("on a phone the pill with progress is a button that opens the work and shows the line", async () => {
  opened = 0
  await mount(bar({ progress: progress(), onMenu: () => {} }), async () => {
    const pill = document.querySelector('[data-thread-head] button[aria-label^="Smoother drawer."]')
    assert.ok(pill, "the pill is a button named for the session and its progress")
    assert.equal(
      pill.getAttribute("aria-label"),
      "Smoother drawer. 5 of 7 steps done. Now: Update the changelog. Open the work.",
    )
    assert.match(pill.textContent ?? "", /5 of 7 · Update the changelog/)
    assert.doesNotMatch(pill.textContent ?? "", /Gots · feat\/smoother-drawer/)
    assert.ok(pill.classList.contains("h-12"), "the pill keeps its height")
    assert.ok(pill.querySelector('svg[viewBox="0 0 36 36"]'), "the ring is drawn round the coin")
    assert.equal(
      pill.querySelector("[data-progress-arc]")?.getAttribute("stroke-width"),
      "1.5",
      "the ring is half the 3px track it first drew",
    )
    assert.equal(
      pill.querySelector('svg[viewBox="0 0 36 36"] circle')?.getAttribute("stroke-width"),
      "1.5",
      "both the track and the arc keep the same thinner stroke",
    )
    assert.ok(
      pill.querySelector('svg[viewBox="0 0 36 36"]')?.getAttribute("aria-hidden") === "true",
      "the ring is hidden from screen readers",
    )
    assert.match(pill.querySelector("[data-progress-arc]")?.getAttribute("class") ?? "", /stroke-success/)
    await act(async () => {
      ;(pill as HTMLElement).dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })
    assert.equal(opened, 1, "a tap anywhere on the pill opens the work sheet")
  })
})

test("on a tablet or desktop the pill keeps the project and branch and is not a button", async () => {
  await mount(bar({ phone: false, progress: progress(), onMenu: () => {} }), async () => {
    const head = document.querySelector("[data-thread-head]")!
    assert.equal(head.querySelector("button[aria-label^='Smoother drawer.']"), null)
    assert.ok(
      head.querySelector('[aria-label="Thread options"]'),
      "the menu button is still there, and only it is a button",
    )
    assert.match(head.textContent ?? "", /Gots · feat\/smoother-drawer/)
    assert.doesNotMatch(head.textContent ?? "", /5 of 7 · Update the changelog/)
    assert.ok(head.querySelector('svg[viewBox="0 0 36 36"]'), "the ring still shows")
  })
})

test("without progress the phone pill is unchanged: plain coin, project and branch, no button", async () => {
  await mount(bar({ progress: null, onMenu: () => {} }), async () => {
    const head = document.querySelector("[data-thread-head]")!
    assert.equal(head.querySelector("button[aria-label^='Smoother drawer.']"), null)
    assert.match(head.textContent ?? "", /Gots · feat\/smoother-drawer/)
    assert.equal(head.querySelector('svg[viewBox="0 0 36 36"]'), null)
    assert.equal(head.querySelector("[data-progress-dot]"), null)
  })
})

test("a wide pill's own line takes the state tone it is given", async () => {
  await mount(
    bar({ phone: false, progress: null, line: "#212 checks failed", lineTone: "danger" }),
    async () => {
      const line = [...document.querySelectorAll("[data-thread-head] p")].find((p) =>
        /#212 checks failed/.test(p.textContent ?? ""),
      )
      assert.match(line?.getAttribute("class") ?? "", /text-destructive-ink/)
      assert.match(line?.getAttribute("class") ?? "", /font-semibold/)
    },
  )
})

test("the ring's dot and the turning arc say how checks stand and that it is starting", async () => {
  await mount(bar({ progress: progress({ dot: "green", frac: 1, line: "#212 checks passed" }) }), async () => {
    const dot = document.querySelector("[data-progress-dot]")
    assert.ok(dot, "the green dot sits on the ring")
    assert.equal(dot.getAttribute("aria-hidden"), "true")
    assert.match(dot.getAttribute("class") ?? "", /bg-success/)
  })
  await mount(bar({ progress: progress({ dot: "red", frac: 1, line: "#212 checks failed", lineTone: "danger" }) }), async () => {
    const dot = document.querySelector("[data-progress-dot]")
    assert.match(dot?.getAttribute("class") ?? "", /bg-destructive/)
  })
  await mount(bar({ progress: progress({ frac: null, spin: true, line: "Working" }) }), async () => {
    const arc = document.querySelector("[data-progress-arc]")
    assert.match(arc?.getAttribute("class") ?? "", /motion-safe:animate-spin/)
    assert.match(arc?.getAttribute("class") ?? "", /1\.2s/)
  })
})

test("more than one open pull request draws +N muted beside the lead one", async () => {
  await mount(
    bar({ progress: progress({ frac: 1, dot: "green", line: "#212 checks passed +1", lineTone: "green" }) }),
    async () => {
      const line = [...document.querySelectorAll("[data-thread-head] p")].find((p) =>
        /#212 checks passed/.test(p.textContent ?? ""),
      )
      const spans = [...(line?.querySelectorAll("span") ?? [])].map((span) => ({
        text: span.textContent,
        cls: span.getAttribute("class") ?? "",
      }))
      assert.deepEqual(
        spans.map((s) => s.text),
        ["#212 checks passed", " +1"],
      )
      assert.match(spans[1].cls, /text-muted-foreground/)
    },
  )
})

test("an empty ring with no fraction draws no arc, while a full one fills it", async () => {
  await mount(bar({ progress: progress({ frac: null, spin: false, line: "Waiting for you" }) }), async () => {
    const arc = document.querySelector("[data-progress-arc]") as HTMLElement
    assert.ok(Number(arc.style.strokeDashoffset) > 100, "the empty ring's arc is hidden")
  })
  await mount(bar({ progress: progress({ frac: 1, line: "All 7 done" }) }), async () => {
    const arc = document.querySelector("[data-progress-arc]") as HTMLElement
    assert.equal(Number(arc.style.strokeDashoffset), 0, "the full ring's arc shows all the way round")
  })
})
