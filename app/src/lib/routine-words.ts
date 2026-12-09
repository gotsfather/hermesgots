/**
 * The words a routine's times are said in on the Routines screens: the next run as a day and a
 * clock over how far off it is, when it last ran, and how long a run took. Import-free, so `scripts/test-routine-words.mjs` runs it as a pure rule.
 */

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** "in 1 min", "in 40 min", "in 3 hr", "in 2 days": how far off a run still ahead is. */
export function untilWords(next: number, now: number): string {
  const minutes = Math.max(1, Math.round((next - now) / MINUTE))
  if (minutes < 60) return `in ${minutes} min`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `in ${hours} hr`
  const days = Math.round(hours / 24)
  return `in ${days} ${days === 1 ? "day" : "days"}`
}

/** "1 min ago", "3 hr ago", "2 days ago". */
export function agoWords(then: number, now: number): string {
  const minutes = Math.max(1, Math.round((now - then) / MINUTE))
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} hr ago`
  const days = Math.round(hours / 24)
  return `${days} ${days === 1 ? "day" : "days"} ago`
}

/** Midnight of the day `time` falls on, on this device's clock. */
function dayStart(time: number): number {
  const day = new Date(time)
  day.setHours(0, 0, 0, 0)
  return day.getTime()
}

/** "Today", "Yesterday", "Tomorrow", else the date: "Mon, Dec 7". */
export function dayWords(time: number, now: number): string {
  const diff = Math.round((dayStart(now) - dayStart(time)) / DAY)
  if (diff === 0) return "Today"
  if (diff === 1) return "Yesterday"
  if (diff === -1) return "Tomorrow"
  return new Date(time).toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })
}

/** A clock time in the reader's own format: "7:30 AM". */
export function clockWords(time: number): string {
  return new Date(time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
}

/** "48s", "3m 32s": how long a run took. */
export function durationWords(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000))
  if (seconds < 60) return `${seconds}s`
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`
}
