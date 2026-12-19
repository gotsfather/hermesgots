/** The Today / All threads switch is one control: the Threads screen and the sidebar draw it alike. */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { act } from "react"

import { MenuScreen } from "@/components/menu-screen"
import { DeviceProvider } from "@/components/responsive"
import { ThreadsScreen } from "@/components/threads-screen"
import { click, find, mount } from "./component-kit"

const PILL = '[role="tablist"][aria-label="Which threads"]'

async function drawn(element: React.ReactNode) {
  let seen = { html: "", className: "", labels: [] as (string | null)[] }
  await mount(element, async () => {
    const pill = find(PILL)
    assert.ok(pill, "the switch is on screen")
    seen = {
      html: pill.outerHTML,
      className: pill.getAttribute("class") ?? "",
      labels: [...pill.querySelectorAll('button[role="tab"]')].map((b) => b.textContent),
    }
  })
  return seen
}

test("the Threads screen and the sidebar draw the same Today / All threads pill", async () => {
  const threads = await drawn(
    <DeviceProvider device="phone">
      <ThreadsScreen start="today" />
    </DeviceProvider>,
  )
  const sidebar = await drawn(
    <DeviceProvider device="desktop">
      <MenuScreen start="full" />
    </DeviceProvider>,
  )
  assert.equal(sidebar.html, threads.html, "one pill, one height, one gutter")
  assert.match(threads.className, /(^|\s)h-11(\s|$)/, "44 px tall")
  assert.match(
    threads.className,
    /(^|\s)shrink-0(\s|$)/,
    "keeps its height in the sidebar's column",
  )
  assert.deepEqual(threads.labels, ["Today", "All threads"])
})

test("the sidebar mounts the incoming view for the slide, then drops the outgoing one", async () => {
  await mount(
    <DeviceProvider device="desktop">
      <MenuScreen start="full" />
    </DeviceProvider>,
    async () => {
      const track = document.querySelector("[data-thread-track]")
      assert.ok(track, "the sidebar draws a sliding track")
      assert.match(
        document.querySelector(".m-side")?.className ?? "",
        /\[scrollbar-gutter:stable\]/,
        "the sidebar reserves its scrollbar gutter",
      )
      assert.ok(document.querySelector('[data-thread-pane="today"]'), "Today rests in the track")
      assert.equal(
        document.querySelector('[data-thread-pane="all"]'),
        null,
        "All is not mounted while Today rests",
      )
      assert.match(
        track?.querySelector("div[style*='transform']")?.getAttribute("style") ?? "",
        /translateX\(0\)/,
        "Today sits in the window",
      )

      const allTab = [...(find(PILL)?.querySelectorAll('button[role="tab"]') ?? [])].find(
        (b) => b.textContent === "All threads",
      )
      await click(allTab ?? null)
      const today = document.querySelector('[data-thread-pane="today"]')
      const all = document.querySelector('[data-thread-pane="all"]')
      assert.ok(today, "the outgoing view stays for the slide")
      assert.ok(all, "the incoming view is mounted offscreen for the slide")
      assert.ok(
        [today, all].filter((pane) => pane?.hasAttribute("inert")).length === 1,
        "only the offscreen pane cannot take focus",
      )

      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 500))
      })
      assert.equal(
        document.querySelector('[data-thread-pane="today"]'),
        null,
        "the outgoing view is unmounted after the slide",
      )
      assert.equal(all?.getAttribute("aria-hidden"), null, "All is the resting view")
      assert.ok(!all?.hasAttribute("inert"), "the resting view can take focus")
      assert.equal(
        (track?.firstElementChild as HTMLElement | null)?.style.transition,
        "none",
        "the reset to the resting pane does not animate",
      )
      assert.match(
        track?.querySelector("div[style*='transform']")?.getAttribute("style") ?? "",
        /translateX\(0\)/,
        "the track is reset under the resting view",
      )
    },
  )
})

test("the Threads page reserves its scrollbar gutter so the switch never shifts", () => {
  const hub = readFileSync(new URL("../src/components/hub.tsx", import.meta.url), "utf8")
  const scrollers = hub.match(/m-page[^"]*overflow-y-auto[^"]*\[scrollbar-gutter:stable\]/g) ?? []
  assert.equal(scrollers.length, 2, "both scrolling page layouts reserve the gutter")
  assert.match(
    hub,
    /m-page min-h-0 flex-1 \[scrollbar-gutter:stable\]/,
    "the wide page layout reserves it too",
  )
})

test("picking All threads slides the pill and marks the tab selected on both surfaces", async () => {
  for (const screen of [
    <DeviceProvider key="phone" device="phone">
      <ThreadsScreen start="today" />
    </DeviceProvider>,
    <DeviceProvider key="desktop" device="desktop">
      <MenuScreen start="full" />
    </DeviceProvider>,
  ]) {
    await mount(screen, async () => {
      const pill = find(PILL)!
      const all = [...pill.querySelectorAll('button[role="tab"]')].find(
        (b) => b.textContent === "All threads",
      )
      await click(all ?? null)
      assert.equal(all?.getAttribute("aria-selected"), "true")
      const indicator = pill.querySelector('[aria-hidden="true"]')
      assert.equal(
        indicator?.getAttribute("style")?.includes("translateX(100%)"),
        true,
        "the white pill moves onto All threads",
      )
    })
  }
})
