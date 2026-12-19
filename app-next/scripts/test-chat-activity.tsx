/**
 * A simple chat keeps its steps out of the stream: each reply carries the stretch of work that made
 * it, and a tap on the reply reveals it. The rail it opens is the same WorkRow a code session shows
 * inline.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { ActivityRail, ActivityReveal, type ActivityWork } from "@/components/activity-rail"
import { withWork } from "@/chat-next/rows"
import type { ChatRow } from "@/chat-next/rows"
import { DeviceProvider } from "@/components/responsive"
import { click, find, mount } from "./component-kit"

const work: ActivityWork = {
  k: "work",
  id: "w1",
  title: "Worked for 9s",
  summary: "Read 2 files · 9s",
  sub: "3 steps",
  steps: [{ kind: "read", t: "Read backup.log", items: ["~/Pictures"] }],
  done: true,
}

test("a finished reply keeps its work until it is tapped, then offers one pill", async () => {
  const opened: ActivityWork[] = []
  await mount(
    <ActivityReveal work={work} onOpen={(one) => opened.push(one)}>
      <p>Tonight’s backup finished at 3:12 with no errors.</p>
    </ActivityReveal>,
    async () => {
      assert.equal(find("button"), null, "no pill until the reply is tapped")
      const reply = find('[data-reveal][role="button"]')
      assert.ok(reply, "the reply itself is the control")
      assert.equal(reply.getAttribute("aria-expanded"), "false", "and says it is closed")
      await click(reply)
      assert.equal(reply.getAttribute("aria-expanded"), "true")
      const pill = find("button")
      assert.equal(
        pill?.textContent?.trim(),
        "Worked for 9s · 1 step",
        "the pill says how long it worked and what it took",
      )
      await click(pill)
      assert.deepEqual(opened, [work], "the pill opens the steps it names")
    },
  )
})

test("a simple chat pairs each reply with the work above it, and leaves the work out", () => {
  const rows: ChatRow[] = [
    { k: "bot", id: "b1", t: "Good morning." },
    work,
    { k: "bot", id: "b2", t: "Backup finished." },
    { k: "day", id: "d2", t: "Today" },
  ]
  const shown = withWork(rows)
  assert.deepEqual(
    shown.map((one) => one.row.id),
    ["b1", "b2", "d2"],
    "no work row is drawn in the stream",
  )
  assert.equal(shown[0].work, undefined, "a reply with no work above it carries none")
  assert.deepEqual(shown[1].work, work, "the reply after it carries the work")
})


test("the rail names the work once and shows every step under it", async () => {
  for (const device of ["phone", "desktop"] as const) {
    await mount(
      <DeviceProvider device={device}>
        <ActivityRail work={work} onClose={() => undefined} inline={device !== "phone"} />
      </DeviceProvider>,
      async () => {
        const dialog = find('[aria-label="Activity"]')
        assert.ok(dialog, `${device} opens the rail`)
        assert.match(dialog.textContent ?? "", /Worked for 9s/, `${device} says how long it worked`)
        assert.match(dialog.textContent ?? "", /1 step/, `${device} says how many steps it took`)
        assert.equal(
          dialog.querySelectorAll("button[aria-expanded]").length,
          0,
          `${device} does not fold the steps under a second copy of that line`,
        )
        assert.match(dialog.textContent ?? "", /Read backup\.log/, `${device} shows the steps themselves`)
      },
    )
  }
})
