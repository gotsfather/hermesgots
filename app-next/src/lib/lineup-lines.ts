/** The line each place wears in Lineup's sidebar, rail and dock: every bot's, added up. */
import { NO_LINES, type PlaceLine } from "@/components/menu-data"
import type { HubPlaceId } from "@/lib/place-order"
import type { Thread } from "@/components/threads-data"
import { isFailing, isPaused, routinesOf } from "@/lib/routine-plan"

export function lineupLines(
  rows: Thread[],
  mains: Thread[],
  jobs: Map<string, unknown[]>,
): Record<HubPlaceId, PlaceLine> {
  const lineOf = (of: Thread[]): PlaceLine => {
    const live = of.filter((r) => !r.archived && r.state !== "resolved")
    const waits = live.filter((r) => r.state === "waiting").length
    if (waits)
      return { line: `${waits} ${waits === 1 ? "needs" : "need"} you`, tone: "info", dot: true }
    const unread = live.filter((r) => r.unread).length
    return unread ? { line: `${unread} unread`, tone: "info", dot: true } : { line: "" }
  }
  const failing = [...jobs.values()]
    .flatMap((mine) => routinesOf({ jobs: mine }))
    .filter((r) => isFailing(r) && !isPaused(r)).length
  return {
    ...NO_LINES,
    chat: { ...lineOf(mains), name: "Bots" },
    threads: lineOf(rows.filter((r) => r.kind === "chat")),
    code: lineOf(rows.filter((r) => r.kind === "session")),
    rooms: lineOf(rows.filter((r) => r.kind === "room")),
    routines: failing ? { line: `${failing} failing`, tone: "danger" } : { line: "" },
  }
}
