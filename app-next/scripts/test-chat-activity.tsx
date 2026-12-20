/**
 * A simple chat keeps its steps out of the stream: each reply carries the stretch of work that made
 * it, and a tap on the reply reveals it. The rail it opens is the same WorkRow a code session shows
 * inline.
 */
import assert from "node:assert/strict"
import test from "node:test"

import {
  ActivityRail,
  ActivityReveal,
  LiveActivityPill,
  type ActivityWork,
} from "@/components/activity-rail"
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
      const pills = () => [...document.querySelectorAll("button")].filter((one) => /Worked for/.test(one.textContent ?? ""))
      assert.equal(pills().length, 0, "no pill until the reply is tapped")
      const reply = find("[data-reveal]")
      assert.ok(reply, "the reply's words take the tap")
      assert.equal(reply.getAttribute("role"), null, "but the reply is not itself a button: it holds real ones")
      const key = find('button[aria-expanded]')
      assert.equal(key?.textContent, "Show how it worked", "a keyboard reaches the same pill by its own button")
      await click(reply)
      assert.equal(key?.getAttribute("aria-expanded"), "true")
      const pill = pills()[0]
      assert.equal(
        pill?.textContent?.trim(),
        "Worked for 9s - 1 step",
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
        const dialog = find('[aria-label="Activity"]')!
        assert.ok(dialog, `${device} opens the rail`)
        const text = dialog.textContent ?? ""
        assert.match(text, /Worked for 9s/, `${device} says how long it worked`)
        assert.match(text, /1 step/, `${device} says how many steps it took`)
        assert.equal(
          (text.match(/Worked for 9s/g) ?? []).length,
          1,
          `${device} names the stretch once, in its header`,
        )
        assert.equal((text.match(/1 step/g) ?? []).length, 1, `${device} counts the steps once`)
        assert.equal(
          dialog.querySelectorAll("h3").length,
          device === "phone" ? 0 : 1,
          `${device === "phone" ? "the phone sheet leaves the heading to its own header" : "the panel keeps its own heading"}`,
        )
        assert.equal(
          dialog.querySelectorAll('button[aria-label*="Close"]').length,
          1,
          `${device} has one close control`,
        )
        assert.equal(
          dialog.querySelectorAll("button[aria-expanded]").length,
          0,
          `${device} does not fold the steps under a second copy of that line`,
        )
        assert.match(text, /Read backup\.log/, `${device} shows the steps themselves`)
      },
    )
  }
})

test("a tap on a reply's own buttons leaves the work hidden", async () => {
  const copied: string[] = []
  await mount(
    <ActivityReveal work={work}>
      <p>Done.</p>
      <div data-slot="reply-actions">
        <button type="button" aria-label="Copy this text" onClick={() => copied.push("Done.")} />
      </div>
    </ActivityReveal>,
    async () => {
      await click(find('button[aria-label="Copy this text"]'))
      assert.deepEqual(copied, ["Done."], "Copy still copies")
      assert.equal(find("[data-reveal]")?.getAttribute("data-open"), null, "and the pill stays away")
      await click(find('[data-slot="reply-actions"]'))
      assert.equal(
        find("[data-reveal]")?.getAttribute("data-open"),
        null,
        "a tap on the actions row itself does not reveal it",
      )
      await click(find("p"))
      assert.equal(find("[data-reveal]")?.getAttribute("data-open"), "true", "a tap on the words reveals it")
    },
  )
})

test("a tap on the words inside the reply's markdown reveals the pill", async () => {
  await mount(
    <ActivityReveal work={work}>
      <div data-slot="markdown">
        <p>Done.</p>
      </div>
    </ActivityReveal>,
    async () => {
      await click(find("p"))
      assert.equal(
        find("[data-reveal]")?.getAttribute("data-open"),
        "true",
        "the prose itself takes the tap, not only the padding around it",
      )
      await click(find("p"))
      assert.equal(
        find("[data-reveal]")?.getAttribute("data-open"),
        null,
        "and a second tap hides it",
      )
    },
  )
})

test("the live status pill sits close to the coin and draws no loader of its own", async () => {
  let opened = 0
  await mount(<LiveActivityPill line="Running a command" onOpen={() => opened++} />, async () => {
    const pill = find('button[aria-label="Current action: Running a command. Open activity"]')!
    assert.ok(pill, "the pill names what is happening now")
    assert.equal(
      pill.querySelector('[data-slot="spinner"]'),
      null,
      "the coin's own working state is the loader, not a second spinner in the pill",
    )
    assert.ok(pill.className.includes("-mt-1"), "the pill tucks behind the coin's badge")
    assert.ok(!pill.className.includes("-mt-2"), "not so close that the coin crowds the text")
    assert.ok(pill.className.includes("text-sm"), "the pill reads at the 14 px label size")
    await click(pill)
    assert.equal(opened, 1, "a tap opens the live activity")
  })
})

test("the status pill shows the bot's name as a plain label when the bot is idle", async () => {
  await mount(<LiveActivityPill line="Hermes" />, async () => {
    const pill = find('[data-live-pill="idle"]')!
    assert.ok(pill, "the pill stays visible when the bot is not working")
    assert.equal(pill.tagName, "SPAN", "the idle pill is a label, not a button")
    assert.equal(pill.textContent, "Hermes", "it names the bot")
    assert.equal(pill.querySelector("svg"), null, "it carries no chevron")
    assert.equal(find("button"), null, "nothing on the screen invites a tap")
  })
})

test("a reply with no steps is just its words", async () => {
  await mount(
    <ActivityReveal>
      <p>Hi</p>
    </ActivityReveal>,
    async () => {
      assert.equal(find("[data-reveal]"), null, "nothing to tap")
      assert.equal(find("button"), null, "and no button to reach it")
    },
  )
})
