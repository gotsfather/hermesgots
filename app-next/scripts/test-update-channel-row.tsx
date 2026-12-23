/**
 * Settings › Updates (ADR 0311): the Mac app's choice between the dated releases and every merge.
 * The row is the shell's answer — none where there's no channel to pick — and a pick goes to the
 * shell before the row says it.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { UpdateChannelRow } from "@/components/update-channel-row"
import type { UpdateChannel } from "@/lib/desktop"
import { click, mount, settle, until } from "./component-kit"

const rowNamed = (words: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.includes(words)) ?? null

test("no channel, no row: a browser or a Mac build that doesn't update itself", async () => {
  await mount(
    <UpdateChannelRow read={async () => undefined} write={async () => undefined} />,
    async () => {
      await settle()
      assert.equal(rowNamed("Updates"), null)
    },
  )
})

test("the row says the channel, and a pick reaches the shell", async () => {
  const picked: UpdateChannel[] = []
  const read = async () => "releases" as const
  const write = async (channel: UpdateChannel) => {
    picked.push(channel)
  }
  await mount(<UpdateChannelRow read={read} write={write} />, async () => {
    await until(() => rowNamed("Updates") !== null, "the Updates row")
    assert.match(rowNamed("Updates")?.textContent ?? "", /Releases/)
    await click(rowNamed("Updates"))
    await until(() => rowNamed("Latest build") !== null, "the channel sheet")
    await click(rowNamed("Latest build"))
    await until(() => /Latest build/.test(rowNamed("Updates")?.textContent ?? ""), "the new value")
    assert.deepEqual(picked, ["latest"])
  })
})
