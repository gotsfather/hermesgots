/**
 * The news a feature's row reports: the items its screen draws, each with the moment it last moved,
 * and the one rule that says whether any of them is past its read point. It is what the sidebar's
 * four feature rows ask — Chat, Code, Research and Meetings wear the same mark — so a feature's list
 * can grow a row without every caller learning the comparison again.
 *
 * Pure but for the read-point rule it hands to (`session-work.ts`): `newsOf` answers over the records
 * the device already holds and reads no store of its own.
 */

import { hasNews } from "./session-work.ts"

/** An item a feature's row counts: its id, and the moment its last activity moved. */
export interface NewsItem {
  id: string
  at: number
}

/**
 * The read points a feature's items are measured against, by item id — the read statuses a screen
 * holds (`read-state.ts`). An id absent here has been read nowhere and holds no news.
 */
export type ReadPoints = Record<string, number | undefined>

/**
 * Whether any of a feature's items holds news — its moment later than its read point — which is what
 * the feature's row wears. One rule for the four rows, so they cannot disagree about what news is.
 */
export function newsOf(items: readonly NewsItem[], read: ReadPoints): boolean {
  return items.some((item) => hasNews(item.at, read[item.id]))
}
