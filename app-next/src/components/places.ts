/** A bot's five places, in the order the row and the sidebar draw them. */
import {
  AudioLinesIcon,
  FrameIcon,
  LayersIcon,
  MessageCircleIcon,
  TelescopeIcon,
  type LucideIcon,
} from "lucide-react"

export type Place = "chat" | "threads" | "canvas" | "research" | "meetings"

export const PLACES: { id: Place; name: string; icon: LucideIcon }[] = [
  { id: "chat", name: "Chat", icon: MessageCircleIcon },
  { id: "threads", name: "Threads", icon: LayersIcon },
  { id: "canvas", name: "Canvas", icon: FrameIcon },
  { id: "research", name: "Research", icon: TelescopeIcon },
  { id: "meetings", name: "Meetings", icon: AudioLinesIcon },
]

/** The places to draw, in their order: the ones built so far, or all five. */
export const shownPlaces = (places?: Place[]) =>
  places ? PLACES.filter((p) => places.includes(p.id)) : PLACES
