/**
 * What Hermes's chat holds at each of the Chat board's moments: the same morning, picked up at a
 * different point. The words are the prototype's, which keep to what the app says today.
 */
import type { SendState, Step } from "./chat-parts"

export type ChatItem =
  | { k: "day"; t: string; news?: boolean }
  | { k: "me"; t: string; st?: SendState }
  | { k: "bot"; t: string; by?: string; caret?: boolean }
  | { k: "work"; title: string; steps: Step[]; done?: boolean; open?: boolean; tech?: boolean }
  | { k: "thread"; t: string; sub: string }
  | { k: "handoff"; bot: string; t: string; sub: string }
  | { k: "wait"; t: string }
  | { k: "answer"; t: string; deny?: boolean }

export type ChatStart =
  | "empty"
  | "talk"
  | "working"
  | "steps"
  | "approval"
  | "question"
  | "busytype"
  | "plus"
  | "failed"
  | "offline"
  | "actions"
  | "super"

export interface ChatSeed {
  items: ChatItem[]
  busy?: boolean
  word?: string
  dock?: "approval" | "question"
  text?: string
  sheet?: "plus" | "actions"
  offline?: boolean
  superAgent?: boolean
  made?: string
}

const past: ChatItem[] = [
  { k: "day", t: "Yesterday" },
  { k: "me", t: "Can you get three quotes for a heat pump?" },
  {
    k: "bot",
    t: "That’s a bigger job, so I set a helper on it in the background. I’ll come back here when the quotes are in.",
  },
  { k: "thread", t: "Heat pump quotes", sub: "Helper at work · 2 of 3 quotes in" },
]

const news: ChatItem[] = [
  { k: "day", t: "New since you last looked", news: true },
  {
    k: "bot",
    t: "Tonight’s backup finished at 3:12 with no errors. The photo folder grew by 4 GB, so it took a little longer than usual.",
  },
]

const ask: ChatItem = { k: "me", t: "Why is the photo backup slow?" }

const work = (open = false): ChatItem => ({
  k: "work",
  title: "Checking the photo backup",
  open,
  tech: open,
  steps: [
    { t: "Read the backup log", d: "tail -n 40 /var/log/restic/photos.log" },
    { t: "Measured the upload speed", d: "iperf3 -c nas.local -t 5" },
    { t: "Looking at the new files", d: "du -sh ~/Pictures/2026-12" },
  ],
})

export const STARTERS = [
  "Did last night’s backup finish?",
  "What’s on my calendar today?",
  "Remind me to call the garage at 5",
]

export function chatSeed(start: ChatStart, name: string): ChatSeed {
  switch (start) {
    case "empty":
      return { items: [] }
    case "talk":
      return { items: [...past, ...news], made: "2 files" }
    case "working":
      return {
        items: [...past, ...news, ask, work()],
        busy: true,
        word: "Weighing",
        made: "2 files",
      }
    case "steps":
      return {
        items: [...past, ...news, ask, work(true)],
        busy: true,
        word: "Squinting",
        made: "2 files",
      }
    case "plus":
      return { items: [...past, ...news], sheet: "plus", made: "2 files" }
    case "actions":
      return { items: [...past, ...news], sheet: "actions", made: "2 files" }
    case "busytype":
      return {
        items: [
          ...past,
          ...news,
          ask,
          work(),
          { k: "me", t: "And mail me a summary when it’s done", st: "queued" },
        ],
        busy: true,
        word: "Plotting",
        text: "Also check the shared drive",
      }
    case "approval":
      return {
        dock: "approval",
        items: [
          { k: "day", t: "Today" },
          { k: "me", t: "The app won’t build. Can you fix it?" },
          {
            k: "work",
            title: "Fixing the build",
            steps: [
              { t: "Ran the build and read the error", d: "pnpm build" },
              { t: "Found a broken package folder" },
            ],
          },
          { k: "wait", t: `${name} needs your OK below` },
        ],
      }
    case "question":
      return {
        dock: "question",
        items: [
          { k: "day", t: "Today" },
          { k: "me", t: "Open a pull request for the login fix" },
          {
            k: "work",
            title: "Getting the pull request ready",
            steps: [
              { t: "Made a branch from main", d: "git switch -c fix/login" },
              { t: "Wrote the fix in 2 files" },
            ],
          },
          { k: "wait", t: `${name} has a question for you below` },
        ],
      }
    case "failed":
      return {
        items: [
          ...past,
          ...news,
          { k: "me", t: "Turn the heating down to 18 tonight", st: "failed" },
        ],
      }
    case "offline":
      return {
        items: [...past, { k: "me", t: "Did the backup run?", st: "failed" }],
        offline: true,
      }
    case "super":
      return {
        superAgent: true,
        items: [
          { k: "day", t: "Today" },
          { k: "me", t: "Get Saturday sorted: the food shop and the car service." },
          {
            k: "work",
            title: "Split it between two bots",
            done: true,
            steps: [
              { t: "Asked Chef for the shopping list", d: "agent_ask chef" },
              { t: "Asked Garage to book the car service", d: "agent_ask garage" },
            ],
          },
          {
            k: "handoff",
            bot: "chef",
            t: "Asked Chef for the shopping list",
            sub: "Chef answered",
          },
          {
            k: "handoff",
            bot: "garage",
            t: "Asked Garage to book the car service",
            sub: "Garage answered",
          },
          {
            k: "bot",
            by: "chef",
            t: "The list is ready: 14 things for dinner for four on Saturday. I left out what you bought on Tuesday.",
          },
          {
            k: "bot",
            by: "garage",
            t: "Booked for Saturday at 9:00 at your usual garage. It takes about an hour.",
          },
          {
            k: "bot",
            t: "Both are sorted. Saturday starts at 9:00 at the garage, and Chef’s shopping list is above.",
          },
        ],
      }
  }
}
