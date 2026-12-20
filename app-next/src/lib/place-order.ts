/**
 * The ten places of a bot's hub, and the shape of their arrangement.
 *
 * The first five are the page row: the places a phone shows under its composer, a tablet names on
 * its rail and a desktop lists under the bot card. The last five are the sidebar row: the tiles
 * pinned in the sidebar's foot, the phone drawer and the rail's Workshop menu. The order is stored
 * as ids only, so a place a later build adds lands in the table's place rather than falling behind a
 * record this build wrote.
 */
export const HOME_PLACE_IDS = ["chat", "canvas", "research", "meetings", "shelf"] as const
export const SIDEBAR_PLACE_IDS = ["threads", "projects", "code", "routines", "rooms"] as const

export type HomePlaceId = (typeof HOME_PLACE_IDS)[number]
export type SidebarPlaceId = (typeof SIDEBAR_PLACE_IDS)[number]
export type HubPlaceId = HomePlaceId | SidebarPlaceId

export const PLACES_PER_ROW = 5
export const DEFAULT_PLACE_ORDER: readonly HubPlaceId[] = [
  ...HOME_PLACE_IDS,
  ...SIDEBAR_PLACE_IDS,
]

const KNOWN = new Set<string>(DEFAULT_PLACE_ORDER)

/** Whether an id names one of the ten places this build draws. */
export function isHubPlace(id: string): id is HubPlaceId {
  return KNOWN.has(id)
}

/**
 * The ten ids in the order a stored record names: every known id once, an unknown id dropped, and
 * every place the record never named added in the table's order after the ones it did name. A
 * record that is absent or no list is today's order, so a device without one draws the table's five
 * and five. Nothing throws: this reads what an account kept, and a bad value must not leave a nav
 * empty.
 */
export function normalizePlaceOrder(value: unknown): HubPlaceId[] {
  const named: HubPlaceId[] = []
  const seen = new Set<string>()
  if (Array.isArray(value)) {
    for (const id of value) {
      if (typeof id === "string" && isHubPlace(id) && !seen.has(id)) {
        named.push(id)
        seen.add(id)
      }
    }
  }
  for (const id of DEFAULT_PLACE_ORDER) if (!seen.has(id)) named.push(id)
  return named
}

/** The five ids of a row: the page row at `0`, the sidebar row at `1`. */
export function placeRow(order: readonly HubPlaceId[], row: 0 | 1): HubPlaceId[] {
  const list = normalizePlaceOrder(order)
  return list.slice(row * PLACES_PER_ROW, (row + 1) * PLACES_PER_ROW)
}

/** Which row holds a place: the page row for the first five, the sidebar row for the last five. */
export function placeRowOf(order: readonly HubPlaceId[], id: HubPlaceId): "home" | "sidebar" {
  return normalizePlaceOrder(order).indexOf(id) < PLACES_PER_ROW ? "home" : "sidebar"
}

/**
 * The order after a place takes slot `to` of the ten. A place no row names, or a slot past either
 * end, leaves the order as it stands (clamped to the nearest end where the slot is out of range).
 * A new array every time: nothing here edits a record in place.
 */
export function movePlace(order: readonly HubPlaceId[], id: HubPlaceId, to: number): HubPlaceId[] {
  const list = normalizePlaceOrder(order)
  const from = list.indexOf(id)
  if (from === -1) return list
  const at = Math.max(0, Math.min(list.length - 1, to))
  if (at !== from) {
    list.splice(from, 1)
    list.splice(at, 0, id)
  }
  return list
}

/** Whether the order is today's: the page row then the sidebar row, each in the table's order. */
export function isDefaultPlaceOrder(order: readonly HubPlaceId[]): boolean {
  const list = normalizePlaceOrder(order)
  return list.every((id, at) => id === DEFAULT_PLACE_ORDER[at])
}
