/**
 * This device's record of what the Routines row's dot knows: whether any routine of each bot was
 * failing at the last answer, and the moment of the answer that wrote it. It is the device's own, one
 * `deviceRecord` (`store.ts`): read once, written whole, subscribe-able so the sidebar re-draws when
 * an answer lands — and it never reaches the account.
 *
 * The dot is a state rather than news (ADR 0199): opening the Routines screen does not clear it. It
 * is learned two ways, both writing here — the screen's own reads as they land (`noteRoutineState`,
 * called by the routines reads door) and a slow pass that asks every enabled bot for its jobs alone,
 * no more than once every `ROUTINE_DOT_MS` (`passRoutineDot`, run by the sidebar).
 *
 * A bot that did not answer keeps the entry it had: on a phone that lost its signal, silence must not
 * read as recovery. A pass that got no answer at all still moves the record's moment, since the
 * asking is what its pace measures, not success. And a bot this device no longer enables stops
 * counting even while its stored entry still says failing — the dot is a fact about the bots the app
 * draws now.
 */

import { useLiveQuery } from "dexie-react-hooks"

import { isFailing, syncJobs } from "./cron.ts"
import { listEnabledProfiles, type Profile } from "./db.ts"
import { ROUTINE_DOT_MS } from "./freshness.ts"
import type { CronJob } from "./hermes.ts"
import { usePoll } from "./poll.ts"
import { deviceRecord } from "./store.ts"

export const KEY = "gots:routine-failing"

/** What the Routines row says where it cannot draw its dot: a state, not news (ADR 0199). */
export const ROUTINE_FAILING = "A routine is failing"

/** What this device last answered about each bot's routines, and when. */
export interface DotRecord {
  /** The moment of the answer that wrote the record; zero where this device never had one. */
  at: number
  /** Per bot, whether any of its jobs was failing at that bot's last answer. */
  failing: Record<string, boolean>
}

const nothing = (): DotRecord => ({ at: 0, failing: {} })

/**
 * The record as it is stored, or as it was handed over: a readable moment and the bot entries this
 * build understands, kept; anything else is no claim at all rather than a guess. Never throws.
 */
export function parseRecord(stored: string | null): DotRecord {
  try {
    const value: unknown = JSON.parse(stored ?? "{}")
    if (!value || typeof value !== "object" || Array.isArray(value)) return nothing()
    const { at, failing } = value as { at?: unknown; failing?: unknown }
    const record: DotRecord = {
      at: typeof at === "number" && Number.isFinite(at) && at > 0 ? at : 0,
      failing: {},
    }
    if (failing && typeof failing === "object" && !Array.isArray(failing)) {
      for (const [botId, failingNow] of Object.entries(failing)) {
        if (typeof failingNow === "boolean") record.failing[botId] = failingNow
      }
    }
    return record
  } catch {
    return nothing()
  }
}

const record = deviceRecord(KEY, parseRecord, nothing)

const write = record.set

/**
 * Whether a pass is due: this device never asked, or the record's own moment is a full pace old.
 * `at` is the answer's moment and not a timer's, so a read the screen made postpones the pass just
 * as the pass's own last answer does.
 */
export function isStale(record: DotRecord, now = Date.now()): boolean {
  return record.at <= 0 || now - record.at >= ROUTINE_DOT_MS
}

/** Whether any of these bots — the enabled ones the app draws — is failing by the record. */
export function failingIn(record: DotRecord, enabledIds: readonly string[]): boolean {
  return enabledIds.some((botId) => record.failing[botId] === true)
}

/**
 * The record these answers leave: each answer replaces its bot's entry, a bot left out keeps the one
 * it had, and the moment becomes this answer's. No bot outside `answers` is touched.
 */
export function withAnswers(
  record: DotRecord,
  answers: Readonly<Record<string, boolean>>,
  now: number,
): DotRecord {
  return { at: now, failing: { ...record.failing, ...answers } }
}

/** Every answer this device holds, as one snapshot; a write gives a new one. */
export const routineDotSnapshot = (): DotRecord => record.get()

/**
 * Record what one bot's read just answered: whether any of its jobs is failing now. The routines
 * reads door calls this after a successful read, and `at` is that answer's moment — what a screen
 * has just seen postpones the slow pass as surely as the pass's own answer would.
 */
export function noteRoutineState(botId: string, jobs: readonly CronJob[], at = Date.now()) {
  write(withAnswers(record.get(), { [botId]: jobs.some(isFailing) }, at))
}

/** How a pass reads one bot's jobs, and what it calls the hour: both a seam a test drives. */
export interface PassOptions {
  /** The jobs-only read; `syncJobs`'s own unless a caller hands over another. */
  read?: (profile: Profile) => Promise<CronJob[]>
  /** The clock the pass measures its pace by. */
  now?: () => number
}

/** A pass in flight, so a second mount during it starts nothing. */
let passing = false

/**
 * One pass: every bot's jobs alone, one at a time. It asks nothing unless the record is due, and
 * nothing at all while another pass is still out — the guard inside is what a second mount meets.
 *
 * A bot the pass could not reach keeps the entry it had; every answer a pass got is written once, at
 * its end, and the record's moment moves even where no bot answered, since the asking is what the
 * pace measures, not success.
 */
export async function passRoutineDot(
  bots: readonly Profile[],
  { read = syncJobs, now = Date.now }: PassOptions = {},
): Promise<void> {
  if (passing) return
  const at = now()
  if (!isStale(record.get(), at)) return
  passing = true
  try {
    const answers: Record<string, boolean> = {}
    for (const bot of bots) {
      try {
        const jobs = await read(bot)
        answers[bot.id] = jobs.some(isFailing)
      } catch {
        // No answer at all: this bot keeps the entry it had.
      }
    }
    write(withAnswers(record.get(), answers, at))
  } finally {
    passing = false
  }
}

/**
 * Whether any enabled bot has a failing routine — the news the sidebar's Routines row wears. Read
 * from this device's record alone: the screen's own reads and `useRoutineDotPass` are what keep it
 * current, and opening the Routines screen clears nothing.
 */
export function useRoutineDot(): boolean {
  const state = record.use()
  const bots = useLiveQuery(listEnabledProfiles, [])
  return failingIn(
    state,
    (bots ?? []).map((bot) => bot.id),
  )
}

/**
 * Arms the Routines row's slow pass: on the app opening, and every `ROUTINE_DOT_MS` while it is
 * open and on screen. Mounted once by the app shell rather than by the sidebar's list, since a phone
 * holds that list in a drawer — the pass is about the app being open, not the list being drawn.
 */
export function useRoutineDotPass(): void {
  const bots = useLiveQuery(listEnabledProfiles, [])
  // Keyed by the set's ids, not the array's identity: a bot renamed re-registers nothing.
  const ids = bots?.map((bot) => bot.id).join("|")
  const held = bots ?? []
  usePoll(() => void passRoutineDot(held), ROUTINE_DOT_MS, [ids], {
    active: Boolean(bots?.length),
  })
}
