/**
 * What each bot's runs are doing (`GET /runs/live`): sessions in flight, what waits on the reader and
 * why, helpers still at work, and when each run last ended. Polled every few seconds for the bots a
 * screen watches, one poll per bot however many screens ask.
 */
import { useEffect, useSyncExternalStore } from "react"

import type { Profile } from "@/lib/db"
import { READ_TIMEOUT_MS, RUNS_MS } from "@/lib/freshness"
import { pluginCall } from "@/lib/plugin-info"

/** Why a session waits on the reader. */
export type WaitingReason =
  | { kind: "question"; count: number }
  | { kind: "approval"; command?: string }
  | { kind: "plan" }
  | { kind: "stalled"; reason: string }

export interface LiveRuns {
  /** Sessions with a run in flight, by Hermes session id. */
  running: Set<string>
  waiting: Record<string, WaitingReason & { project?: string }>
  subagents: Record<string, number>
  /** When each session's run last really ended, in ms; what the unread dot reads. */
  ended: Record<string, number>
}

export const NO_RUNS: LiveRuns = { running: new Set(), waiting: {}, subagents: {}, ended: {} }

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
  const running = new Set(
    Object.entries(object(raw.sessions))
      .filter(([, status]) => status === "running" || status === "waiting_for_approval")
      .map(([id]) => id),
  )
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
  return { running, waiting, subagents: counts(raw.subagents), ended: counts(raw.ended) }
}

const answers = new Map<string, LiveRuns>()
const watchers = new Map<string, { count: number; timer?: ReturnType<typeof setTimeout> }>()
const listeners = new Set<() => void>()
let version = 0

function announce() {
  version += 1
  for (const listener of listeners) listener()
}

const known = new Map<string, Profile>()

async function poll(first: Profile) {
  const watch = watchers.get(first.id)
  if (!watch) return
  const bot = known.get(first.id) ?? first
  if (document.visibilityState === "visible")
    try {
      const body = await pluginCall({ baseUrl: bot.baseUrl, apiKey: bot.apiKey }, "/runs/live", {
        signal: AbortSignal.timeout(READ_TIMEOUT_MS),
      })
      answers.set(bot.id, parseLiveRuns(body))
      announce()
    } catch {
      // An older plugin or an unreachable host: the last answer stands until one comes.
    }
  const still = watchers.get(bot.id)
  if (still) still.timer = setTimeout(() => void poll(bot), RUNS_MS)
}

/** Asks for this bot's runs again now, after the reader did something that moves one. */
export function refreshRuns(bot: Profile) {
  const watch = watchers.get(bot.id)
  if (!watch) return
  clearTimeout(watch.timer)
  void poll(bot)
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
        watchers.set(bot.id, { count: 1 })
        void poll(bot)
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
      }
    }
  }, [key])
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => version,
  )
  return new Map(bots.map((bot) => [bot.id, answers.get(bot.id) ?? NO_RUNS]))
}
