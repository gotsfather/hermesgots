/** A bot's places, in the order the sidebar draws them. */
import {
  AudioLinesIcon,
  FrameIcon,
  LibraryBigIcon,
  MessageCircleIcon,
  TelescopeIcon,
  type LucideIcon,
} from "lucide-react"

export type Place = "chat" | "canvas" | "research" | "meetings" | "shelf"

/**
 * The places a sidebar lists, in their order. Threads is one of a bot's pages, not a place: it is
 * Workshop's first tile (`menu-data.ts`) and opens `threads-screen.tsx`.
 */
export const PLACES: { id: Place; name: string; icon: LucideIcon }[] = [
  { id: "chat", name: "Chat", icon: MessageCircleIcon },
  { id: "canvas", name: "Canvas", icon: FrameIcon },
  { id: "research", name: "Research", icon: TelescopeIcon },
  { id: "meetings", name: "Meetings", icon: AudioLinesIcon },
  { id: "shelf", name: "Shelf", icon: LibraryBigIcon },
]

/** The page Threads is drawn on: Workshop's first tile, which is why it is no place. */
export const ALL_THREADS = "threads" as const

/**
 * The five the row under the phone's box and the tablet's rail hold: Chat, Canvas, Research,
 * Meetings and Shelf. A place added after them lives in the sidebar only.
 */
export const ROW_PLACES: readonly Place[] = ["chat", "canvas", "research", "meetings", "shelf"]

/** The places to draw, in their order: the ones built so far, or all of them. */
export const shownPlaces = (places?: Place[]) =>
  places ? PLACES.filter((p) => places.includes(p.id)) : PLACES

/** The places only the sidebar holds, of those built so far. */
export const sidebarOnly = (places?: Place[]) =>
  shownPlaces(places).filter((p) => !ROW_PLACES.includes(p.id))

/** Whether a page's id is one of the places, rather than a page the hub draws off its own. */
export const isPlaceId = (page: string) => PLACES.some((p) => p.id === page)
