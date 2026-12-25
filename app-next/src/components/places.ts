/** The bot destinations, with one name and icon for every surface. */
import {
  AudioLinesIcon,
  CodeXmlIcon,
  FactoryIcon,
  FolderIcon,
  FrameIcon,
  HistoryIcon,
  LayersIcon,
  LibraryBigIcon,
  MessageCircleIcon,
  StoreIcon,
  TelescopeIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react"
import { isCanvasPlace, type HubPlaceId, type PlaceId } from "@/lib/place-order"

export { DEFAULT_PLACE_ORDER, isHubPlace } from "@/lib/place-order"
export type { HubPlaceId, PlaceId } from "@/lib/place-order"
export const ALL_THREADS = "threads" as const

export const HUB_PLACES: readonly { id: HubPlaceId; name: string; icon: LucideIcon }[] = [
  { id: "chat", name: "Chat", icon: MessageCircleIcon },
  { id: "canvas", name: "Canvas", icon: FrameIcon },
  { id: "research", name: "Research", icon: TelescopeIcon },
  { id: "meetings", name: "Meetings", icon: AudioLinesIcon },
  { id: "shelf", name: "Shelf", icon: LibraryBigIcon },
  { id: ALL_THREADS, name: "Threads", icon: LayersIcon },
  { id: "projects", name: "Projects", icon: FolderIcon },
  { id: "code", name: "Code", icon: CodeXmlIcon },
  { id: "routines", name: "Routines", icon: HistoryIcon },
  { id: "rooms", name: "Rooms", icon: UsersIcon },
  { id: "market", name: "Marketplace", icon: StoreIcon },
]

/**
 * Factory, designed in Storybook (`docs/specs/factory.md`) and not in the app yet. It stands outside
 * the catalog, so no live nav or saved order holds it; only its stories put it in Places.
 */
export const FACTORY_PLACE = "factory" as string as PlaceId

const HUB_META = new Map(HUB_PLACES.map((one) => [one.id, one]))

/** A place's own name and icon; a canvas added to Places is named by its hub's line, else Canvas. */
export function hubPlace(id: PlaceId) {
  if (isCanvasPlace(id)) return { id, name: "Canvas", icon: FrameIcon }
  if (id === FACTORY_PLACE) return { id, name: "Factory", icon: FactoryIcon }
  return HUB_META.get(id) ?? { id, name: id, icon: MessageCircleIcon }
}
