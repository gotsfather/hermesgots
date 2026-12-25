/** Sample work for a project's board: its lanes, its tasks, what each lane checks, and its health. */
import { botById } from "./bots"
import { GREEN_FILL, type Tone } from "./work-marks"

export type LaneId = "backlog" | "todo" | "progress" | "review" | "done"
export type WhoId = "you" | "hermes" | "scout" | "courier"
export type TaskSource = "chat" | "github" | "linear" | "jira" | "meeting"
export type BoardTone = "muted" | "info" | "green" | "danger" | "merged"

export interface LaneInfo {
  id: LaneId
  name: string
  /** What moves a card on, before lanes check anything, then once they do. */
  hand: string
  auto: string
  empty: string
}

export const BOARD_LANES: readonly LaneInfo[] = [
  {
    id: "backlog",
    name: "Backlog",
    hand: "You pick what’s next",
    auto: "You pick what’s next",
    empty: "Ideas for later",
  },
  {
    id: "todo",
    name: "To do",
    hand: "2 at once",
    auto: "2 at once",
    empty: "Ready for a bot to take",
  },
  {
    id: "progress",
    name: "In progress",
    hand: "Until its pull request",
    auto: "4 checks to pass",
    empty: "Nobody’s on anything",
  },
  {
    id: "review",
    name: "In review",
    hand: "You merge it",
    auto: "2 checks, then you",
    empty: "No pull requests waiting",
  },
  { id: "done", name: "Done", hand: "This week", auto: "This week", empty: "Merged work" },
]

export const laneOf = (id: LaneId) => BOARD_LANES.find((l) => l.id === id) ?? BOARD_LANES[0]

export interface TaskPr {
  n: number
  state: "draft" | "open" | "merged"
  checks: "pass" | "fail" | "running"
  add: number
  rem: number
}

export interface Task {
  id: string
  /** Its number where it came from: `#265` on GitHub, `T-57` for one made here. */
  no: string
  source: TaskSource
  title: string
  lane: LaneId
  who?: WhoId
  /** What it is doing or waiting for, in a few words. */
  line: string
  tone?: BoardTone
  spin?: boolean
  /** It can't go on without you. */
  needs?: boolean
  /** The request it was broken out of. */
  request?: string
  pr?: TaskPr
  /** How many of its lane's checks it has met. */
  gate?: [number, number]
  /** Written by someone outside the team. */
  outside?: boolean
}

export const REQUEST = "Use Gots offline"

export const TASKS: Task[] = [
  {
    id: "since",
    no: "T-52",
    source: "chat",
    title: "Show what changed since you left",
    lane: "backlog",
    line: "No owner",
  },
  {
    id: "uploads",
    no: "#233",
    source: "github",
    title: "Queue uploads too",
    lane: "backlog",
    line: "No owner",
    request: REQUEST,
  },
  {
    id: "rename",
    no: "Team sync",
    source: "meeting",
    title: "Rename a thread from its header",
    lane: "backlog",
    line: "No owner",
  },
  {
    id: "order",
    no: "T-58",
    source: "chat",
    title: "Send waiting messages in order",
    lane: "todo",
    who: "hermes",
    line: "Next up",
    request: REQUEST,
  },
  {
    id: "waiting",
    no: "T-59",
    source: "chat",
    title: "Show what’s still waiting to send",
    lane: "todo",
    who: "courier",
    line: "After T-58",
    request: REQUEST,
  },
  {
    id: "dark",
    no: "#231",
    source: "github",
    title: "Dark mode for Canvas",
    lane: "todo",
    who: "scout",
    line: "Next up",
  },
  {
    id: "keep",
    no: "T-57",
    source: "chat",
    title: "Keep unsent messages on the phone",
    lane: "progress",
    who: "hermes",
    line: "Taking screenshots",
    tone: "green",
    spin: true,
    request: REQUEST,
    pr: { n: 271, state: "draft", checks: "running", add: 184, rem: 22 },
    gate: [2, 4],
  },
  {
    id: "drawer",
    no: "#265",
    source: "github",
    title: "Smoother drawer",
    lane: "progress",
    who: "courier",
    line: "Fixing a check, try 1 of 2",
    tone: "green",
    spin: true,
    pr: { n: 268, state: "draft", checks: "fail", add: 96, rem: 41 },
    gate: [3, 4],
  },
  {
    id: "sync",
    no: "#214",
    source: "github",
    title: "Keep sync from stalling",
    lane: "progress",
    who: "scout",
    line: "Asks you a question",
    tone: "info",
    needs: true,
    gate: [1, 4],
  },
  {
    id: "read",
    no: "T-56",
    source: "chat",
    title: "Read threads without a connection",
    lane: "review",
    who: "hermes",
    line: "Waits for your yes",
    tone: "info",
    needs: true,
    request: REQUEST,
    pr: { n: 266, state: "open", checks: "pass", add: 212, rem: 37 },
    gate: [2, 3],
  },
  {
    id: "roster",
    no: "#212",
    source: "github",
    title: "Roster on tablet",
    lane: "review",
    who: "courier",
    line: "Scout is reading it",
    tone: "green",
    spin: true,
    pr: { n: 264, state: "open", checks: "pass", add: 148, rem: 60 },
    gate: [1, 3],
  },
  {
    id: "synctest",
    no: "#209",
    source: "github",
    title: "Fix the sync test",
    lane: "done",
    who: "scout",
    line: "Today",
    tone: "merged",
    pr: { n: 261, state: "merged", checks: "pass", add: 18, rem: 9 },
  },
  {
    id: "export",
    no: "T-49",
    source: "chat",
    title: "Export a meeting as a page",
    lane: "done",
    who: "hermes",
    line: "Yesterday",
    tone: "merged",
    pr: { n: 258, state: "merged", checks: "pass", add: 131, rem: 14 },
  },
  {
    id: "icon",
    no: "T-47",
    source: "chat",
    title: "Pick the new app icon",
    lane: "done",
    who: "you",
    line: "Monday",
    tone: "merged",
  },
]

/** The drawer's check failed again after its last try, so it stops and asks. */
export const STUCK_TASKS = TASKS.map((t): Task =>
  t.id === "drawer"
    ? { ...t, line: "Stuck after 2 tries", tone: "info", spin: false, needs: true }
    : t,
)

/** Before lanes check anything, a failed check is yours to look at, and nobody reads the code first. */
const FIRST: Record<string, Partial<Task>> = {
  drawer: { line: "A check failed", tone: "danger", spin: false, needs: true },
  roster: { line: "Ready for you", tone: "info", spin: false, needs: true },
  read: { line: "Ready for you" },
}
const without = (t: Task): Task => ({ ...t, gate: undefined, ...FIRST[t.id] })

export const FIRST_TASKS = TASKS.map(without)

/** What the board can fill today: labelled issues and their pull requests, nothing made in a chat. */
export const GITHUB_TASKS = FIRST_TASKS.filter((t) => t.source === "github" && t.lane !== "backlog")

/** Work that came in from Linear and Jira, and an issue from someone outside the team. */
export const SOURCE_TASKS: Task[] = [
  {
    id: "stranger",
    no: "#284",
    source: "github",
    title: "App closes when I open a long thread",
    lane: "backlog",
    line: "From outside your team",
    tone: "info",
    needs: true,
    outside: true,
  },
  ...TASKS.map((t): Task =>
    t.id === "dark"
      ? { ...t, source: "linear", no: "GOT-31" }
      : t.id === "roster"
        ? { ...t, source: "jira", no: "APP-118" }
        : t.id === "since"
          ? { ...t, source: "linear", no: "GOT-44" }
          : t,
  ),
]

export interface BoardProject {
  id: string
  name: string
  goal: string
  hue: number
  lobes: number
  phase: number
  grade: string
  score: number
  /** Cards in each lane, in the board's order. */
  lanes: [number, number, number, number, number]
  needs: number
  who: WhoId[]
}

export const BOARD_PROJECTS: BoardProject[] = [
  {
    id: "gots",
    name: "Gots app",
    goal: "The Gots app and its Hermes plugin",
    hue: 150,
    lobes: 7,
    phase: 0.2,
    grade: "B",
    score: 82,
    lanes: [3, 3, 3, 2, 14],
    needs: 2,
    who: ["hermes", "scout", "courier"],
  },
  {
    id: "website",
    name: "Website",
    goal: "The public site and its docs",
    hue: 255,
    lobes: 5,
    phase: 0.6,
    grade: "A",
    score: 91,
    lanes: [2, 4, 1, 1, 6],
    needs: 0,
    who: ["courier"],
  },
  {
    id: "homelab",
    name: "Homelab",
    goal: "Servers, backups and alerts",
    hue: 30,
    lobes: 9,
    phase: 0.4,
    grade: "C",
    score: 71,
    lanes: [5, 1, 0, 1, 2],
    needs: 1,
    who: ["scout", "hermes"],
  },
]
export const GOTS_PROJECT = BOARD_PROJECTS[0]

/** Other projects' tasks, for the list across all of them. */
export const OTHER_TASKS: Record<string, Task[]> = {
  website: [
    {
      id: "w1",
      no: "#88",
      source: "github",
      title: "Faster first load",
      lane: "progress",
      who: "courier",
      line: "Measuring",
      tone: "green",
      spin: true,
      pr: { n: 90, state: "draft", checks: "running", add: 40, rem: 112 },
    },
    {
      id: "w2",
      no: "T-12",
      source: "chat",
      title: "A page for the Android app",
      lane: "todo",
      who: "courier",
      line: "Next up",
    },
  ],
  homelab: [
    {
      id: "h1",
      no: "#17",
      source: "github",
      title: "Alert when a backup is late",
      lane: "review",
      who: "scout",
      line: "Ready for you",
      tone: "info",
      needs: true,
      pr: { n: 19, state: "open", checks: "pass", add: 77, rem: 5 },
    },
  ],
}

/* ---------- Checks ---------- */

/** Who says a check is met: a fact from GitHub, a bot's judgement, or you. */
export type CheckBy = "github" | "bot" | "you"

export interface LaneCheck {
  id: string
  t: string
  by: CheckBy
  sub: string
}

export const PROGRESS_CHECKS: LaneCheck[] = [
  { id: "ci", t: "Every GitHub check passes", by: "github", sub: "GitHub" },
  { id: "tests", t: "New code comes with tests", by: "bot", sub: "Scout judges" },
  { id: "asked", t: "It does what the task asked", by: "bot", sub: "Scout judges" },
  { id: "shots", t: "Screenshots are attached", by: "bot", sub: "Scout judges" },
]

export const REVIEW_CHECKS: LaneCheck[] = [
  { id: "second", t: "A second bot found nothing", by: "bot", sub: "Scout judges" },
  { id: "comments", t: "Every comment is settled", by: "github", sub: "GitHub" },
  { id: "yes", t: "You said yes", by: "you", sub: "You" },
]

export const MERGE_CHECKS: LaneCheck[] = [
  { id: "green", t: "Every GitHub check passes", by: "github", sub: "GitHub" },
  { id: "small", t: "Under 200 changed lines", by: "github", sub: "GitHub" },
  { id: "safe", t: "Leaves sign-in, billing and releases alone", by: "github", sub: "GitHub" },
  { id: "second", t: "A second bot found nothing", by: "bot", sub: "Scout judges" },
]

/* ---------- Health ---------- */

export const MONTHS = ["Sep", "Oct", "Nov", "Dec"]

/** What one merged pull request cost, by what the bots were doing. Estimated from tokens. */
export const COST_SERIES = [
  { name: "Building", color: "var(--chart-3)", values: [5.1, 4.6, 3.8, 2.9] },
  { name: "Fixing", color: "var(--chart-2)", values: [2.6, 2.9, 1.7, 0.8] },
  { name: "Reviewing", color: "var(--chart-4)", values: [0.7, 0.8, 0.7, 0.5] },
]

export const TRENDS = [
  {
    id: "quality",
    name: "Code quality",
    value: "93%",
    max: 100,
    unit: "%",
    values: [61, 72, 84, 93],
  },
  {
    id: "efficiency",
    name: "Efficiency",
    value: "75%",
    max: 100,
    unit: "%",
    values: [58, 66, 62, 75],
  },
  {
    id: "touches",
    name: "Your touches per PR",
    value: "1.4",
    max: 5,
    unit: "",
    values: [4.1, 3.2, 2.1, 1.4],
  },
  { id: "reverts", name: "Reverted", value: "3%", max: 20, unit: "%", values: [12, 9, 5, 3] },
]

/** The middle card's wait in each lane, in minutes. */
export const LANE_WAITS: { id: LaneId; min: number; t: string; you?: boolean }[] = [
  { id: "todo", min: 40, t: "40 min" },
  { id: "progress", min: 35, t: "35 min" },
  { id: "review", min: 210, t: "3 h 30 min", you: true },
]

export const COSTLY = [
  { no: "#268", t: "Smoother drawer", cost: "$11.20", why: "5 failed runs" },
  { no: "#251", t: "Meetings on Android", cost: "$9.80", why: "Asked twice" },
  { no: "#247", t: "Previewer zoom", cost: "$7.10", why: "Large change" },
]

export const SCORES = [
  { id: "quality", name: "Code quality", v: 93 },
  { id: "rules", name: "Follows your rules", v: 86 },
  { id: "efficiency", name: "Efficiency", v: 75 },
  { id: "brevity", name: "Says it briefly", v: 80 },
  { id: "skills", name: "Uses its skills", v: 74 },
]

export const FINDINGS = [
  {
    id: "build",
    t: "Rebuilds the whole app to test one screen",
    sub: "9 of 48 sessions",
    cost: "About 12 min each",
    file: "skills/test-screens/SKILL.md",
    gain: "Lifts efficiency",
  },
  {
    id: "template",
    t: "Forgets the pull request template",
    sub: "6 of 48 sessions",
    cost: "One comment from you each",
    file: "AGENTS.md",
    gain: "Lifts rules followed",
  },
  {
    id: "touch",
    t: "Never opens the touch-target skill",
    sub: "5 of 11 screen changes",
    cost: "Small buttons on phones",
    file: "skills/touch-targets/SKILL.md",
    gain: "Lifts skill use",
  },
]

export const FIX_DIFF: { k: " " | "+" | "-"; t: string }[] = [
  { k: " ", t: "## Check a screen" },
  { k: "-", t: "Run `pnpm build`, then open the app." },
  { k: "+", t: "Open the screen's story in Storybook." },
  { k: "+", t: "Build the whole app only before the pull request." },
  { k: " ", t: "Look at it on a phone, a tablet and a desktop." },
]

export const CHECKUPS = [
  { on: "Oct 1", v: 64 },
  { on: "Oct 29", v: 70 },
  { on: "Nov 26", v: 77 },
  { on: "Dec 24", v: 82 },
]

/** How far 20 merge decisions, made without acting on them, matched yours. */
export const PRACTICE = Array.from({ length: 20 }, (_, i) => i !== 6 && i !== 13)

/* ---------- Words and colours for the above ---------- */

/** Each lane's own colour: its dot, its tint, and its ink on that tint. */
export const LANE_LOOK: Record<LaneId, { dot: string; tint: string; ink: string }> = {
  backlog: { dot: "bg-muted-foreground/50", tint: "bg-muted/60", ink: "text-foreground" },
  todo: { dot: "bg-info", tint: "bg-info/8", ink: "text-info-ink" },
  progress: { dot: GREEN_FILL, tint: "bg-success/10", ink: "text-success-ink" },
  review: { dot: "bg-(--chart-2)", tint: "bg-(--chart-2)/10", ink: "text-foreground" },
  done: { dot: "bg-merged", tint: "bg-merged/8", ink: "text-merged" },
}

/** Each lane's dot and ink, as the app's other lists open: green is at work, violet is merged. */
export const LANE_MARK: Record<LaneId, { dot: string; tone?: Tone }> = {
  review: { dot: "bg-foreground/80" },
  progress: { dot: GREEN_FILL, tone: "green" },
  todo: { dot: "bg-muted-foreground/60" },
  backlog: { dot: "bg-muted-foreground/40" },
  done: { dot: "bg-merged", tone: "merged" },
}

export const whoName = (id?: WhoId) => (!id ? "Nobody" : id === "you" ? "You" : botById(id).name)

export const gradeInk = (grade: string) =>
  grade === "A" || grade === "B"
    ? "text-success-ink"
    : grade === "C"
      ? "text-warning-ink"
      : "text-destructive-ink"

/** Which moment of a task's life a page shows. */
export type TaskMoment =
  "first" | "working" | "fixing" | "stuck" | "ready" | "merged" | "stranger" | "question"

/** Which moment a task opens at, once lanes check their cards or before they do. */
export function momentOf(t: Task): TaskMoment {
  if (t.outside) return "stranger"
  if (t.lane === "review") return t.gate ? "ready" : "first"
  if (t.id === "drawer") return t.gate ? "fixing" : "first"
  if (t.needs) return "question"
  if (t.lane === "done") return "merged"
  return t.gate ? "working" : "first"
}

export const boxLabel = (t: Task) =>
  t.who && t.who !== "you" ? `Work with ${whoName(t.who)} on this` : "Say what to do with this"
