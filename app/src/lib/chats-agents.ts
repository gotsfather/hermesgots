/**
 * What the Chat list draws where its grid of bot tiles stands, as this device remembers it: `grid`,
 * the faces every bot the pill keeps is a door through, or `agents`, one row a bot placed by the
 * newest answer it said. It is the device's own record — the account's appearance record is never read
 * for it and never written by it — one `deviceRecord` (`store.ts`): read once, written whole, and
 * subscribe-able so a mounted list re-draws when the reader picks the other drawing.
 *
 * A record this build cannot read draws the grid: that is the drawing the list has always had, and
 * turning a reader's list into a different one on a value nobody asked for is the worse mistake.
 */

import { deviceRecord } from "./store.ts"

export const KEY = "gots:chats-agents"

/** Which of the list's two drawings this device draws over its threads. */
export type AgentsView = "grid" | "agents"

/** The record as it is stored: `agents` where the reader picked it, and the grid for everything else. */
export function parseView(stored: string | null): AgentsView {
  try {
    return JSON.parse(stored ?? "null") === "agents" ? "agents" : "grid"
  } catch {
    return "grid"
  }
}

const view = deviceRecord(KEY, parseView, (): AgentsView => "grid")

/** The drawing this device draws now. A screen that draws it should subscribe through `useAgentsView`. */
export const agentsView = (): AgentsView => view.get()

/** Draws the agents from now on (or the grid again), writing the record on this device alone. */
export const setAgentsView = (next: AgentsView) => view.set(next)

/** Re-draws whatever reads the drawing when the reader picks the other one. */
export const useAgentsView = view.use
