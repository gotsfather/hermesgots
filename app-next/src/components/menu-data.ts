/**
 * What the sidebar and the phone's menu list for Hermes: each place's live line, Today's threads by
 * what you do next, and Workshop. Every line is one the app can already fill from the host.
 */
import {
  CodeXmlIcon,
  FolderIcon,
  HistoryIcon,
  LayersIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react"

import type { Place } from "./places"

export type LineTone = "muted" | "info" | "hub" | "danger"

export interface PlaceLine {
  line: string
  tone?: LineTone
  dot?: boolean
  /** Research's reading progress, drawn as a ring round its icon. */
  ring?: boolean
}

export const PLACE_LINES: Record<Place, PlaceLine> = {
  chat: { line: "" },
  threads: { line: "1 needs you", tone: "info", dot: true },
  canvas: { line: "4" },
  research: { line: "Reading", ring: true },
  meetings: { line: "Record" },
  shelf: { line: "4 unread" },
}

/** No live lines yet: every place is quiet. */
export const NO_LINES: Record<Place, PlaceLine> = {
  chat: { line: "" },
  threads: { line: "" },
  canvas: { line: "" },
  research: { line: "" },
  meetings: { line: "" },
  shelf: { line: "" },
}

export const AWAY_LINES: Record<Place, PlaceLine> = {
  chat: { line: "Offline" },
  threads: { line: "" },
  canvas: { line: "4" },
  research: { line: "" },
  meetings: { line: "" },
  shelf: { line: "" },
}

export interface SideRow {
  title: string
  line: string
  icon: LucideIcon
  tone?: LineTone
  working?: boolean
  done?: boolean
  /** The bot doing it, for a super agent's list. */
  bot?: string
}

export interface SideGroup {
  name: string
  note?: string
  urgent?: boolean
  rows: SideRow[]
}

/** The sidebar's threads, as one list: pins, what waits on you, then the newest. */
export const SIDE_THREADS: SideGroup[] = [
  {
    name: "Pinned",
    rows: [
      {
        title: "Holiday packing list",
        line: "Added chargers and the passports",
        icon: LayersIcon,
        bot: "hermes",
      },
    ],
  },
  {
    name: "Needs you",
    urgent: true,
    rows: [
      {
        title: "Heat pump quotes",
        line: "Which installer visits first?",
        icon: LayersIcon,
        tone: "info",
        bot: "hermes",
      },
    ],
  },
  {
    name: "Recents",
    rows: [
      {
        title: "Fix the router’s DNS",
        line: "Step 3 of 5",
        icon: LayersIcon,
        working: true,
        bot: "scout",
      },
      {
        title: "Smoother drawer in Gots",
        line: "Code · checks running",
        icon: CodeXmlIcon,
        working: true,
        bot: "courier",
      },
      { title: "Holiday photo album", line: "Done yesterday", icon: LayersIcon, bot: "hermes" },
      {
        title: "Cheaper energy contract",
        line: "Done in November",
        icon: LayersIcon,
        bot: "hermes",
      },
    ],
  },
]

export const AWAY: SideGroup[] = [
  {
    name: "Needs you",
    urgent: true,
    rows: [
      {
        title: "Heat pump quotes",
        line: "Answer when Hermes is back",
        icon: LayersIcon,
        tone: "info",
      },
    ],
  },
  {
    name: "Recents",
    note: "Hermes is offline",
    rows: [
      {
        title: "Fix the router’s DNS",
        line: "Picks up when Hermes is back",
        icon: LayersIcon,
        done: true,
      },
      { title: "Smoother drawer in Gots", line: "Code · paused", icon: CodeXmlIcon, done: true },
    ],
  },
]

/** The four screens Workshop opens. */
export type WorkshopId = "projects" | "code" | "routines" | "rooms"

/**
 * Workshop, once for every view of it: the panel pinned at the foot of the sidebar and the phone's
 * menu, and the tablet rail's menu. A screen passes its own tile's live line over the one here. A
 * tile's tone colours its dot: blue needs you, green is running, red is failing, none says nothing.
 */
export const WORKSHOP: {
  id: WorkshopId
  name: string
  line: string
  icon: LucideIcon
  tone?: LineTone
}[] = [
  { id: "projects", name: "Projects", line: "2 need you", icon: FolderIcon, tone: "info" },
  { id: "code", name: "Code", line: "3 need you", icon: CodeXmlIcon, tone: "info" },
  { id: "routines", name: "Routines", line: "1 failing", icon: HistoryIcon, tone: "danger" },
  { id: "rooms", name: "Rooms", line: "1", icon: UsersIcon },
]

export const TONE_CLASS: Record<LineTone, string> = {
  muted: "text-muted-foreground",
  info: "text-info",
  hub: "text-(--hub-fg)",
  danger: "text-destructive-ink",
}
