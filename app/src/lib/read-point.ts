/**
 * The **read point** of an item: the moment it has been read to, as the later of the two facts the
 * app keeps about a read — this device's **read mark** (the moment its own screen had the item
 * rendered here, `read-marks.ts`) and the account's **read status** (the moment it was read on any
 * device, `read-state.ts`, ADR 0185).
 *
 * A pulled status is never adopted into the marks, so the two stay different claims rather than one
 * store fed from the other, and a dot measures the later of them (`readPointOf` in `session-work.ts`
 * holds the rule). That is what lets a marker clear on a device that did not read the item, while a
 * device offline since its own read still knows the thread was rendered. An item read nowhere has no
 * point at all, so nothing is ever behind it.
 */
import { useCallback } from "react"

import { readMark, useReadMarks } from "@/lib/read-marks"
import { readAt, useReadState } from "@/lib/read-state"
import { readPointOf, type ReadPoint } from "@/lib/session-work"

/** One item's read point, as it stands now: nothing where it has been read nowhere. */
export const readPoint = (itemId: string): number | undefined =>
  readPointOf(readMark(itemId), readAt(itemId))

/**
 * The read points of any item, re-rendering whatever draws a dot when either fact moves — a screen
 * holding rows asks this once and looks each row up, rather than subscribing to one store and
 * missing the other.
 */
export function useReadPoint(): ReadPoint {
  const marks = useReadMarks()
  const status = useReadState()
  return useCallback<ReadPoint>(
    (itemId) => readPointOf(marks[itemId], status[itemId]),
    [marks, status],
  )
}
