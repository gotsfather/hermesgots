/** The default catalog also seeds devices without an existing saved arrangement. */
export const DEFAULT_PLACE_ORDER = [
  "chat",
  "canvas",
  "research",
  "meetings",
  "shelf",
  "threads",
  "projects",
  "code",
  "routines",
  "rooms",
  "market",
] as const

export type HubPlaceId = (typeof DEFAULT_PLACE_ORDER)[number]

const KNOWN = new Set<string>(DEFAULT_PLACE_ORDER)

/** Whether an id names one of the places this build draws. */
export function isHubPlace(id: string): id is HubPlaceId {
  return KNOWN.has(id)
}

/**
 * The places' ids in the order a stored record names: every known id once, an unknown id dropped, and
 * every place the record never named added in the table's order after the ones it did name. A
 * record that is absent or no list is today's order, so a device without one draws the table's order. Nothing throws: this reads what an account kept, and a bad value must not leave a nav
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

/** Whether this arrangement matches the default catalog order. */
export function isDefaultPlaceOrder(order: readonly HubPlaceId[]): boolean {
  const list = normalizePlaceOrder(order)
  return list.every((id, at) => id === DEFAULT_PLACE_ORDER[at])
}
