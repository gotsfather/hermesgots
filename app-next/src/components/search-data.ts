/**
 * What Search's stories look through, on Thursday 24 December at 14:30, and the rule both halves of
 * it match by. The things are made up; which of their words a device already holds, and which only a host can look through, are not:
 * `docs/specs/search.md` says where each comes from.
 */
import {
  AudioLinesIcon,
  CodeXmlIcon,
  FolderIcon,
  FrameIcon,
  HistoryIcon,
  LibraryBigIcon,
  MessageCircleIcon,
  PaletteIcon,
  PlugIcon,
  TelescopeIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react"

import { BOTS, botById, hostKeyOf, type Bot } from "./bots"
import { HUB_PLACES } from "./places"

export type SearchKind =
  "chat" | "code" | "room" | "meeting" | "research" | "canvas" | "shelf" | "routine" | "project"

/** Every kind, in the order the chips stand in; it never changes with the counts. */
export const SEARCH_KINDS: Record<SearchKind, { name: string; one: string; icon: LucideIcon }> = {
  chat: { name: "Chats", one: "Chat", icon: MessageCircleIcon },
  code: { name: "Code", one: "Code", icon: CodeXmlIcon },
  room: { name: "Rooms", one: "Room", icon: UsersIcon },
  meeting: { name: "Meetings", one: "Meeting", icon: AudioLinesIcon },
  research: { name: "Research", one: "Research", icon: TelescopeIcon },
  canvas: { name: "Canvas", one: "Canvas", icon: FrameIcon },
  shelf: { name: "Shelf", one: "Shelf", icon: LibraryBigIcon },
  routine: { name: "Routines", one: "Routine", icon: HistoryIcon },
  project: { name: "Projects", one: "Project", icon: FolderIcon },
}

/** Something said or written inside a thing: a message, a line of a transcript, a finding. */
export interface Said {
  /** `me`, a bot's id, or a name the source gives. */
  by?: string
  text: string
  /** Where in it: a meeting's clock, a guide's chapter. */
  at?: string
}

export interface Findable {
  id: string
  kind: SearchKind
  bot: string
  title: string
  /** Its own line when its name is what matched. */
  line: string
  /** Days before today, and the time or date as the row prints it. */
  day: number
  when: string
  said?: Said[]
  /** A chat opened on this device, whose words it keeps for when the host is away. */
  kept?: boolean
  /** A canvas's bars, for the look at it. */
  bars?: number[]
}

/** The bots the stories search: three on the home server, two on the laptop. */
export const SEARCHED = ["hermes", "scout", "ledger", "homelab", "courier"].map(botById)

export const THINGS: Findable[] = [
  {
    id: "quotes",
    kind: "chat",
    bot: "hermes",
    title: "Heat pump quotes",
    line: "Three installers answered. The middle one can start in February.",
    day: 0,
    when: "14:06",
    kept: true,
    said: [
      {
        by: "me",
        text: "Can you ask three installers for a heat pump quote? Nothing over €9,000.",
      },
      {
        by: "hermes",
        text: "Two have answered. Warmtewacht wants to see the attic first, and Bries quotes €8,450 with the heat pump, the boiler and the old unit taken away.",
      },
      { by: "me", text: "Does Bries include the outdoor unit’s feet?" },
      {
        by: "hermes",
        text: "Yes, rubber feet and a drip tray. Their heat pump runs at 38 dB at night, under the limit for your street.",
      },
      { by: "me", text: "Good. Ask Bries for a date, and keep the heat pump subsidy form ready." },
    ],
  },
  {
    id: "installer",
    kind: "meeting",
    bot: "hermes",
    title: "Call with the installer",
    line: "32 min. 4 to-dos.",
    day: 1,
    when: "Yesterday",
    said: [
      { text: "The boiler stays where it is, so the pipes are short.", at: "12:18" },
      {
        text: "The heat pump needs two square metres outside, away from the neighbour’s window.",
        at: "12:40",
      },
      { text: "Then the shed wall is the better spot.", at: "12:52" },
    ],
  },
  {
    id: "best",
    kind: "research",
    bot: "scout",
    title: "Best heat pump for a 1930s house",
    line: "Compared 4. Hybrid leads by 6 points.",
    day: 3,
    when: "Mon",
    said: [
      {
        text: "With single glazing upstairs, a hybrid heat pump covers about 70% of the year.",
        at: "Verdict",
      },
      {
        text: "Full electric pays back sooner once the roof is insulated.",
        at: "What would change it",
      },
    ],
  },
  {
    id: "readings",
    kind: "code",
    bot: "homelab",
    title: "Heat pump readings in Home Assistant",
    line: "PR 41 merged.",
    day: 6,
    when: "18 Dec",
    said: [
      {
        by: "homelab",
        text: "The heat pump speaks Modbus, so I read flow temperature and power every 30 seconds.",
      },
      { by: "me", text: "Every minute is enough." },
    ],
  },
  {
    id: "december",
    kind: "chat",
    bot: "ledger",
    title: "December budget",
    line: "You’re 4% under.",
    day: 4,
    when: "Sun",
    kept: true,
    said: [
      { by: "me", text: "What’s left this month?" },
      { by: "ledger", text: "€610, after setting aside €4,000 for the heat pump deposit." },
      { by: "me", text: "Keep it there until the date is fixed." },
    ],
  },
  {
    id: "house",
    kind: "room",
    bot: "ledger",
    title: "House renovation",
    line: "Hermes, Ledger and Scout",
    day: 8,
    when: "16 Dec",
    said: [
      { by: "scout", text: "The permit takes six weeks either way." },
      { by: "ledger", text: "If we do the windows first, the heat pump can be one size smaller." },
      { by: "hermes", text: "Then I’ll ask for both quotes together." },
    ],
  },
  {
    id: "video",
    kind: "shelf",
    bot: "scout",
    title: "Old houses, new heating",
    line: "Watch, 18 min",
    day: 12,
    when: "12 Dec",
    said: [
      {
        text: "Why a heat pump likes big radiators, and what to do when yours are small.",
        at: "Part 3",
      },
    ],
  },
  {
    id: "subsidy",
    kind: "routine",
    bot: "ledger",
    title: "Watch heat pump subsidies",
    line: "Mondays at 08:00",
    day: 3,
    when: "Mon",
  },
  {
    id: "savings",
    kind: "canvas",
    bot: "hermes",
    title: "Heat pump savings",
    line: "Updated 2 days ago",
    day: 2,
    when: "Tue",
    bars: [2, 3, 3, 4, 5, 5, 6, 7],
  },
  {
    id: "router",
    kind: "code",
    bot: "homelab",
    title: "Move DNS off the router",
    line: "Step 3 of 5",
    day: 0,
    when: "11:20",
    kept: true,
    said: [
      {
        by: "homelab",
        text: "The router still answers for two devices: the printer and the doorbell.",
      },
    ],
  },
  {
    id: "porto",
    kind: "chat",
    bot: "scout",
    title: "Porto in March",
    line: "Two flights under €90 are left.",
    day: 1,
    when: "Yesterday",
    kept: true,
    said: [{ by: "scout", text: "The 10:40 lands before the museum closes. Shall I hold it?" }],
  },
  {
    id: "guide",
    kind: "research",
    bot: "hermes",
    title: "How plugins load in Hermes",
    line: "Guide, 6 chapters",
    day: 9,
    when: "15 Dec",
    said: [{ text: "A plugin registers its routes before the router freezes.", at: "Chapter 2" }],
  },
  {
    id: "parcels",
    kind: "routine",
    bot: "courier",
    title: "Chase late parcels",
    line: "Every day at 17:00",
    day: 0,
    when: "17:00",
  },
  {
    id: "website",
    kind: "project",
    bot: "hermes",
    title: "Website",
    line: "2 repositories",
    day: 5,
    when: "Sat",
  },
]

export const thingById = (id: string) => THINGS.find((t) => t.id === id) ?? THINGS[0]

/** Something to go to rather than read: a place, a bot, a setting. */
export interface Destination {
  id: string
  name: string
  what: "Place" | "Bot" | "Setting"
  icon?: LucideIcon
  bot?: Bot
}

const DESTINATIONS: Destination[] = [
  ...HUB_PLACES.map((p): Destination => ({
    id: p.id,
    name: p.id === "chat" ? "Bots" : p.name,
    what: "Place",
    icon: p.icon,
  })),
  ...SEARCHED.map((b): Destination => ({ id: b.id, name: b.name, what: "Bot", bot: b })),
  { id: "appearance", name: "Appearance", what: "Setting", icon: PaletteIcon },
  { id: "hosts", name: "Hosts", what: "Setting", icon: PlugIcon },
]

// ---------------------------------------------------------------------------------------------
// Matching: every word typed must start a word of the text, whatever its case or accents. The host
// reads its index by the same rule, so a thing never matches by name and then stops matching once
// its host answers.
// ---------------------------------------------------------------------------------------------

/** Folded one character at a time, so a place in the folded text is the same place in the original. */
const fold = (text: string) =>
  Array.from(text, (c) => {
    const plain = c.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    return plain.length === c.length ? plain : c
  }).join("")

export const wordsOf = (query: string): string[] => fold(query).match(/[\p{L}\p{N}]+/gu) ?? []

/** Where the typed words stand in a text, in order; neighbours join into one phrase. */
export function litRanges(text: string, words: readonly string[]): [number, number][] {
  if (!words.length) return []
  const found: [number, number][] = []
  for (const at of fold(text).matchAll(/[\p{L}\p{N}]+/gu)) {
    const most = Math.max(0, ...words.map((w) => (at[0].startsWith(w) ? w.length : 0)))
    if (!most) continue
    const last = found.at(-1)
    // Two found words side by side read as the phrase they are.
    if (last && /^\s+$/.test(text.slice(last[1], at.index))) last[1] = at.index + most
    else found.push([at.index, at.index + most])
  }
  return found
}

export function matches(text: string, words: readonly string[]) {
  const held = fold(text).match(/[\p{L}\p{N}]+/gu) ?? []
  return words.length > 0 && words.every((w) => held.some((one) => one.startsWith(w)))
}

/** How a bot's host stands in a search: it answered, is still looking, is away, or can only say names. */
export type Answer = "in" | "asking" | "away" | "old"

export interface Hit {
  thing: Findable
  /** By its name, which the device knows, or by words inside it. */
  by: "name" | "inside"
  /** The line inside that matched best, and how many did. */
  said?: Said
  count: number
}

export interface Found {
  go: Destination[]
  named: Hit[]
  inside: Hit[]
}

/**
 * Whether a thing's words can be looked through now: by its host once that answers, or by this
 * device, which holds every room it has opened and, while a host is away, the chats it kept.
 */
const readable = (thing: Findable, answer: Answer = "in") =>
  answer === "in" || thing.kind === "room" || (answer === "away" && Boolean(thing.kept))

/** What a query finds, given how each host stands. */
export function look(
  query: string,
  { answers = {}, bots = SEARCHED }: { answers?: Record<string, Answer>; bots?: Bot[] } = {},
): Found {
  const words = wordsOf(query)
  if (!words.length) return { go: [], named: [], inside: [] }
  const ids = new Set(bots.map((b) => b.id))
  const found: Found = {
    go: DESTINATIONS.filter((d) => (!d.bot || ids.has(d.bot.id)) && matches(d.name, words)),
    named: [],
    inside: [],
  }
  for (const thing of THINGS) {
    if (!ids.has(thing.bot)) continue
    const lines = readable(thing, answers[thing.bot])
      ? (thing.said ?? []).filter((s) => matches(s.text, words))
      : []
    if (matches(thing.title, words)) found.named.push({ thing, by: "name", count: lines.length })
    else if (lines.length)
      found.inside.push({ thing, by: "inside", said: lines[0], count: lines.length })
  }
  return found
}

/** A row's own id, which the field names the row the arrow keys stand on by. */
export const rowId = (id: string) => `found-${id}`

export const hitsOf = (found: Found): Hit[] => [...found.named, ...found.inside]

export interface Narrowing {
  bot?: string
  kind?: SearchKind
}

export const narrowed = (hits: Hit[], { bot, kind }: Narrowing) =>
  hits.filter((h) => (!bot || h.thing.bot === bot) && (!kind || h.thing.kind === kind))

/** The line a hit shows: the words that matched where they were inside, else the thing's own. */
export const lineOf = (hit: Hit) => hit.said?.text ?? hit.thing.line

/** Who said a line or where in the thing it stands, as a row writes it before the words. */
export const sayer = (said?: Said) =>
  said?.by === "me"
    ? "You"
    : said?.by
      ? (BOTS.find((b) => b.id === said.by)?.name ?? said.by)
      : said?.at

/** The hosts that couldn't look inside, with the bots on each, in the order the coins stand. */
export function unheard(bots: Bot[], answers: Record<string, Answer>) {
  const hosts = new Map<string, { host: string; why: "away" | "old"; bots: Bot[] }>()
  for (const b of bots) {
    const why = answers[b.id]
    if (why !== "away" && why !== "old") continue
    const key = hostKeyOf(b)
    const row = hosts.get(key) ?? { host: b.host, why, bots: [] }
    row.bots.push(b)
    hosts.set(key, row)
  }
  return [...hosts.values()]
}

/** What this device was asked before, newest first. */
export const RECENT_WORDS = ["porto flights", "router dns", "invoice kpn"]
/** What was open last, whichever bot's it was. */
export const LAST_OPEN = ["quotes", "router", "porto", "guide"]
