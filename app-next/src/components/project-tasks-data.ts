/** Sample work for a project's tasks: its lanes, its tasks, what each lane checks, and its health. */
import { botById } from "./bots"
import { GREEN_FILL, type Tone } from "./work-marks"

export type LaneId = "backlog" | "todo" | "progress" | "review" | "done"
export type WhoId = "you" | "hermes" | "scout" | "courier"
export type TaskSource = "chat" | "github" | "linear" | "jira" | "meeting"
export type BoardTone = "muted" | "info" | "green" | "danger" | "merged"

export const BOARD_LANES: readonly { id: LaneId; name: string }[] = [
  { id: "backlog", name: "Backlog" },
  { id: "todo", name: "To do" },
  { id: "progress", name: "In progress" },
  { id: "review", name: "In review" },
  { id: "done", name: "Done" },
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
  /** The task it can't start before. */
  after?: string
  /** The request it was broken out of. */
  request?: string
  pr?: TaskPr
  /** How many of its lane's checks it has met. */
  gate?: [number, number]
  /** What its page tells, where that isn't the task's own story. */
  told?: string
}

/** It is ready, and waits for you to merge it on GitHub. */
export const awaitsMerge = (t: Task) => t.lane === "review" && !!t.needs

const REQUEST = "Use Gots offline"

export const TASKS: Task[] = [
  {
    id: "since",
    no: "T-52",
    source: "chat",
    title: "Show what changed since you left",
    lane: "backlog",
    line: "Nobody’s on it yet",
  },
  {
    id: "uploads",
    no: "#233",
    source: "github",
    title: "Queue uploads too",
    lane: "backlog",
    line: "Nobody’s on it yet",
    request: REQUEST,
  },
  {
    id: "rename",
    no: "Team sync",
    source: "meeting",
    title: "Rename a thread from its header",
    lane: "backlog",
    line: "Nobody’s on it yet",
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
    after: "T-58",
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
    line: "Ready to merge",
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
    ? { ...t, line: "Stuck after 2 tries", tone: "info", spin: false, needs: true, told: "stuck" }
    : t,
)

/** An issue someone outside the team wrote. No bot reads it until you say so. */
export const OUTSIDE_TASKS: Task[] = [
  {
    id: "outsider",
    no: "#284",
    source: "github",
    title: "App closes when I open a long thread",
    lane: "backlog",
    line: "From outside your team",
    needs: true,
    told: "outsider",
  },
  ...TASKS,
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
  /** Tasks a bot is on now. */
  working: number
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
    working: 3,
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
    working: 1,
    needs: 0,
    who: ["courier"],
  },
  {
    id: "homelab",
    name: "Homelab",
    goal: "Servers, backups and alerts",
    hue: 300,
    lobes: 9,
    phase: 0.4,
    grade: "C",
    score: 71,
    working: 0,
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

/* ---------- Health ---------- */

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

/* ---------- Words and colours for the above ---------- */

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
