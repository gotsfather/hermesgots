/**
 * The row under the phone's box holds five places and counts nothing, and the waits on the reader
 * sit on the Menu button instead. The face carries a slot under it for the live pill a simple chat
 * wears while the bot works.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { BOTS } from "@/components/bots"
import { Hub } from "@/components/hub"
import { DeviceProvider } from "@/components/responsive"
import { find, mount } from "./component-kit"

const hermes = BOTS[0]

const drawn = async (element: React.ReactNode, body: () => Promise<void>) =>
  mount(<DeviceProvider device="phone">{element}</DeviceProvider>, body)

test("the row holds Chat, Canvas, Research, Meetings and Shelf, and counts nothing", async () => {
  await drawn(
    <Hub bot={hermes} place="chat" waiting={2} onGo={() => undefined} />,
    async () => {
      const row = find('nav[aria-label="Places"]')
      assert.ok(row, "the row of places is there")
      const names = [...row.querySelectorAll("button")].map((one) => one.textContent)
      assert.deepEqual(names, ["Chat", "Canvas", "Research", "Meetings", "Shelf"])
      assert.equal(
        row.querySelector('[aria-label*="need"]'),
        null,
        "no place in the row carries the wait count",
      )
      assert.doesNotMatch(row.textContent ?? "", /\d/, "no digit is drawn in the row")
    },
  )
})

test("the menu button carries this bot's wait count, and says it", async () => {
  await drawn(
    <Hub bot={hermes} place="chat" waiting={2} onGo={() => undefined} />,
    async () => {
      const menu = find('button[aria-label="Menu, 2 threads need you"]')
      assert.ok(menu, "the menu button names the waits")
      assert.equal(menu.parentElement?.textContent, "2", "and wears the count on its corner")
    },
  )
})

test("one wait reads as one thread, and none leaves the count off", async () => {
  await drawn(<Hub bot={hermes} place="chat" waiting={1} onGo={() => undefined} />, async () => {
    assert.ok(find('button[aria-label="Menu, 1 thread needs you"]'), "one thread needs you")
  })
  await drawn(<Hub bot={hermes} place="chat" onGo={() => undefined} />, async () => {
    const menu = find('button[aria-label="Menu"]')
    assert.ok(menu, "no count, no words about one")
    assert.equal(menu.parentElement?.textContent, "", "and nothing on its corner")
  })
})

test("the face carries the live pill under it", async () => {
  await drawn(
    <Hub
      bot={hermes}
      place="chat"
      onGo={() => undefined}
      activity={<span data-live-pill>Checking calendar…</span>}
    />,
    async () => {
      const pill = find("[data-live-pill]")
      assert.ok(pill, "the pill is drawn")
      assert.ok(pill.closest(".status-pill-away"), "the pill is wrapped so it can fold away")
      assert.ok(
        pill.closest(".status-pill-away")?.parentElement?.querySelector("[data-bot-face]"),
        "in the column under the bot’s face, not elsewhere in the header",
      )
    },
  )
})
