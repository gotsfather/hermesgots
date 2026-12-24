/**
 * Settings › Developer › Speed test: the same coding job given to one model on several providers,
 * run, timed and checked on the bot's host (`plugin/speed_test.py`, ADR 0330). This holds the
 * answer's shape and the pure rules the page draws by: which providers serve the same
 * model, what each figure is written as and which contestant leads it. Import-free, so the unit
 * tier runs it; the routes are `speed-test-host.ts`.
 */
import type { ModelMenu } from "@/chat-next/api"
import type { ModelChoice } from "@/lib/db"

export const SPEED_TEST_FEATURE = "speed_test"
export const DEFAULT_RUNS = 5
export const MAX_RUNS = 10
export const MAX_CONTESTANTS = 6

export type SpeedMode = "one" | "side"
export type SpeedState = "running" | "finished" | "stopped" | "interrupted"
export type SessionState =
  "queued" | "running" | "checking" | "passed" | "failed" | "error" | "stopped"

/** A figure over a contestant's sessions: the middle one and the ends. */
export interface Spread {
  median: number
  min: number
  max: number
  n: number
}

export interface SpeedSummary {
  done: number
  passed: number
  counted: number
  fell_back: number
  job_s: Spread | null
  first_token_s: Spread | null
  tokens_per_s: Spread | null
  cache: Spread | null
  calls: Spread | null
  tokens: number
  cost_usd: number | null
  served_as: string[]
}

export interface SpeedSession {
  n: number
  state: SessionState
  error?: string
  check?: string
  reply?: string
  started_at?: number | null
  ended_at?: number | null
  fell_back?: boolean
  cost_usd?: number | null
  calls?: number
  figures?: { first_token_s: number | null; tokens_per_s: number | null; cache: number | null }
}

export interface SpeedContestant extends ModelChoice {
  summary: SpeedSummary
  sessions?: SpeedSession[]
}

export interface SpeedTest {
  id: string
  task: string
  mode: SpeedMode
  runs: number
  state: SpeedState
  created_at: number
  finished_at: number | null
  done: number
  total: number
  contestants: SpeedContestant[]
}

export interface SpeedDraft {
  contestants: ModelChoice[]
  runs: number
  mode: SpeedMode
}

export const EMPTY_DRAFT: SpeedDraft = { contestants: [], runs: DEFAULT_RUNS, mode: "one" }

// --- the same model elsewhere -------------------------------------------------------------------

/**
 * A model id as every provider might spell it: the last path segment, lower case, dots as dashes,
 * without a `:variant` or a trailing date. `anthropic/claude-sonnet-4.5` and
 * `claude-sonnet-4-5-20250929` are both `claude-sonnet-4-5`.
 */
export function modelKey(id: string) {
  const last = id.split("/").pop() ?? id
  return last
    .toLowerCase()
    .replace(/:.*$/, "")
    .replace(/\./g, "-")
    .replace(/-(\d{8}|\d{4}-\d{2}-\d{2})$/, "")
}

/** The other providers on the host that list the first contestant's model, by any spelling. */
export function sameModelElsewhere(menu: ModelMenu | null | undefined, picked: ModelChoice[]) {
  const first = picked[0]
  if (!menu || !first) return []
  const key = modelKey(first.model)
  const taken = new Set(picked.map((one) => one.provider))
  return menu.providers.flatMap((provider) => {
    if (taken.has(provider.slug)) return []
    const model = provider.models.find((one) => modelKey(one) === key)
    return model ? [{ provider: provider.slug, model }] : []
  })
}

export function providerName(menu: ModelMenu | null | undefined, slug: string) {
  return menu?.providers.find((one) => one.slug === slug)?.name ?? slug
}

// --- words ---------------------------------------------------------------------------------------

export function formatSeconds(s: number) {
  if (s < 10) return `${s.toFixed(s < 1 ? 2 : 1)} s`
  if (s < 60) return `${Math.round(s)} s`
  const m = Math.floor(s / 60)
  const rest = Math.round(s - m * 60)
  return rest ? `${m} min ${rest} s` : `${m} min`
}

export const formatRate = (r: number) => `${r < 10 ? r.toFixed(1) : Math.round(r)} tok/s`
export const formatShare = (f: number) => `${Math.round(f * 100)}%`
export function formatCost(usd: number) {
  if (usd === 0) return "$0"
  if (usd < 0.01) return `$${usd.toFixed(4)}`
  return `$${usd.toFixed(usd < 1 ? 3 : 2)}`
}

/** The lowest and highest of a figure, its unit said once where both ends share it: "53–68 tok/s". */
export function rangeWords(spread: Spread, words: (n: number) => string) {
  if (spread.n < 2 || spread.min === spread.max) return undefined
  const low = words(spread.min)
  const high = words(spread.max)
  const unit = [" tok/s", "%", " s"].find((one) => low.endsWith(one) && high.endsWith(one))
  const minutes = low.includes(" min") || high.includes(" min")
  const bare = unit && !minutes ? low.slice(0, -unit.length) : low
  return `${bare}–${high}`
}

/** The figures a test is compared on, in the order the page draws them. */
export const METRICS = [
  { id: "job_s", title: "Job time", better: "low", words: formatSeconds },
  { id: "first_token_s", title: "First token", better: "low", words: formatSeconds },
  { id: "tokens_per_s", title: "Output speed", better: "high", words: formatRate },
  { id: "cache", title: "Cache reads", better: "high", words: formatShare },
] as const

export type MetricId = (typeof METRICS)[number]["id"]

/**
 * Which contestant leads a figure: the index of the best median, or none where fewer than two
 * contestants have one, or where two share it.
 */
export function leader(contestants: SpeedContestant[], id: MetricId, better: "low" | "high") {
  const values = contestants.map((one) => one.summary[id]?.median)
  const known = values.filter((v): v is number => v !== undefined)
  if (known.length < 2) return undefined
  const best = better === "low" ? Math.min(...known) : Math.max(...known)
  const at = values.flatMap((v, i) => (v === best ? [i] : []))
  return at.length === 1 ? at[0] : undefined
}

/** The leader of the pass count, on the same terms. */
export function passLeader(contestants: SpeedContestant[]) {
  if (contestants.length < 2) return undefined
  const counts = contestants.map((one) => one.summary.passed)
  const best = Math.max(...counts)
  const at = counts.flatMap((v, i) => (v === best ? [i] : []))
  return at.length === 1 && best > 0 ? at[0] : undefined
}

export function stateWords(test: Pick<SpeedTest, "state" | "done" | "total">) {
  if (test.state === "running") return `Running · ${test.done} of ${test.total}`
  if (test.state === "finished") return "Finished"
  if (test.state === "stopped") return "Stopped"
  return "Interrupted"
}

export const SESSION_WORDS: Record<SessionState, string> = {
  queued: "Waiting",
  running: "Running",
  checking: "Checking",
  passed: "Passed",
  failed: "Failed the check",
  error: "Didn't finish",
  stopped: "Stopped",
}

/** A session's figures on one line, the ones it has. */
export function sessionLine(one: SpeedSession) {
  const parts: string[] = []
  if (typeof one.started_at === "number" && typeof one.ended_at === "number")
    parts.push(formatSeconds(one.ended_at - one.started_at))
  if (one.calls) parts.push(`${one.calls} ${one.calls === 1 ? "call" : "calls"}`)
  const f = one.figures
  if (f?.first_token_s != null) parts.push(`${formatSeconds(f.first_token_s)} first token`)
  if (f?.tokens_per_s != null) parts.push(formatRate(f.tokens_per_s))
  if (f?.cache != null) parts.push(`${formatShare(f.cache)} cached`)
  return parts.join(" · ")
}

/** How many sessions a draft would run. */
export const sessionCount = (draft: SpeedDraft) => draft.contestants.length * draft.runs

/** A test named by its model where every contestant runs the same one, else by its providers. */
export function testTitle(test: SpeedTest, menu: ModelMenu | null | undefined) {
  const models = [...new Set(test.contestants.map((one) => one.model.split("/").pop()))]
  const count = test.contestants.length
  return models.length === 1
    ? `${models[0]} · ${count} ${count === 1 ? "provider" : "providers"}`
    : test.contestants.map((one) => providerName(menu, one.provider)).join(", ")
}
