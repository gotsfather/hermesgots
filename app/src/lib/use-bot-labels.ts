import { useLiveQuery } from "dexie-react-hooks"
import { useMemo } from "react"

import { botLabels } from "@/lib/bot-name"
import { listProfiles } from "@/lib/db"

/**
 * Every bot on this device, labelled against every other one (ADR 0149). One peer set for every list
 * on purpose: a list that labelled against only the bots it draws would name one bot two ways — a bot
 * whose namesake is turned off reads bare here and with its host there.
 */
export function useBotLabels() {
  const profiles = useLiveQuery(listProfiles, [])
  // Memoised on the read rather than rebuilt every render: a list's rows are labelled in a memo that
  // takes this map as a dependency (`useBotRows`), and a fresh map each render would re-run it — and
  // every row with it — on every render of the screen drawing the list.
  return useMemo(() => botLabels(profiles ?? []), [profiles])
}

/**
 * One bot's label, for a screen that names a single bot rather than drawing a list: the same label
 * `useBotLabels` puts in its map, read the same way, so a control over a bot and a row of it cannot
 * name it two ways.
 *
 * A screen with no bot of its own — a room opened from the merged list — asks with `undefined` and
 * reads no profile at all: there is no id to answer for, and the table is left alone until one is
 * asked about.
 */
export function useBotLabel(id: string | undefined): string | undefined {
  // The condition is in the query rather than in the hook call: a hook cannot be asked for on one,
  // but a read can, so a screen naming no bot never opens the table.
  const labels = useLiveQuery(async () => (id ? botLabels(await listProfiles()) : undefined), [id])
  return id ? labels?.get(id) : undefined
}
