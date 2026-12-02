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
