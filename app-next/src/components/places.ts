/** A bot's ten places, their names, icons, live rows and the two rows they arrange into. */
import {
  AudioLinesIcon,
  FrameIcon,
  LibraryBigIcon,
  MessageCircleIcon,
  TelescopeIcon,
  type LucideIcon,
} from "lucide-react"

import {
  DEFAULT_PLACE_ORDER,
  isHubPlace,
  placeRow,
  placeRowOf,
  type HubPlaceId,
} from "@/lib/place-order"
import { WORKSHOP, type WorkshopId } from "./menu-data"

export { DEFAULT_PLACE_ORDER, PLACES_PER_ROW } from "@/lib/place-order"
export {
  isDefaultPlaceOrder,
  isHubPlace,
  movePlace,
  normalizePlaceOrder,
  placeRow,
  placeRowOf,
} from "@/lib/place-order"
export type { HomePlaceId, HubPlaceId, SidebarPlaceId } from "@/lib/place-order"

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
 * The five the row under the phone's box and the tablet's rail hold by default: Chat, Canvas,
 * Research, Meetings and Shelf. A place after them lives in the sidebar; the arrangement moves any
 * place between the two rows.
 */
export const ROW_PLACES: readonly Place[] = ["chat", "canvas", "research", "meetings", "shelf"]

/** Every place's name and icon, in the table's order, the page places first. */
export const HUB_PLACES: readonly { id: HubPlaceId; name: string; icon: LucideIcon }[] = [
  ...PLACES,
  ...WORKSHOP,
]

const HUB_META = new Map(HUB_PLACES.map((one) => [one.id, one]))

/** One place's name and icon. */
export function hubPlace(id: HubPlaceId) {
  return HUB_META.get(id) ?? { id, name: id, icon: MessageCircleIcon }
}

/** One place's name. */
export function hubPlaceName(id: HubPlaceId) {
  return hubPlace(id).name
}

/** The places to draw, in the order named: the ones named, or every place. */
export const shownPlaces = (places?: readonly HubPlaceId[]) =>
  places ? HUB_PLACES.filter((p) => places.includes(p.id)) : HUB_PLACES

/** The places only the sidebar holds by default. */
export const sidebarOnly = (places?: readonly HubPlaceId[]) =>
  shownPlaces(places).filter((p) => placeRowOf(DEFAULT_PLACE_ORDER, p.id) === "sidebar")

/** Whether a page's id is one of the places, rather than a page the hub draws off its own. */
export const isPlaceId = (page: string) => isHubPlace(page)

/** The default page row and sidebar row, for a surface with no stored order handed to it. */
export const DEFAULT_HOME_ROW = placeRow(DEFAULT_PLACE_ORDER, 0)
export const DEFAULT_SIDEBAR_ROW = placeRow(DEFAULT_PLACE_ORDER, 1)
export type { WorkshopId }
