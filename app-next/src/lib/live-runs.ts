/**
 * What each bot's runs are doing (`GET /runs/live`): sessions in flight, what waits on the reader and
 * why, helpers still at work, and when each run last ended. Polled every few seconds for the bots a
 * screen watches, one poll per bot however many screens ask.
 */
import { useEffect, useSyncExternalStore } from "react"

import type { Profile } from "@/lib/db"
import { equal } from "@/lib/equal"
import { READ_TIMEOUT_MS, RUNS_MS } from "@/lib/freshness"
import { pluginCall } from "@/lib/plugin-info"

/** Why a session waits on the reader. */
export type WaitingReason =
  | { kind: "question"; count: number }
  | { kind: "approval"; command?: string }
  | { kind: "plan" }
  | { kind: "stalled"; reason: string }

export interface LiveRuns {
  /** Sessions with a turn in flight, by Hermes session id. */
  running: Set<string>
  /** The run in flight for each session, by Hermes session id, so a chat can join it. */
  runs: Record<string, string>
  /** Sessions whose run is held on a command approval, which waits on the reader. */
  approval: Set<string>
  waiting: Record<string, WaitingReason & { project?: string }>
  subagents: Record<string, number>
  /** Sessions between a helper ending and the wake turn it starts, still working. */
  waking: Record<string, number>
  /** When each session's run last really ended, in ms; what the unread dot reads. */
  ended: Record<string, number>
}

export const NO_RUNS: LiveRuns = {
  running: new Set(),
  runs: {},
  approval: new Set(),
  waiting: {},
  subagents: {},
  waking: {},
  ended: {},
}

/** A wait's one sentence, as every list that draws a waiting row says it. */
export function reasonText(reason: WaitingReason) {
  if (reason.kind === "question")
    return reason.count > 1 ? `${reason.count} questions to answer` : "Awaiting your answer"
  if (reason.kind === "approval") {
    const command = reason.command?.split("\n")[0].trim()
    return command ? `Approve ${command}` : "Needs approval to run a command"
  }
  if (reason.kind === "stalled") return reason.reason
  if (reason.kind === "plan") return "Plan ready for review"
  return "Needs you"
}

const object = (value: unknown) =>
  value && typeof value === "object" ? (value as Record<string, unknown>) : {}

/** Reads the plugin's answer, keeping only what this build knows how to say. */
export function parseLiveRuns(body: unknown): LiveRuns {
  const raw = object(body)
  const sessions = Object.entries(object(raw.sessions))
  const holding = (status: string) =>
    new Set(sessions.filter(([, said]) => said === status).map(([id]) => id))
  const running = holding("running")
  const approval = holding("waiting_for_approval")
  const waiting: LiveRuns["waiting"] = {}
  for (const [id, value] of Object.entries(object(raw.waiting))) {
    const wait = object(value)
    const project = typeof wait.project === "string" ? wait.project : undefined
    if (wait.kind === "question")
      waiting[id] = {
        kind: "question",
        count: typeof wait.count === "number" ? wait.count : 1,
        project,
      }
    else if (wait.kind === "approval")
      waiting[id] = {
        kind: "approval",
        command: typeof wait.command === "string" ? wait.command : undefined,
        project,
      }
    else if (wait.kind === "plan") waiting[id] = { kind: "plan", project }
    else if (wait.kind === "stalled")
      waiting[id] = {
        kind: "stalled",
        reason: typeof wait.reason === "string" ? wait.reason : "AFK stopped.",
        project,
      }
  }
  const counts = (value: unknown) =>
    Object.fromEntries(
      Object.entries(object(value)).filter(
        (entry): entry is [string, number] => typeof entry[1] === "number" && entry[1] > 0,
      ),
    )
  const runs: Record<string, string> = {}
  for (const [id, run] of Object.entries(object(raw.run_ids))) {
    if (typeof run === "string" && run) runs[id] = run
  }
  return {
    running,
    runs,
    approval,
    waiting,
    subagents: counts(raw.subagents),
    waking: counts(raw.waking),
    ended: counts(raw.ended),
  }
}

function sameSet(a: Set<string>, b: Set<string>) {
  if (a.size !== b.size) return false
  for (const item of a) if (!b.has(item)) return false
  return true
}

/** Whether two live-runs snapshots carry the same state, so identical polls announce nothing. */
export function sameLiveRuns(a: LiveRuns | undefined, b: LiveRuns): boolean {
  if (!a) return false
  return (
    sameSet(a.running, b.running) &&
    sameSet(a.approval, b.approval) &&
    equal(a.runs, b.runs) &&
    equal(a.waiting, b.waiting) &&
    equal(a.subagents, b.subagents) &&
    equal(a.waking, b.waking) &&
    equal(a.ended, b.ended)
  )
}

const answers = new Map<string, LiveRuns>()
interface Watch {
  count: number
  timer?: ReturnType<typeof setTimeout>
  /** Bumped by every new chain, so an older poll still in flight doesn't schedule a second one. */
  chain: number
}

const watchers = new Map<string, Watch>()
const listeners = new Set<() => void>()

function subscribeRuns(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function announce() {
  for (const listener of listeners) listener()
}

const known = new Map<string, Profile>()

async function poll(first: Profile, chain: number) {
  const ours = () => {
    const watch = watchers.get(first.id)
    return watch && watch.chain === chain ? watch : undefined
  }
  if (!ours()) return
  const bot = known.get(first.id) ?? first
  if (document.visibilityState === "visible")
    try {
      const body = await pluginCall({ baseUrl: bot.baseUrl, apiKey: bot.apiKey }, "/runs/live", {
        signal: AbortSignal.timeout(READ_TIMEOUT_MS),
      })
      if (!ours()) return
      const next = parseLiveRuns(body)
      if (!sameLiveRuns(answers.get(bot.id), next)) {
        answers.set(bot.id, next)
        announce()
      }
    } catch {
      // An older plugin or an unreachable host: the last answer stands until one comes.
    }
  const still = ours()
  if (!still) return
  clearTimeout(still.timer)
  still.timer = setTimeout(() => void poll(bot, chain), RUNS_MS)
}

/** Starts a fresh poll chain for a watched bot, retiring the one before it. */
function restart(bot: Profile) {
  const watch = watchers.get(bot.id)
  if (!watch) return
  clearTimeout(watch.timer)
  watch.chain += 1
  void poll(bot, watch.chain)
}

/** Asks for this bot's runs again now, after the reader did something that moves one. */
export function refreshRuns(bot: Profile) {
  restart(bot)
}

const EMPTY_RUNS = new Map<string, LiveRuns>()
const snapshots = new Map<string, { from: (LiveRuns | undefined)[]; map: Map<string, LiveRuns> }>()

function snapshotFor(key: string): Map<string, LiveRuns> {
  if (!key) return EMPTY_RUNS
  const ids = key.split(",")
  const cached = snapshots.get(key)
  if (
    cached &&
    cached.from.length === ids.length &&
    ids.every((id, i) => cached.from[i] === answers.get(id))
  )
    return cached.map
  const from = ids.map((id) => answers.get(id))
  const map = new Map(ids.map((id, i) => [id, from[i] ?? NO_RUNS]))
  snapshots.set(key, { from, map })
  return map
}

/** The runs of the bots named, polled while the calling screen shows. */
export function useLiveRuns(bots: Profile[]): Map<string, LiveRuns> {
  const key = bots.map((bot) => bot.id).join(",")
  // The newest copy of each bot, so a poll reads its current address and key.
  for (const bot of bots) known.set(bot.id, bot)
  // Keyed by the bots' ids: a new array of the same bots is the same watch.
  useEffect(() => {
    const watching = key ? key.split(",") : []
    for (const id of watching) {
      const bot = known.get(id)
      if (!bot) continue
      const watch = watchers.get(bot.id)
      if (watch) watch.count += 1
      else {
        watchers.set(bot.id, { count: 1, chain: 0 })
        restart(bot)
      }
    }
    return () => {
      for (const id of watching) {
        const watch = watchers.get(id)
        if (!watch) continue
        watch.count -= 1
        if (watch.count > 0) continue
        clearTimeout(watch.timer)
        watchers.delete(id)
        // Nothing watches this bot now. Its copy and last answer go too, unless a screen takes it up
        // again soon, as moving between places does, so a removed bot leaves nothing behind.
        setTimeout(() => {
          if (watchers.has(id)) return
          known.delete(id)
          answers.delete(id)
          for (const k of snapshots.keys()) if (k.split(",").includes(id)) snapshots.delete(k)
        }, RUNS_MS)
      }
    }
  }, [key])
  return useSyncExternalStore(subscribeRuns, () => snapshotFor(key))
}
