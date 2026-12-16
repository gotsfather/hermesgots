/** The Today / All threads switch is one control: the Threads screen and the sidebar draw it alike. */
import assert from "node:assert/strict"
import test from "node:test"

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

test("picking All threads slides the pill and marks the tab selected on both surfaces", async () => {
  for (const screen of [
    <DeviceProvider device="phone">
      <ThreadsScreen start="today" />
    </DeviceProvider>,
    <DeviceProvider device="desktop">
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
