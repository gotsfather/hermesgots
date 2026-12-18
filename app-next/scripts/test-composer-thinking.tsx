/**
 * How hard the bot thinks, from the composer: the chip beside +, the ladder under it, and what this
 * device keeps. A host that doesn't read a run's options draws no chip, since a control that changes
 * nothing is worse than no control (ADR 0288).
 */
import assert from "node:assert/strict"
import type { ReactNode } from "react"
import test from "node:test"

import { getSettings, saveSettings } from "@/lib/device-settings"
import { Composer } from "@/components/composer"
import { ThinkingChip } from "@/components/thinking-chip"

import { click, find, mount, until } from "./component-kit.tsx"

const CHIP = 'button[aria-label^="How hard it thinks"]'

/** A host that answers `/v1/capabilities`, with or without a run's options. */
function host({ options }: { options: boolean }) {
  const asked: string[] = []
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input instanceof Request ? input.url : input))
    asked.push(url.pathname)
    if (url.pathname.endsWith("/v1/capabilities"))
      return new Response(
        JSON.stringify({
          features: {
            run_submission: true,
            run_events_sse: true,
            ...(options ? { model_options: true } : {}),
          },
        }),
        { headers: { "content-type": "application/json" } },
      )
    return new Response("{}", { headers: { "content-type": "application/json" } })
  }) as typeof fetch
  return { asked }
}

const box = (chip: ReactNode) => (
  <Composer botName="Hermes" value="" tools={chip} />
)

test("a host that reads a run's options offers the level, and a pick is the device's own", async () => {
  host({ options: true })
  await mount(box(<ThinkingChip server="http://level.test" apiKey="k" />), async () => {
    await until(() => find(CHIP) !== null, "the thinking chip")
    assert.match(find(CHIP)?.textContent ?? "", /Thinking/, "a device that never picked names the bot's own")

    await click(find(CHIP))
    await until(() => find('[role="radio"]') !== null, "the ladder")
    const high = [...document.querySelectorAll('[role="radio"]')].find((one: Element) =>
      (one.textContent ?? "").startsWith("High"),
    )
    assert.ok(high, "High is one of the levels")
    await click(high)
    await until(() => Boolean(find(CHIP)?.textContent?.includes("High")), "the chip to name the pick")
    assert.equal((await getSettings()).thinking, "high", "and the device to keep it")
    assert.match(find(CHIP)?.textContent ?? "", /High/, "and the chip to name it")
  })
  await saveSettings({ thinking: undefined })
})

test("a host that reads no options draws no chip", async () => {
  host({ options: false })
  await mount(box(<ThinkingChip server="http://level-off.test" apiKey="k" />), async () => {
    // A beat for the probe to answer, then nothing: the chip is how a host that can't take a level
    // is told apart from one that hasn't answered yet.
    await new Promise((resolve) => setTimeout(resolve, 150))
    assert.equal(find(CHIP), null, "no chip where the host ignores the field")
  })
})
