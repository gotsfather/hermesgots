/** Four easy-to-reach shortcuts, plus a stable More button when there is overflow. */
export const QUICK_PLACES = 4

/** Split an already-ordered, capability-filtered catalog. The fifth item lives in More only
 * when there are more than five destinations; otherwise there is no wasted overflow slot. */
export function splitPlaces<T>(order: readonly T[]) {
  const hasMore = order.length > QUICK_PLACES + 1
  const quick = hasMore ? order.slice(0, QUICK_PLACES) : [...order]
  return { quick, more: hasMore ? order.slice(QUICK_PLACES) : [] }
}

/** Move a place in a single ordered list, including any future place. Unavailable places never
 * enter the displayed navigation; callers retain the full saved catalog independently. */
export function moveNavigationPlace<T>(order: readonly T[], id: T, at: number): T[] {
  const result = [...order]
  const from = result.indexOf(id)
  if (from < 0) return result
  result.splice(from, 1)
  result.splice(Math.max(0, Math.min(at, result.length)), 0, id)
  return result
}

/** Pin an overflow place into the last shortcut slot, demoting the previous last shortcut into More. */
export function pinNavigationPlace<T>(order: readonly T[], id: T): T[] {
  const index = order.indexOf(id)
  if (index < QUICK_PLACES) return [...order]
  return moveNavigationPlace(order, id, QUICK_PLACES - 1)
}

/** Unpin a shortcut into the top of More, promoting the first More place into the shortcuts. */
export function unpinNavigationPlace<T>(order: readonly T[], id: T): T[] {
  const index = order.indexOf(id)
  if (index < 0 || index >= QUICK_PLACES || order.length <= QUICK_PLACES) return [...order]
  return moveNavigationPlace(order, id, QUICK_PLACES)
}
