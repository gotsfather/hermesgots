/**
 * The routines screen's drawing, as this device remembers it: `list`, the cards every bot's routines
 * are folded into, or `agenda`, the same jobs laid out by the days they run on. It is the device's own
 * record — the account's appearance record is never read for it and never written by it — one
 * `deviceRecord` (`store.ts`): read once, written whole, and subscribe-able so a mounted screen
 * re-draws when the reader picks the other drawing.
 *
 * A record this build cannot read draws the list: opening a screen on a calendar nobody asked for is
 * the worse of the two mistakes, and the list is the drawing the screen has always had.
 */

import { deviceRecord } from "./store.ts"

export const KEY = "gots:routines-view"

/** Which of the screen's two drawings this device draws. */
export type RoutineView = "list" | "agenda"

/** The record as it is stored: `agenda` where the reader picked it, and the list for everything else. */
export function parseView(stored: string | null): RoutineView {
  try {
    return JSON.parse(stored ?? "null") === "agenda" ? "agenda" : "list"
  } catch {
    return "list"
  }
}

const view = deviceRecord(KEY, parseView, (): RoutineView => "list")

/** The drawing this device draws now. A screen that draws it should subscribe through `useRoutineView`. */
export const routineView = (): RoutineView => view.get()

/** Draws the list or the agenda from now on, writing the record on this device alone. */
export const setRoutineView = (next: RoutineView) => view.set(next)

/** Re-draws whatever reads the drawing when the reader picks the other one. */
export const useRoutineView = view.use
