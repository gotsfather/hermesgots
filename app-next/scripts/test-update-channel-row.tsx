/**
 * Settings › Updates (ADR 0311): the Mac app's choice between Stable, the dated releases, and
 * Latest, every merge. The row is the shell's answer — none where there's no channel to pick — and
 * a pick goes to the shell before the row says it.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { UpdateChannelRow } from "@/components/update-channel-row"
import type { UpdateChannel } from "@/lib/desktop"
import { click, find, mount, settle, until } from "./component-kit"

const trigger = () => find('[aria-label^="Update channel"]')
const option = (words: string) =>
  [...document.querySelectorAll('[role="menuitemradio"]')].find((item) =>
    item.textContent?.startsWith(words),
  ) ?? null

test("no channel, no row: a browser or a Mac build that doesn't update itself", async () => {
  await mount(
    <UpdateChannelRow read={async () => undefined} write={async () => undefined} />,
    async () => {
      await settle()
      assert.equal(trigger(), null)
    },
  )
})

test("the row's dropdown says the channel, and a pick reaches the shell", async () => {
  const picked: UpdateChannel[] = []
  const read = async () => "stable" as const
  const write = async (channel: UpdateChannel) => {
    picked.push(channel)
  }
  await mount(<UpdateChannelRow read={read} write={write} />, async () => {
    await until(() => trigger() !== null, "the channel dropdown")
    assert.equal(trigger()?.textContent, "Stable")
    assert.equal(
      trigger()?.getAttribute("aria-label"),
      "Update channel: Stable",
      "named with its pick",
    )
    await click(trigger())
    await until(() => option("Latest") !== null, "the channel menu")
    await click(option("Latest"))
    await until(() => trigger()?.textContent === "Latest", "the new value")
    assert.deepEqual(picked, ["latest"])
    assert.equal(trigger()?.getAttribute("aria-label"), "Update channel: Latest")
  })
})

test("the check button asks the shell once, and is busy until it answers", async () => {
  let checks = 0
  let answer: (version: string | undefined) => void = () => undefined
  const check = () => {
    checks += 1
    return new Promise<string | undefined>((resolve) => {
      answer = resolve
    })
  }
  const button = () => find('[aria-label$="for updates"]')
  await mount(
    <UpdateChannelRow read={async () => "latest"} write={async () => undefined} check={check} />,
    async () => {
      await until(() => button() !== null, "the check button")
      assert.equal(button()?.getAttribute("aria-label"), "Check for updates")
      await click(button())
      await until(() => button()?.getAttribute("aria-busy") === "true", "checking")
      assert.equal(button()?.getAttribute("aria-label"), "Checking for updates")
      await click(button())
      assert.equal(checks, 1, "a second press while checking starts no second check")
      answer(undefined)
      await until(() => button()?.getAttribute("aria-busy") === "false", "the check's end")
      await click(button())
      assert.equal(checks, 2, "a check after the last one ended runs")
      answer("0.2.0")
    },
  )
})
