import { useLiveQuery } from "dexie-react-hooks"
import { useMemo } from "react"

import { botHost, botLabels, botName } from "@/lib/bot-name"
import { db, listProfiles } from "@/lib/db"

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
  const labels = useLiveQuery(async () => (id ? botLabels(await listProfiles()) : undefined), [id])
  return id ? labels?.get(id) : undefined
}

/**
 * The host a page shows under a bot's bare name, where a namesake makes it worth saying (ADR 0253):
 * read against every bot on the device, as `useBotLabels` reads its labels, so a page and a list
 * cannot disagree about whether this bot needs one.
 */
export function useBotHost(id: string | undefined): string | undefined {
  const peers = useLiveQuery(async () => (id ? listProfiles() : undefined), [id])
  const bot = peers?.find((one) => one.id === id)
  return bot && peers ? botHost(bot, peers) : undefined
}

/**
 * The name a bot's own screen says for it, with no host (ADR 0253): a bar, a pane or a row that is the
 * bot's own reads the name its host gave it, where a list of bots says which host each answers at.
 * Read from the one profile rather than the whole table, since a screen naming one bot needs one.
 */
export function useBotName(id: string | undefined): string | undefined {
  const bot = useLiveQuery(async () => (id ? db.profiles.get(id) : undefined), [id])
  return bot ? botName(bot) : undefined
}
