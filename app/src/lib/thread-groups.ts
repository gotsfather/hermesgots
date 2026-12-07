/**
 * A bot's threads as the profile draws them: the rows under the head of the time they moved, Today,
 * Yesterday, This Week, This Month, then the month's own name for an earlier month of this year, and
 * the year alone for anything older.
 *
 * A row is dated by the clock the list is ordered by — `latest`, the newest message of either role,
 * or the bot's own arrival where the reader's tail was not read (`at`), which is what
 * `chat-list.ts` orders by too — so a group never lifts a row above rows newer than it.
 *
 * The reader's archived threads are no part of it: archiving is the act that put the row away, and
 * only the chat list's Archived pill is its way back. Groups keep the order their rows arrived in,
 * and a group with nothing in it is never drawn.
 */
import { keptBy, type ChatListRow } from "./chat-list.ts"

const DAY_MS = 86_400_000

/** The group a row's clock puts it in, as the words that head it. */
export interface ThreadGroup<T> {
  label: string
  items: T[]
}

/** What a thread row needs to be grouped: its clocks, and the mark that puts it out of this tab. */
export type ThreadStanding = Pick<ChatListRow, "at" | "latest" | "archived">

const MONTH = new Intl.DateTimeFormat("en", { month: "long" })

/**
 * The rows grouped by when they moved, newest group first, as the list's own order already puts
 * them. Nothing is re-ordered: the group a row lands in only draws a head over where it stood.
 */
export function threadGroups<T extends ThreadStanding>(
  rows: readonly T[],
  now: number,
): ThreadGroup<T>[] {
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  const today = start.getTime()
  const month = start.getMonth()
  const year = start.getFullYear()
  // The list's own word for a pill that keeps unarchived rows: the archive mark is answered by the
  // one rule every list reads, so this tab cannot disagree with the Archived pill.
  const kept = rows.filter((row) => keptBy("all", row))
  const groups: ThreadGroup<T>[] = []
  const byLabel = new Map<string, ThreadGroup<T>>()
  for (const row of kept) {
    const label = labelOf(row.latest ?? row.at, { today, month, year })
    let group = byLabel.get(label)
    if (!group) {
      group = { label, items: [] }
      byLabel.set(label, group)
      groups.push(group)
    }
    group.items.push(row)
  }
  return groups
}

/** The one head a moment's row stands under, from the day's first instant and the month now is in. */
function labelOf(at: number, now: { today: number; month: number; year: number }): string {
  if (at >= now.today) return LABELS.today
  if (at >= now.today - DAY_MS) return LABELS.yesterday
  if (at >= now.today - 6 * DAY_MS) return LABELS.week
  const date = new Date(at)
  if (date.getFullYear() === now.year) {
    if (date.getMonth() === now.month) return LABELS.month
    return MONTH.format(date)
  }
  return String(date.getFullYear())
}

const LABELS = {
  today: "Today",
  yesterday: "Yesterday",
  week: "This Week",
  month: "This Month",
} as const
