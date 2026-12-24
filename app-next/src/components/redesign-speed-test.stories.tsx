/** Settings › Developer › Speed test: a new test's form, a test running, one finished, a contestant's sessions and a host that can't run one. */
import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"

import type { ModelMenu } from "@/chat-next/api"
import {
  EMPTY_DRAFT,
  type SpeedContestant,
  type SpeedDraft,
  type SpeedTest,
} from "@/lib/speed-test"
import { BOTS } from "./bots"
import { HubScope } from "./hub-scope"
import { SessionsSheet, SpeedForm, SpeedTestView } from "./speed-test"

const meta = {
  title: "Redesign/Molecules/Speed test",
  parameters: { layout: "padded" },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

const noop = () => undefined

const MENU: ModelMenu = {
  model: "anthropic/claude-sonnet-4.5",
  provider: "openrouter",
  providers: [
    { slug: "openrouter", name: "OpenRouter", models: ["anthropic/claude-sonnet-4.5"] },
    { slug: "anthropic", name: "Anthropic", models: ["claude-sonnet-4-5-20250929"] },
    { slug: "copilot", name: "GitHub Copilot", models: ["claude-sonnet-4.5"] },
  ],
}

const spread = (median: number, min: number, max: number, n = 5) => ({ median, min, max, n })
const NOW = Date.UTC(2026, 11, 24, 15, 0) / 1000

function contestant(
  provider: string,
  model: string,
  figures: { job: number; first: number; rate: number; cache: number | null; cost: number | null },
  passed: number,
  done = 5,
  more: Partial<SpeedContestant["summary"]> = {},
): SpeedContestant {
  const { job, first, rate, cache, cost } = figures
  return {
    provider,
    model,
    summary: {
      done,
      passed,
      counted: done,
      fell_back: 0,
      job_s: spread(job, job * 0.8, job * 1.4, passed),
      first_token_s: spread(first, first * 0.7, first * 1.9),
      tokens_per_s: spread(rate, rate * 0.85, rate * 1.1),
      cache: cache === null ? null : spread(cache, cache * 0.6, Math.min(1, cache * 1.2)),
      calls: spread(7, 6, 9),
      tokens: 120_000,
      cost_usd: cost,
      served_as: [],
      ...more,
    },
    sessions: Array.from({ length: 5 }, (_, i) => ({
      n: i + 1,
      state: i < passed ? "passed" : i < done ? "failed" : i === done ? "running" : "queued",
      started_at: NOW + i * 60,
      ended_at: i < done ? NOW + i * 60 + job + i * 3 : null,
      calls: i < done ? 7 : 0,
      check: i >= passed && i < done ? "parse_amount('12.',) wasn't refused" : undefined,
      figures:
        i < done
          ? {
              first_token_s: first + i * 0.05,
              tokens_per_s: rate - i,
              cache: cache && cache - 0.05,
            }
          : undefined,
    })),
  }
}

const FINISHED: SpeedTest = {
  id: "20261224-150000-a1b2c3",
  task: "ledger-v1",
  mode: "one",
  runs: 5,
  state: "finished",
  created_at: NOW,
  finished_at: NOW + 900,
  done: 15,
  total: 15,
  contestants: [
    contestant(
      "openrouter",
      "anthropic/claude-sonnet-4.5",
      { job: 48, first: 1.4, rate: 62, cache: 0.71, cost: 0.31 },
      5,
      5,
      {
        served_as: ["claude-sonnet-4-5-20250929"],
      },
    ),
    contestant(
      "anthropic",
      "claude-sonnet-4-5-20250929",
      { job: 39, first: 0.82, rate: 74, cache: 0.78, cost: 0.27 },
      5,
    ),
    contestant(
      "copilot",
      "claude-sonnet-4.5",
      { job: 61, first: 2.3, rate: 48, cache: null, cost: null },
      4,
      5,
      {
        fell_back: 1,
      },
    ),
  ],
}

const RUNNING: SpeedTest = {
  ...FINISHED,
  id: "20261224-160000-d4e5f6",
  state: "running",
  finished_at: null,
  done: 7,
  contestants: [
    contestant(
      "openrouter",
      "anthropic/claude-sonnet-4.5",
      { job: 47, first: 1.3, rate: 63, cache: 0.7, cost: 0.12 },
      3,
      3,
    ),
    contestant(
      "anthropic",
      "claude-sonnet-4-5-20250929",
      { job: 40, first: 0.8, rate: 75, cache: 0.75, cost: 0.1 },
      2,
      2,
    ),
    contestant(
      "copilot",
      "claude-sonnet-4.5",
      { job: 58, first: 2.1, rate: 50, cache: null, cost: null },
      2,
      2,
    ),
  ],
}

function Form({ start, busy }: { start: SpeedDraft; busy?: boolean }) {
  const [draft, setDraft] = useState(start)
  const suggestions = MENU.providers
    .filter(
      (one) => draft.contestants.length && !draft.contestants.some((c) => c.provider === one.slug),
    )
    .map((one) => ({ provider: one.slug, model: one.models[0] }))
  return (
    <SpeedForm
      draft={draft}
      menu={MENU}
      suggestions={suggestions}
      onDraft={setDraft}
      onAdd={noop}
      onStart={noop}
      busy={busy}
    />
  )
}

function Page({
  latest,
  earlier = [],
  draft = EMPTY_DRAFT,
}: {
  latest?: SpeedTest
  earlier?: SpeedTest[]
  draft?: SpeedDraft
}) {
  return (
    <HubScope bot={BOTS[0]} className="mx-auto flex w-[390px] max-w-full flex-col gap-6">
      <SpeedTestView
        latest={latest}
        earlier={earlier}
        menu={MENU}
        form={<Form start={draft} busy={latest?.state === "running"} />}
        onSessions={noop}
        onStop={noop}
        onRemove={latest?.state === "running" ? undefined : noop}
        onOpen={noop}
      />
    </HubScope>
  )
}

export const NewTest: Story = { render: () => <Page /> }

export const Picking: Story = {
  render: () => (
    <Page
      draft={{
        ...EMPTY_DRAFT,
        contestants: [{ provider: "openrouter", model: "anthropic/claude-sonnet-4.5" }],
      }}
    />
  ),
}

export const Running: Story = { render: () => <Page latest={RUNNING} earlier={[FINISHED]} /> }

export const Finished: Story = { render: () => <Page latest={FINISHED} /> }

export const Sessions: Story = {
  render: () => (
    <HubScope bot={BOTS[0]}>
      <SessionsSheet contestant={RUNNING.contestants[0]} menu={MENU} onClose={noop} />
    </HubScope>
  ),
}

export const NoPlugin: Story = {
  render: () => (
    <HubScope bot={BOTS[0]} className="mx-auto flex w-[390px] max-w-full flex-col gap-6">
      <SpeedTestView
        unsupported="Needs Gots plugin 0.173.0 or newer on this host."
        earlier={[]}
        menu={MENU}
        form={null}
        onSessions={noop}
        onStop={noop}
        onOpen={noop}
      />
    </HubScope>
  ),
}
