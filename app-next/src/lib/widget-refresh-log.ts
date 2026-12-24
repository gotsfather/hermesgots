/**
 * What became of each home screen widget refresh the phone drew itself, as text a reader can paste
 * (Developer › Widgets, ADR 0315). Import-free, so the unit tier reads it without a phone.
 */
export interface WidgetRefresh {
  at: number
  title: string
  /** The widget's own refresh, in minutes; 0 for by hand. */
  every: number
  /** Whether its clock asked, rather than the app, a resize or a theme change. */
  clock: boolean
  outcome: string
  ms: number
  screenOn: boolean
  /** Android's standby bucket for the app: 10 is active, 45 restricted. */
  bucket?: number
}

const two = (n: number) => String(n).padStart(2, "0")
export function refreshTime(at: number): string {
  const d = new Date(at)
  return `${two(d.getHours())}:${two(d.getMinutes())}`
}

const drawn = (one: WidgetRefresh) => one.outcome.startsWith("drawn")

/** The row's value: how many refreshes were drawn, and when the last one was. */
export function refreshSummary(entries: readonly WidgetRefresh[]): string {
  if (entries.length === 0) return "None yet"
  const last = entries.filter(drawn).at(-1)
  const count = `${entries.filter(drawn).length} of ${entries.length} drawn`
  return last ? `${count}, last ${refreshTime(last.at)}` : count
}

/** Every refresh, oldest first, with the gap since the widget's one before it. */
export function refreshReport(entries: readonly WidgetRefresh[]): string {
  const before = new Map<string, number>()
  return entries
    .map((one) => {
      const d = new Date(one.at)
      const previous = before.get(one.title)
      before.set(one.title, one.at)
      return [
        `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${refreshTime(one.at)}`,
        one.title,
        one.outcome,
        `${(one.ms / 1000).toFixed(1)}s`,
        one.clock ? `clock, every ${one.every} min` : "asked",
        ...(previous === undefined
          ? []
          : [`${Math.round((one.at - previous) / 60_000)} min since`]),
        one.screenOn ? "screen on" : "screen off",
        ...(one.bucket === undefined ? [] : [`bucket ${one.bucket}`]),
      ].join(" | ")
    })
    .join("\n")
}
