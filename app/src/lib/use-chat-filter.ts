/**
 * The pill one list keeps on this device, read against the pills the screen drawing it holds.
 *
 * `key` is the list's own address (`/chat`, `/code`, `/projects`), not a bot's id: the filter map
 * holds one pill per list, and a list's address is a key no profile id can be. It is read as the key
 * itself rather than the settings row, since a live query answering a fresh object would re-render
 * the list on every sync write (the reason `useStoredSort` records).
 *
 * The answer is the pill the screen actually holds: a kept key it offers is that pill, and a key it
 * has not got — a pill from a screen this one no longer draws, or one another list keeps there —
 * falls to the first pill. So every list asks one question, and no list needs a validator of its own.
 * Generic over the pills' key, so each caller gets its own union back rather than every list's.
 */
import { useLiveQuery } from "dexie-react-hooks"

import { chatFilterOf } from "@/lib/db"

export function useChatFilter<K extends string>(key: string, pills: readonly { key: K }[]): K {
  const kept = useLiveQuery(async () => (await chatFilterOf(key)) ?? null, [key])
  const held = kept === null ? undefined : pills.find((pill) => pill.key === (kept as string))
  return (held ?? pills[0]).key
}
