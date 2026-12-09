/**
 * Routines v2's design mock: a fixed set of routines and runs, laid out relative to the moment the
 * screen is drawn, so the list and the detail can be looked at without a host. Nothing here reads or
 * writes Hermes; once the design is agreed, `cron.ts` and the routines reads door take its place.
 */

export type MockRunStatus = "ok" | "failed" | "running"

export interface MockRun {
  id: string
  at: number
  status: MockRunStatus
  /** How long it took, in seconds. */
  seconds: number
  /** The first line of what the run delivered, or the host's error. */
  summary: string
  /** What the run delivered, as paragraphs. */
  output: string[]
}

export interface MockRoutine {
  id: string
  name: string
  /** A character id from `BOTS`, so the row's badge draws a real bot. */
  botId: string
  botName: string
  schedule: string
  /** When it runs next; null while paused. */
  nextAt: number | null
  paused: boolean
  prompt: string
  deliver: string
  skills: string[]
  model: string
  runs: MockRun[]
}

const MIN = 60_000
const HOUR = 60 * MIN

/** What a failed run says after the error itself. */
const FAILED_DETAIL: Record<string, string[]> = {
  uptime: [
    "Three tries, 20 seconds apart, all 503.",
    "api.example.com and www.example.com answered 200 in 140 ms and 210 ms.",
  ],
}

const OUTPUTS: Record<string, string[]> = {
  brief: [
    "Good morning. Three things today: the design review at 11:00, the dentist at 15:30, and the invoice for Northwind is due.",
    "Weather: 7°C and clear, rain after 18:00. Take the umbrella if you're out late.",
    "Overnight: 14 new emails, 2 need you (Sara on the contract, the bank's card notice). Everything else is filed.",
  ],
  inbox: [
    "Filed 9 emails: 5 newsletters, 3 receipts, 1 calendar update.",
    'Flagged 1 for you: "Contract redlines" from Sara, asking for an answer by Thursday.',
  ],
  uptime: ["All three sites answered 200: api in 140 ms, www in 210 ms, status in 95 ms."],
  report: [
    "Week 49 report filed to Library/reports/week-49.md.",
    "Highlights: 6 pull requests merged, 2 incidents closed, deploys up 12% on last week.",
  ],
  standup: [
    "Yesterday: finished the sync retry, reviewed #118 and #119.",
    "Today: the routines redesign, and the share page's dark mode.",
    "Blocked: nothing.",
  ],
  logs: [
    "Rotated 4 log files (1.2 GB) and compressed them into logs/archive/.",
    "The weekly report's upload to the bucket timed out after 60 seconds.",
  ],
  water: ["Reminder sent: the fern and the two pothos are due. The cactus can wait another week."],
  arxiv: [
    "Six new papers on agent memory this week. The two worth reading:",
    '"Episodic recall for tool-using agents" — a cheap retrieval trick with a clean ablation.',
    '"When to stop thinking" — budgets for reasoning tokens, with code.',
  ],
}

/** A run history: `count` runs `every` apart ending at `last`, failing at the listed positions. */
function history(
  key: string,
  last: number,
  every: number,
  count: number,
  failed: number[],
  failure: string,
  seconds: number,
): MockRun[] {
  return Array.from({ length: count }, (_, index) => {
    const at = last - (count - 1 - index) * every
    const bad = failed.includes(index)
    return {
      id: `${key}-${index}`,
      at,
      status: bad ? "failed" : "ok",
      seconds: Math.round(seconds * (0.7 + ((index * 37) % 60) / 100)),
      summary: bad ? failure : OUTPUTS[key][0],
      output: bad ? [failure, ...(FAILED_DETAIL[key] ?? [])] : OUTPUTS[key],
    } satisfies MockRun
  })
}

/** The day's minute `hour:minute`, `days` from today. */
function at(now: number, days: number, hour: number, minute = 0) {
  const day = new Date(now)
  day.setDate(day.getDate() + days)
  day.setHours(hour, minute, 0, 0)
  return day.getTime()
}

/** The mock's routines, as they stand at `now`. */
export function mockRoutines(now: number): MockRoutine[] {
  const quarter = Math.floor(now / (15 * MIN)) * 15 * MIN
  const hour = Math.floor(now / HOUR) * HOUR
  const four = Math.floor(now / (4 * HOUR)) * 4 * HOUR
  const brief = at(now, 0, 7, 30) <= now ? at(now, 0, 7, 30) : at(now, -1, 7, 30)
  const standup = at(now, 0, 9, 30) <= now ? at(now, 0, 9, 30) : at(now, -1, 9, 30)
  return [
    {
      id: "morning-brief",
      name: "Morning brief",
      botId: "crumb",
      botName: "Aurora",
      schedule: "Every day at 7:30 AM",
      nextAt: brief + 24 * HOUR,
      paused: false,
      prompt:
        "Every morning, read my calendar, my inbox and the weather for Amsterdam. Write me a short brief: what's on today, what needs me, and anything I should bring. Keep it under 120 words.",
      deliver: "Aurora's Main chat",
      skills: ["calendar", "gmail", "weather"],
      model: "claude-sonnet-5-5",
      runs: history(
        "brief",
        brief,
        24 * HOUR,
        30,
        [11],
        "The calendar API refused the token (401).",
        48,
      ),
    },
    {
      id: "uptime-check",
      name: "Uptime check",
      botId: "bubble",
      botName: "Bramble",
      schedule: "Every 15 minutes",
      nextAt: quarter + 15 * MIN,
      paused: false,
      prompt:
        "Check that status.example.com, api.example.com and www.example.com answer 200. If any doesn't after three tries, tell me which and what it answered.",
      deliver: "Push notification",
      skills: ["http"],
      model: "claude-haiku-5-5",
      runs: history(
        "uptime",
        quarter,
        15 * MIN,
        100,
        [79, 91, 98, 99],
        "status.example.com answered 503 Service Unavailable.",
        6,
      ),
    },
    {
      id: "inbox-triage",
      name: "Inbox triage",
      botId: "crumb",
      botName: "Aurora",
      schedule: "Every hour from 8:00 AM to 6:00 PM",
      nextAt: hour + HOUR,
      paused: false,
      prompt:
        "File newsletters, receipts and calendar mail into their labels. Flag anything from a person that asks me a question, with one line on what they want.",
      deliver: "Aurora's Main chat",
      skills: ["gmail"],
      model: "claude-sonnet-5-5",
      runs: history("inbox", hour, HOUR, 30, [], "", 31),
    },
    {
      id: "standup-notes",
      name: "Standup notes",
      botId: "pixel",
      botName: "Pixel",
      schedule: "Weekdays at 9:30 AM",
      nextAt: standup + 24 * HOUR,
      paused: false,
      prompt:
        "From yesterday's merged pull requests, my calendar and my todo list, write my standup: yesterday, today, blocked. Three short lines each at most.",
      deliver: "Slack #standup",
      skills: ["github", "calendar", "slack"],
      model: "claude-sonnet-5-5",
      runs: history(
        "standup",
        standup,
        24 * HOUR,
        22,
        [4],
        "Slack answered channel_not_found.",
        62,
      ),
    },
    {
      id: "deploy-logs",
      name: "Rotate the deploy logs and file the weekly report",
      botId: "bubble",
      botName: "Bramble",
      schedule: "Every 4 hours",
      nextAt: four + 4 * HOUR,
      paused: false,
      prompt:
        "Rotate the deploy logs over 200 MB, compress them into logs/archive and upload the week's report to the reports bucket.",
      deliver: "Bramble's Main chat",
      skills: ["shell", "s3"],
      model: "claude-haiku-5-5",
      runs: history(
        "logs",
        four,
        4 * HOUR,
        30,
        [17, 29],
        "The upload to the reports bucket timed out after 60 seconds.",
        94,
      ),
    },
    {
      id: "weekly-report",
      name: "Weekly report",
      botId: "bubble",
      botName: "Bramble",
      schedule: "Fridays at 4:00 PM",
      nextAt: at(now, (5 - new Date(now).getDay() + 7) % 7 || 7, 16),
      paused: false,
      prompt:
        "Summarise the week across GitHub and the incident log: what merged, what broke, what's next. File it to the Library under reports.",
      deliver: "Library · reports",
      skills: ["github", "library"],
      model: "claude-opus-5-5",
      runs: history(
        "report",
        at(now, -((new Date(now).getDay() + 2) % 7) || -7, 16),
        7 * 24 * HOUR,
        12,
        [],
        "",
        212,
      ),
    },
    {
      id: "plant-water",
      name: "Water the plants",
      botId: "pixel",
      botName: "Pixel",
      schedule: "Every 2 days at 6:00 PM",
      nextAt: null,
      paused: true,
      prompt: "Remind me which plants are due for water, from the plant list in my notes.",
      deliver: "Push notification",
      skills: ["notes"],
      model: "claude-haiku-5-5",
      runs: history("water", at(now, -9, 18), 48 * HOUR, 14, [], "", 4),
    },
    {
      id: "arxiv-digest",
      name: "arXiv digest",
      botId: "crumb",
      botName: "Aurora",
      schedule: "Mondays at 8:00 AM",
      nextAt: null,
      paused: true,
      prompt:
        "Find this week's arXiv papers on agent memory and reasoning budgets. Pick the two worth my time and say why in a sentence each.",
      deliver: "Aurora's Main chat",
      skills: ["web_search", "arxiv"],
      model: "claude-opus-5-5",
      runs: history("arxiv", at(now, -23, 8), 7 * 24 * HOUR, 8, [], "", 140),
    },
  ]
}

export type MockState = "failing" | "healthy" | "paused"

/** A routine is failing while its newest run failed, and paused while it is paused. */
export function mockState(routine: MockRoutine): MockState {
  if (routine.paused) return "paused"
  return routine.runs.at(-1)?.status === "failed" ? "failing" : "healthy"
}

/** How many of the newest runs failed in a row. */
export function failStreak(routine: MockRoutine) {
  let count = 0
  for (let index = routine.runs.length - 1; index >= 0; index--) {
    if (routine.runs[index].status !== "failed") break
    count++
  }
  return count
}

/** Every run that falls on today, ahead and behind, as the day strip draws them. */
export interface DayMark {
  routine: MockRoutine
  at: number
  status: MockRunStatus | "ahead"
}

/** The day's runs: what each routine ran today, and its next run where that is still today. */
export function todayMarks(routines: MockRoutine[], now: number): DayMark[] {
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  const end = start.getTime() + 24 * HOUR
  const marks: DayMark[] = []
  for (const routine of routines) {
    if (routine.paused) continue
    for (const run of routine.runs)
      if (run.at >= start.getTime() && run.at < end)
        marks.push({ routine, at: run.at, status: run.status })
    // Ahead: the interval the history keeps, walked forward through the rest of the day.
    const runs = routine.runs
    const every = runs.length > 1 ? runs[runs.length - 1].at - runs[runs.length - 2].at : 0
    for (let next = routine.nextAt; next && every > 0 && next < end; next += every)
      marks.push({ routine, at: next, status: "ahead" })
  }
  return marks.sort((a, b) => a.at - b.at)
}

/** "in 40 min", "in 3 hr", "in 2 days": the next run, as the row's end says it. */
export function untilWords(next: number, now: number) {
  const minutes = Math.max(1, Math.round((next - now) / MIN))
  if (minutes < 60) return `in ${minutes} min`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `in ${hours} hr`
  const days = Math.round(hours / 24)
  return `in ${days} ${days === 1 ? "day" : "days"}`
}

/** "12 min ago", "3 hr ago", "2 days ago". */
export function agoWords(then: number, now: number) {
  const minutes = Math.max(1, Math.round((now - then) / MIN))
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} hr ago`
  const days = Math.round(hours / 24)
  return `${days} ${days === 1 ? "day" : "days"} ago`
}

/** A clock time in the reader's own format: "7:30 AM". */
export function clock(time: number) {
  return new Date(time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
}

/** "Today", "Yesterday", else "Mon 7 Dec". */
export function dayWords(time: number, now: number) {
  const day = new Date(time)
  day.setHours(0, 0, 0, 0)
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const diff = Math.round((today.getTime() - day.getTime()) / (24 * HOUR))
  if (diff === 0) return "Today"
  if (diff === 1) return "Yesterday"
  if (diff === -1) return "Tomorrow"
  return day.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })
}

/** "48s", "3m 32s". */
export function durationWords(seconds: number) {
  if (seconds < 60) return `${seconds}s`
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`
}
