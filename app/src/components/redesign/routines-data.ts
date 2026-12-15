/**
 * What the Routines board draws: Hermes's routines, as the host keeps them (a name, a prompt, a
 * schedule, where the answer lands and the skills it may use), with their runs worked out from the
 * schedule. The board's clock stands at Tuesday 15 December, 08:48 on Hermes's server, so every
 * story reads the same.
 */
import type { Run } from "./work-marks"

/** Minutes since Sunday 00:00 of this week: Tuesday, 08:48. */
export const NOW = 2 * 1440 + 8 * 60 + 48

export interface Schedule {
  /** Every so many minutes, from `off` past midnight on Sunday. */
  every?: number
  off?: number
  /** At this minute of the day, on these days of the week (0 is Sunday) or every day. */
  at?: number
  days?: number[]
  /** Once, at this moment. */
  once?: number
}

export type Kind = "daily" | "weekly" | "often" | "other"
export type RoutineState = "ok" | "fail" | "running" | "paused" | "setting"

export interface ToolStep {
  verb: string
  what: string
  term?: boolean
}

export interface Routine {
  id: string
  name: string
  who: string
  schedule: Schedule
  words: string
  kind: Kind
  prompt: string
  said: string
  skills: string[]
  /** Which runs failed, counted back from the latest (0 is the last run). */
  fails: number[]
  error?: string
  tools: ToolStep[]
  state: RoutineState
  /** How many runs in a row failed, for a failing routine. */
  streak?: number
  /** Where its answer lands: the bot's chats, or nowhere but its run history. */
  deliver?: "chats" | "none"
  /** Made just now, so it has no runs yet. */
  fresh?: boolean
}

export const ROUTINES: Routine[] = [
  {
    id: "fares",
    name: "Watch Lisbon fares",
    who: "hermes",
    schedule: { every: 360, off: 180 },
    words: "Every 6 hours",
    kind: "often",
    prompt:
      "Check direct flights from Amsterdam to Lisbon for the first two weeks of March. Tell me the cheapest one and how its price moved since last time.",
    said: "Cheapest direct flight is €142 on March 3, down €18 since last night. Two other dates are under €160: March 5 and March 9.",
    skills: ["web-search", "browser"],
    fails: [7],
    tools: [
      { verb: "Searched the web", what: "direct flights Amsterdam to Lisbon, March" },
      { verb: "Opened", what: "three airline fare calendars" },
    ],
    state: "ok",
  },
  {
    id: "brief",
    name: "Morning brief",
    who: "hermes",
    schedule: { at: 450, days: [1, 2, 3, 4, 5] },
    words: "Weekdays at 07:30",
    kind: "daily",
    prompt:
      "Every weekday morning, tell me what needs me today: routines that failed, code that’s ready, and the weather after work.",
    said: "Three things today. The router backup failed again, the Storybook pull request is ready to merge, and it rains after 15:00.",
    skills: ["web-search", "memory"],
    fails: [],
    tools: [
      { verb: "Read", what: "its routines and sessions" },
      { verb: "Searched the web", what: "weather Amsterdam today" },
    ],
    state: "ok",
  },
  {
    id: "backup",
    name: "Back up the router",
    who: "hermes",
    schedule: { at: 180 },
    words: "Every day at 03:00",
    kind: "daily",
    prompt:
      "Copy the router’s settings to /backups/router with today’s date in the file name. Keep the last 30.",
    said: "Saved router-2026-12-11.tar to /backups/router. 30 backups kept.",
    skills: ["terminal", "files"],
    fails: [0, 1, 2],
    error: "ssh: connect to host router.lan port 22: Connection refused",
    tools: [{ verb: "Ran", what: "ssh admin@router.lan \"export-config\"", term: true }],
    state: "fail",
    streak: 3,
  },
  {
    id: "papers",
    name: "Sort new research papers",
    who: "hermes",
    schedule: { every: 60 },
    words: "Every hour",
    kind: "often",
    prompt:
      "Look for new papers on small language models. Save any good ones to Research with a three-line summary.",
    said: "Two new papers on small language models. I saved both to Research with a three-line summary each.",
    skills: ["web-search", "files"],
    fails: [15],
    tools: [
      { verb: "Searched the web", what: "new papers small language models" },
      { verb: "Saved", what: "2 summaries to Research" },
    ],
    state: "running",
  },
  {
    id: "mail",
    name: "Sum up the day’s mail",
    who: "hermes",
    schedule: { at: 1110, days: [1, 2, 3, 4, 5] },
    words: "Weekdays at 18:30",
    kind: "daily",
    prompt: "At the end of each workday, sum up the mail I haven’t read in five lines or fewer.",
    said: "Four unread worth a look: the landlord about the boiler, a delivery slot for Thursday, and two newsletters you usually open.",
    skills: ["memory"],
    fails: [],
    tools: [{ verb: "Read", what: "unread mail since 08:00" }],
    state: "ok",
  },
  {
    id: "deps",
    name: "Check app dependencies",
    who: "hermes",
    schedule: { at: 960, days: [5] },
    words: "Fridays at 16:00",
    kind: "weekly",
    prompt:
      "Check the Gots app for outdated or vulnerable packages and tell me which ones are worth updating.",
    said: "Two updates are worth it: vite has a security fix, and @capacitor/core has a new minor version. Nothing else is urgent.",
    skills: ["terminal"],
    fails: [],
    tools: [
      { verb: "Ran", what: "pnpm outdated", term: true },
      { verb: "Ran", what: "pnpm audit", term: true },
    ],
    state: "ok",
  },
  {
    id: "digest",
    name: "Weekly homelab digest",
    who: "hermes",
    schedule: { at: 540, days: [1] },
    words: "Mondays at 09:00",
    kind: "weekly",
    prompt:
      "Every Monday, tell me how the home server did last week: disk space, uptime and anything that went wrong.",
    said: "A quiet week. The disk is 61% full, up 2%, and the server was up the whole time. The router backup failed twice.",
    skills: ["terminal"],
    fails: [],
    tools: [{ verb: "Ran", what: "df -h and uptime", term: true }],
    state: "ok",
  },
  {
    id: "gym",
    name: "Gym reminder",
    who: "hermes",
    schedule: { at: 1080, days: [1, 2, 3, 4, 5] },
    words: "Weekdays at 18:00",
    kind: "daily",
    prompt: "Remind me to pack my gym bag.",
    said: "Pack your gym bag. Tonight’s class starts at 19:00.",
    skills: [],
    fails: [],
    tools: [],
    state: "paused",
  },
  {
    id: "plants",
    name: "Water the plants",
    who: "hermes",
    schedule: { at: 480, days: [1, 4] },
    words: "Mondays and Thursdays at 08:00",
    kind: "other",
    prompt: "Remind me to water the plants.",
    said: "Time to water the plants.",
    skills: [],
    fails: [],
    tools: [],
    state: "paused",
  },
]

/** A super agent sees the other bots' routines too. */
export const OTHERS_ROUTINES: Routine[] = [
  {
    id: "cam",
    name: "Price check on the camera",
    who: "scout",
    schedule: { at: 720 },
    words: "Every day at 12:00",
    kind: "daily",
    prompt: "Check the price of the Fujifilm X-T5 at three shops.",
    said: "Still €1,699 at all three shops.",
    skills: ["web-search"],
    fails: [],
    tools: [{ verb: "Searched the web", what: "Fujifilm X-T5 price" }],
    state: "ok",
  },
  {
    id: "invoice",
    name: "Remind clients about invoices",
    who: "courier",
    schedule: { at: 540, days: [1] },
    words: "Mondays at 09:00",
    kind: "weekly",
    prompt: "List invoices more than 14 days overdue and draft a friendly reminder for each.",
    said: "One invoice is overdue. I drafted a reminder for you to send.",
    skills: ["memory"],
    fails: [],
    tools: [],
    state: "ok",
  },
]

export const SKILLS = ["web-search", "browser", "files", "terminal", "memory"]

export type Preset = "minutes" | "hours" | "daily" | "weekdays" | "once" | "custom"
export const PRESETS: Record<Preset, string> = {
  minutes: "Every N minutes",
  hours: "Every N hours",
  daily: "Every day",
  weekdays: "Weekdays",
  once: "Once",
  custom: "Custom",
}
export const PRESET_FIELD: Record<Preset, string> = {
  minutes: "Every how many minutes",
  hours: "Every how many hours",
  daily: "At",
  weekdays: "At",
  once: "In how many minutes",
  custom: "Cron expression",
}
export const PRESET_DEFAULT: Record<Preset, string> = {
  minutes: "30",
  hours: "2",
  daily: "08:00",
  weekdays: "08:00",
  once: "10",
  custom: "0 9 * * 1",
}

/** What the form's choice says in words, as the routine's schedule line. */
export function presetWords(preset: Preset, at: string) {
  if (preset === "daily") return `Every day at ${at}`
  if (preset === "weekdays") return `Weekdays at ${at}`
  if (preset === "hours") return `Every ${at} hours`
  if (preset === "minutes") return `Every ${at} minutes`
  if (preset === "once") return `Once, in ${at} minutes`
  return `Custom: ${at}`
}

/** A routine's schedule as the form fills it in when you edit it. */
export function presetOf(r: Routine): [Preset, string] {
  const s = r.schedule
  if (s.every) return s.every % 60 === 0 ? ["hours", String(s.every / 60)] : ["minutes", String(s.every)]
  if (s.at === undefined) return ["once", "10"]
  const days = s.days?.join(",")
  if (!days) return ["daily", clockOf(s.at)]
  if (days === "1,2,3,4,5") return ["weekdays", clockOf(s.at)]
  return ["custom", `${s.at % 60} ${Math.floor(s.at / 60)} * * ${days}`]
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
const pad = (n: number) => String(n).padStart(2, "0")

export const clockOf = (t: number) => {
  const m = ((t % 1440) + 1440) % 1440
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`
}

export function dayOf(t: number) {
  const diff = 2 - Math.floor(t / 1440)
  if (diff === 0) return "Today"
  if (diff === 1) return "Yesterday"
  if (diff === -1) return "Tomorrow"
  if (diff < 7) return DAYS[(((2 - diff) % 7) + 7) % 7]
  const d = 15 - diff
  return d > 0 ? `Dec ${d}` : `Nov ${30 + d}`
}

export const dayLow = (t: number) => {
  const d = dayOf(t)
  return /^(Today|Yesterday|Tomorrow)$/.test(d) ? d.toLowerCase() : `on ${d}`
}

export function inWords(t: number) {
  const m = t - NOW
  if (m < 60) return `in ${m} minutes`
  const h = Math.floor(m / 60)
  const r = m % 60
  if (h < 24) return `in ${h} ${h === 1 ? "hour" : "hours"}${r ? ` ${r} min` : ""}`
  const d = Math.round(m / 1440)
  return `in ${d} ${d === 1 ? "day" : "days"}`
}

function fits(s: Schedule, t: number) {
  const m = ((t % 1440) + 1440) % 1440
  const dow = ((Math.floor(t / 1440) % 7) + 7) % 7
  if (s.once !== undefined) return t === s.once
  if (s.every) return (((t - (s.off ?? 0)) % s.every) + s.every) % s.every === 0
  if (s.at !== m) return false
  return !s.days || s.days.includes(dow)
}

/** The first moment after `from` the schedule fires. */
export function nextOf(s: Schedule, from = NOW) {
  for (let t = from + 1; t < from + 20000; t++) if (fits(s, t)) return t
  return from
}

export interface RunRecord {
  t: number
  ok: boolean
  /** Seconds it took. */
  dur: number
  now?: boolean
}

/** Its last runs, oldest first, worked out from the schedule and the ones that failed. */
export function runsOf(r: Routine, n = 24, ranNow = false): RunRecord[] {
  if (r.fresh && !ranNow) return []
  const past: number[] = []
  for (let t = NOW, i = 0; past.length < n && i < 60000; i++, t--) if (fits(r.schedule, t)) past.push(t)
  past.reverse()
  const fails = ranNow ? [] : r.fails
  const list: RunRecord[] = past.map((t, i) => ({
    t,
    ok: !fails.includes(past.length - 1 - i),
    dur: 18 + ((i * 7 + r.name.length) % 42),
  }))
  if (ranNow) {
    list.push({ t: NOW, ok: true, dur: 26, now: true })
    if (list.length > n) list.shift()
  }
  return list
}

/** The last `n` runs as the strip's bars, with grey where there was none yet. */
export function stripOf(runs: RunRecord[], n: number): Run[] {
  const out: Run[] = []
  for (let i = 0; i < n; i++) {
    const r = runs[runs.length - n + i]
    out.push(r ? (r.ok ? "ok" : "fail") : null)
  }
  return out
}

export function runsLine(runs: RunRecord[]) {
  const bad = runs.filter((r) => !r.ok).length
  return runs.length
    ? `Last ${runs.length} runs · ${bad ? `${bad} failed` : "all succeeded"}`
    : "No runs yet"
}
