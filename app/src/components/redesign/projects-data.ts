/**
 * What the Projects board draws: the projects on Hermes's server, and the Gots app's board, as the
 * canvas seeds them. Every field is one the host or plugin already keeps (a project's name, goal,
 * repositories and sessions; a pull request's state; a meeting's action items; issues marked ready
 * for the bot) except the live words on a working card, which need plugin work.
 */
import type { Flow } from "./work-marks"

export interface Project {
  id: string
  name: string
  goal: string
  hue: number
  lobes: number
  phase: number
  repos: [string, string][]
  /** The bot that worked on it last, whose face a super agent's card wears. */
  who: string
  needs?: boolean
  archived?: boolean
  flow?: [Flow, string][]
  last: string
}

export const PROJECTS_ON_HOST: Record<string, Project> = {
  gots: {
    id: "gots",
    name: "Gots app",
    goal: "The Gots app and its Hermes plugin",
    hue: 150,
    lobes: 7,
    phase: 0.2,
    repos: [["gotsfather/hermesgots", "main"]],
    who: "hermes",
    needs: true,
    flow: [
      ["needs", "3 need you"],
      ["working", "2 working"],
      ["todo", "6 to do"],
    ],
    last: "Latest: #212 is ready to merge · 6 min ago",
  },
  website: {
    id: "website",
    name: "Website",
    goal: "Personal site and blog",
    hue: 255,
    lobes: 5,
    phase: 0.6,
    repos: [["gotsfather/site", "main"]],
    who: "scout",
    needs: true,
    flow: [["needs", "1 needs you"]],
    last: "Latest: #18 is ready to merge · yesterday",
  },
  homelab: {
    id: "homelab",
    name: "Homelab",
    goal: "Router, DNS and the home server",
    hue: 30,
    lobes: 9,
    phase: 0.4,
    repos: [["gotsfather/homelab", "main"]],
    who: "scout",
    flow: [
      ["working", "1 working"],
      ["todo", "1 to do"],
    ],
    last: "Latest: Hermes is changing the DNS settings",
  },
  recipes: {
    id: "recipes",
    name: "Family recipes",
    goal: "Our recipe book, kept as notes",
    hue: 70,
    lobes: 6,
    phase: 0.1,
    repos: [],
    who: "hermes",
    last: "Last worked on Monday",
  },
  hass: {
    id: "hass",
    name: "Home Assistant",
    goal: "Automations for the house",
    hue: 205,
    lobes: 8,
    phase: 0.7,
    repos: [["gotsfather/hass-config", "main"]],
    who: "atlas",
    flow: [["rest", "1 resting"]],
    last: "Last worked on 2 December",
  },
  oldblog: {
    id: "oldblog",
    name: "Old blog",
    goal: "The 2019 blog, kept for its posts",
    hue: 320,
    lobes: 5,
    phase: 0.3,
    repos: [["gotsfather/old-blog", "master"]],
    who: "hermes",
    archived: true,
    last: "Archived in October",
  },
  holiday: {
    id: "holiday",
    name: "Holiday planner 2025",
    goal: "Last summer’s road trip",
    hue: 110,
    lobes: 7,
    phase: 0.9,
    repos: [],
    who: "hermes",
    archived: true,
    last: "Archived in September",
  },
  invoices: {
    id: "invoices",
    name: "Invoices",
    goal: "Monthly invoices and receipts",
    hue: 85,
    lobes: 6,
    phase: 0.5,
    repos: [],
    who: "ledger",
    last: "Last worked on Friday",
  },
  parcels: {
    id: "parcels",
    name: "Parcel tracker",
    goal: "Follows parcels from the inbox",
    hue: 0,
    lobes: 9,
    phase: 0.15,
    repos: [["gotsfather/parcels", "main"]],
    who: "courier",
    flow: [["working", "1 working"]],
    last: "Latest: writing the tracking page",
  },
}

/** The home's order: pinned first, as today. */
export const HOME_ORDER = ["gots", "website", "homelab", "recipes", "hass"]
export const ARCHIVED = ["oldblog", "holiday"]
/** A super agent's home: every server's projects, by server. Future. */
export const SHELVES = [
  { name: "Home server", note: "Hermes, Scout, Atlas", ids: HOME_ORDER },
  { name: "Office VPS", note: "Ledger, Courier", ids: ["parcels", "invoices"] },
]

export type Lane = "needs" | "working" | "todo" | "done"

export interface LaneCardData {
  id: string
  title: string
  sub: string
  /** Where a To do card came from: a meeting and the moment in it, or an issue. */
  source?: { kind: "meeting" | "issue"; t: string }
  tone?: "info" | "green" | "muted"
  spin?: boolean
  faded?: boolean
  /** Its pill buttons, the first in ink. */
  acts?: string[]
  /** A meeting's action item can be ticked off. */
  tick?: boolean
  /** An issue that waits on another can't start yet. */
  blocked?: boolean
}

export const GOTS_BOARD: Record<Lane, LaneCardData[]> = {
  needs: [
    {
      id: "drawer",
      title: "Smoother drawer",
      sub: "Hermes wrote a plan and waits for your go",
      tone: "info",
      acts: ["Read the plan"],
    },
    {
      id: "sync",
      title: "Fix the sync test",
      sub: "Checks failed on #214",
      tone: "info",
      acts: ["See what failed"],
    },
    {
      id: "roster",
      title: "Roster on tablet",
      sub: "#212 passed its checks and is ready to merge",
      tone: "info",
      acts: ["Merge", "Open on GitHub"],
    },
  ],
  working: [
    {
      id: "storybook",
      title: "Storybook redesign section",
      sub: "Writing the Atoms stories",
      tone: "green",
      spin: true,
    },
    {
      id: "faces",
      title: "Bot faces in the switcher",
      sub: "Running the tests · 2 helpers",
      tone: "green",
      spin: true,
    },
    {
      id: "export",
      title: "Meetings export",
      sub: "Resting since yesterday. Say more to carry on.",
      faded: true,
    },
  ],
  todo: [
    {
      id: "a1",
      title: "Add a Today view to Threads",
      sub: "Haseeb",
      source: { kind: "meeting", t: "Weekly team sync · 12:04" },
      tick: true,
      acts: ["Start"],
    },
    {
      id: "a2",
      title: "Check the plugin version on the office VPS",
      sub: "Owner not stated",
      source: { kind: "meeting", t: "Weekly team sync · 31:40" },
      tick: true,
      acts: ["Start"],
    },
    {
      id: "a3",
      title: "Write the release notes for 0.9.5",
      sub: "Haseeb",
      source: { kind: "meeting", t: "Planning call · 04:12" },
      tick: true,
      acts: ["Start"],
    },
    {
      id: "i231",
      title: "Dark mode for Canvas",
      sub: "Ready for Hermes",
      source: { kind: "issue", t: "#231 on GitHub" },
      acts: ["Start"],
    },
    {
      id: "i229",
      title: "Search in Library",
      sub: "Ready for Hermes",
      source: { kind: "issue", t: "#229 on GitHub" },
      acts: ["Start"],
    },
    {
      id: "i233",
      title: "Offline queue",
      sub: "Waits on #229 first",
      source: { kind: "issue", t: "#233 on GitHub" },
      blocked: true,
    },
  ],
  done: [
    { id: "d1", title: "Smoother drawer, part 1", sub: "Merged #209 on Monday", faded: true },
    { id: "d2", title: "Faster thread list", sub: "Closed last week", faded: true },
  ],
}

/** Done counts the week's work, though the lane shows the last two. */
export const DONE_THIS_WEEK = 12

export const LANES: { key: Lane; name: string; dot: string; tone: string; empty: string }[] = [
  {
    key: "needs",
    name: "Needs you",
    dot: "bg-info",
    tone: "text-info",
    empty: "Nothing needs you right now.",
  },
  {
    key: "working",
    name: "Working",
    dot: "bg-primary dark:bg-success",
    tone: "text-primary dark:text-success",
    empty: "Nothing is running. Ask below and it starts here.",
  },
  {
    key: "todo",
    name: "To do",
    dot: "bg-muted-foreground",
    tone: "text-foreground/80",
    empty:
      "Action items from this project’s meetings, and GitHub issues marked ready for Hermes, land here.",
  },
  {
    key: "done",
    name: "Done",
    dot: "bg-merged",
    tone: "text-merged",
    empty: "Finished work shows here.",
  },
]

export const MADE_LATELY = [
  { t: "roster-open.png", image: true },
  { t: "after.png", image: true },
  { t: "plan.md", image: false },
]

export const FILE_GROUPS: { name: string; rows: [string, string, boolean][] }[] = [
  {
    name: "roster-tablet",
    rows: [
      ["roster-open.png", "Today, 06:20", true],
      ["plan.md", "Today, 05:58", false],
    ],
  },
  {
    name: "smoother-drawer",
    rows: [
      ["before.png", "Yesterday", true],
      ["after.png", "Yesterday", true],
      ["notes.md", "Yesterday", false],
    ],
  },
  {
    name: "sync-test",
    rows: [
      ["failure-log.txt", "Monday", false],
      ["fix-plan.md", "Monday", false],
    ],
  },
]

export const USAGE = {
  stats: [
    ["$14.20", "Cost"],
    ["3.1M", "Tokens"],
    ["18", "Sessions"],
  ],
  kinds: [
    ["Input", 41, "bg-usage-input"],
    ["Output", 9, "bg-usage-output"],
    ["Cache write", 12, "bg-usage-cache-write"],
    ["Cache read", 38, "bg-usage-cache-read"],
  ] as [string, number, string][],
  biggest: [
    ["Storybook redesign section", "$3.80"],
    ["Smoother drawer", "$2.95"],
    ["Fix the sync test", "$1.70"],
  ],
}

export const REPO_PICKS = [
  "gotsfather/smart-garden",
  "gotsfather/garden-sensors",
  "gotsfather/hermesgots",
]
