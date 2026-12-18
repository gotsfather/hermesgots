/**
 * How hard the bot thinks, from the composer: the chip beside +, the ladder above it, and what this
 * device keeps. The chip always names a level — the bot's own until this device picks one — and a
 * host that doesn't read a run's options draws no chip, since a control that changes nothing is worse
 * than no control (ADR 0288).
 */
import assert from "node:assert/strict"
import type { ReactNode } from "react"
import test from "node:test"

import { getSettings, saveSettings } from "@/lib/device-settings"
import { Composer } from "@/components/composer"
import { ThinkingChip } from "@/components/thinking-chip"

import { act } from "react"
import { click, find, mount, settle, until } from "./component-kit.tsx"

const CHIP = 'button[aria-label^="How hard it thinks"]'
const ROW = '[role="menuitemradio"]'

/** A host that answers `/v1/capabilities`, with or without a run's options, and its General block. */
function host({ options, effort }: { options: boolean; effort?: string }) {
  const asked: string[] = []
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input instanceof Request ? input.url : input))
    asked.push(url.pathname)
    const body = url.pathname.endsWith("/v1/capabilities")
      ? {
          features: {
            run_submission: true,
            run_events_sse: true,
            ...(options ? { model_options: true } : {}),
          },
        }
      : url.pathname.endsWith("/general")
        ? {
            general: {
              fields: [
                {
                  key: "agent.reasoning_effort",
                  kind: "pick",
                  section: "",
                  options: ["", "low", "medium", "high", "xhigh"],
                },
              ],
              values: effort ? { "agent.reasoning_effort": effort } : {},
            },
          }
        : {}
    return new Response(JSON.stringify(body), {
      headers: { "content-type": "application/json" },
    })
  }) as typeof fetch
  return { asked }
}

const box = (chip: ReactNode) => <Composer botName="Hermes" value="" tools={chip} />

test("the chip names the level in effect, and a pick is this device's own", async () => {
  host({ options: true, effort: "high" })
  await saveSettings({ thinking: undefined })
  await mount(box(<ThinkingChip server="http://level.test" apiKey="k" />), async () => {
    await until(() => find(CHIP) !== null, "the thinking chip")
    await until(
      () => /High/.test(find(CHIP)?.getAttribute("aria-label") ?? ""),
      "the bot's own level, read off its settings",
    )
    assert.equal(find(ROW), null, "no list stands before it is asked for")

    await click(find(CHIP))
    await until(() => find(ROW) !== null, "the ladder above the chip")
    const rows = [...document.querySelectorAll(ROW)]
    assert.equal(rows.length, 8, "eight levels, and no row that means the bot's own")
    assert.equal(
      rows.filter((one) => one.getAttribute("aria-checked") === "true").length,
      1,
      "one level is ticked",
    )
    assert.match(
      rows.find((one) => one.getAttribute("aria-checked") === "true")?.textContent ?? "",
      /^High/,
      "and it is the one in effect",
    )

    const low = rows.find((one) => (one.textContent ?? "").startsWith("Low"))
    assert.ok(low, "Low is one of them")
    await click(low ?? null)
    await until(
      () => /Low/.test(find(CHIP)?.getAttribute("aria-label") ?? ""),
      "the chip to name the pick",
    )
    assert.equal((await getSettings()).thinking, "low", "and the device to keep it")
  })
  await saveSettings({ thinking: undefined })
})

test("a bot that never set a level shows Hermes's own, and picks still ride", async () => {
  host({ options: true })
  await saveSettings({ thinking: undefined })
  await mount(box(<ThinkingChip server="http://level-plain.test" apiKey="k" />), async () => {
    await until(
      () => /Medium/.test(find(CHIP)?.getAttribute("aria-label") ?? ""),
      "the level Hermes runs when nothing is set",
    )
  })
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

test("the level chip belongs to the row the words make, not to the collapsed box", async () => {
  host({ options: true, effort: "high" })
  await saveSettings({ thinking: undefined })
  await mount(
    <Composer botName="Hermes" value="" tools={<ThinkingChip server="http://spread.test" apiKey="k" />} toolsWhen="spread" />,
    async () => {
      await until(
        () => find(CHIP) === null,
        "no chip while the box is one row",
      )
      assert.ok(find('[aria-label="Send"]'), "Send is still there, collapsed")
      assert.ok(find('[aria-label="Talk"]'), "and the mic")

      const field = find("[data-slot='composer-field'] textarea") as HTMLTextAreaElement
      await act(async () => {
        field.focus()
        field.dispatchEvent(new Event("focusin", { bubbles: true }))
      })
      await settle()
      await until(() => find(CHIP) !== null, "the chip arrives with the words' own row")
      assert.equal(
        document.querySelectorAll(CHIP).length,
        1,
        "and one chip, not two",
      )
    },
  )
})
