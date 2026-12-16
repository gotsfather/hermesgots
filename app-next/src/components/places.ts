/** A bot's places, in the order the sidebar draws them. */
import {
  AudioLinesIcon,
  FrameIcon,
  LayersIcon,
  LibraryBigIcon,
  MessageCircleIcon,
  TelescopeIcon,
  type LucideIcon,
} from "lucide-react"

export type Place = "chat" | "threads" | "canvas" | "research" | "meetings" | "shelf"

export const PLACES: { id: Place; name: string; icon: LucideIcon }[] = [
  { id: "chat", name: "Chat", icon: MessageCircleIcon },
  { id: "threads", name: "Threads", icon: LayersIcon },
  { id: "canvas", name: "Canvas", icon: FrameIcon },
  { id: "research", name: "Research", icon: TelescopeIcon },
  { id: "meetings", name: "Meetings", icon: AudioLinesIcon },
  { id: "shelf", name: "Shelf", icon: LibraryBigIcon },
]

/**
 * The five the row under the phone's box and the tablet's rail hold. A place added after them lives
 * in the sidebar only.
 */
export const ROW_PLACES: readonly Place[] = ["chat", "threads", "canvas", "research", "meetings"]

/** The places to draw, in their order: the ones built so far, or all of them. */
export const shownPlaces = (places?: Place[]) =>
  places ? PLACES.filter((p) => places.includes(p.id)) : PLACES

/** The places only the sidebar holds, of those built so far. */
export const sidebarOnly = (places?: Place[]) =>
  shownPlaces(places).filter((p) => !ROW_PLACES.includes(p.id))
