/**
 * Developer's Speed test as drawn: the form offers the first pick's model on the host's other
 * providers and takes one in a tap, Start waits for a pick and for a running test, and the results
 * name each figure's one leader.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { useState } from "react"

import type { ModelMenu } from "@/chat-next/api"
import { SpeedForm, SpeedResults } from "@/components/speed-test"
import { EMPTY_DRAFT, sameModelElsewhere, type SpeedDraft, type SpeedTest } from "@/lib/speed-test"
import { click, mount, settle } from "./component-kit"

const MENU: ModelMenu = {
  providers: [
    { slug: "openrouter", name: "OpenRouter", models: ["anthropic/claude-sonnet-4.5"] },
    { slug: "anthropic", name: "Anthropic", models: ["claude-sonnet-4-5-20250929"] },
  ],
}

const button = (name: string) =>
  [...document.querySelectorAll("button")].find(
    (one) => one.getAttribute("aria-label") === name || one.textContent?.trim().startsWith(name),
  ) ?? null

function Form({ busy, seen }: { busy?: boolean; seen: SpeedDraft[] }) {
  const [draft, setDraft] = useState<SpeedDraft>(EMPTY_DRAFT)
  seen.push(draft)
  return (
    <SpeedForm
      draft={draft}
      menu={MENU}
      suggestions={sameModelElsewhere(MENU, draft.contestants)}
      onDraft={setDraft}
      onAdd={() =>
        setDraft({
          ...draft,
          contestants: [{ provider: "openrouter", model: "anthropic/claude-sonnet-4.5" }],
        })
      }
      onStart={() => undefined}
      busy={busy}
    />
  )
}

test("a pick offers the same model elsewhere, a tap adds it, and a remove takes it off", async () => {
  const seen: SpeedDraft[] = []
  await mount(<Form seen={seen} />, async () => {
    await settle()
    assert.equal((button("Start test") as HTMLButtonElement).disabled, true, "nothing picked yet")
    await click(button("Add a model"))
    await click(button("Add Anthropic"))
    const last = seen.at(-1)!
    assert.deepEqual(
      last.contestants.map((one) => one.provider),
      ["openrouter", "anthropic"],
    )
    assert.equal(button("Add Anthropic"), null, "a provider picked is offered no more")
    assert.equal((button("Start test") as HTMLButtonElement).disabled, false)
    await click(button("Remove Anthropic"))
    assert.deepEqual(
      seen.at(-1)!.contestants.map((one) => one.provider),
      ["openrouter"],
    )
    await click(button("More"))
    assert.equal(seen.at(-1)!.runs, 6)
  })
})

test("Start waits while a test runs", async () => {
  await mount(<Form seen={[]} busy />, async () => {
    await click(button("Add a model"))
    assert.equal((button("Start test") as HTMLButtonElement).disabled, true)
  })
})

const spread = (median: number) => ({ median, min: median, max: median, n: 1 })
const summary = (job: number, passed: number) => ({
  done: 1,
  passed,
  counted: 1,
  fell_back: 0,
  job_s: spread(job),
  first_token_s: null,
  tokens_per_s: null,
  cache: null,
  calls: null,
  tokens: 0,
  cost_usd: null,
  served_as: [],
})

test("each figure's one leader is bold and named for a screen reader", async () => {
  const done: SpeedTest = {
    id: "t",
    task: "ledger-v1",
    mode: "one",
    runs: 1,
    state: "finished",
    created_at: 0,
    finished_at: 1,
    done: 2,
    total: 2,
    contestants: [
      { provider: "openrouter", model: "m", summary: summary(30, 1) },
      { provider: "anthropic", model: "m", summary: summary(20, 1) },
    ],
  }
  await mount(<SpeedResults test={done} menu={MENU} onSessions={() => undefined} />, async () => {
    await settle()
    const best = [...document.querySelectorAll("[data-speed-row]")].filter((row) =>
      row.textContent?.includes("(best)"),
    )
    assert.equal(best.length, 1, "passed ties, so only job time has a leader")
    assert.match(best[0].textContent ?? "", /Anthropic.*20 s/)
    assert.equal(
      document.querySelector("[data-speed-test]")?.getAttribute("data-speed-test"),
      "finished",
    )
  })
})
