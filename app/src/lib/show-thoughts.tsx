/**
 * Whether a reply's thinking reads at all (ADR 0206), read once for the app rather than once per
 * message: a thread can hold hundreds of rows, and a subscription in each of them would re-render
 * every one the moment the settings row answers — which is also a render in the middle of a reply's
 * typing. The provider is mounted over the app's routes; a message reads the value and draws what it
 * is told.
 */
import { createContext, useContext, type ReactNode } from "react"
import { useLiveQuery } from "dexie-react-hooks"

import { getSettings } from "@/lib/db"

/** Shown until the settings row answers: the switch ships on, so the first paint has them. */
const ShowThoughts = createContext(true)

export function ShowThoughtsProvider({ children }: { children: ReactNode }) {
  const shown = useLiveQuery(async () => (await getSettings()).showThoughts, []) ?? true
  return <ShowThoughts.Provider value={shown}>{children}</ShowThoughts.Provider>
}

/** What a thread reads: the switch's answer for the whole app, and shown where nothing provides one. */
export const useShowThoughts = () => useContext(ShowThoughts)
