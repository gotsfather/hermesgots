/**
 * The agenda's week: the seven days around the day the list is showing, that day filled in and today
 * marked with the app's accent, under the month those days fall in.
 *
 * It is a strip of day cells, not a month grid — an agenda's reader is moving through days, and a
 * week is the smallest stretch that still orients them. It follows the list: as the reader scrolls,
 * the screen hands this the day the list has reached, so the strip turns over a week at a time and
 * the filled day moves under the thumb. A press on a cell asks the list to go there.
 *
 * The week starts on Monday, the week the pasted timeline's own tablist drew, and every cell is a
 * 44px target whatever the words inside it come to.
 */
import { cn } from "@/lib/utils"

const WEEKDAY = new Intl.DateTimeFormat(undefined, { weekday: "narrow" })
const LONG = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" })
const MONTH = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" })

/** Whether two instants name the same day on this device's clock. */
export const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate()

/** The seven days of the week `day` stands in, Monday first, each a local midnight. */
export function weekOf(day: Date) {
  const start = new Date(day)
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, offset) => {
    const date = new Date(start)
    date.setDate(start.getDate() + offset)
    return date
  })
}

export function RoutineWeekStrip({
  day,
  onPick,
  today = new Date(),
}: {
  /** The day the list is showing: filled in the strip, and the week the strip draws. */
  day: Date
  /** A press on one of the week's days, which asks the list to go there. */
  onPick: (day: Date) => void
  /** Today, marked in the accent whenever it is not the day shown. */
  today?: Date
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <p className="px-1 text-center text-xs font-medium text-muted-foreground">
        {MONTH.format(day)}
      </p>
      <div role="group" aria-label="Week" className="grid grid-cols-7 gap-1">
        {weekOf(day).map((date) => {
          const shown = sameDay(date, day)
          const isToday = sameDay(date, today)
          return (
            <button
              key={date.toISOString()}
              type="button"
              aria-pressed={shown}
              aria-label={`${LONG.format(date)}${isToday ? ", today" : ""}`}
              onClick={() => onPick(date)}
              className={cn(
                "flex h-12 flex-col items-center justify-center rounded-xl transition-colors",
                shown ? "bg-muted" : "hover:bg-muted/60",
              )}
            >
              <span className="text-[10px] font-medium text-muted-foreground uppercase">
                {WEEKDAY.format(date)}
              </span>
              <span
                className={cn(
                  "grid size-7 place-items-center rounded-full text-sm tabular-nums",
                  shown
                    ? "bg-foreground font-semibold text-background"
                    : isToday
                      ? "font-semibold text-primary"
                      : "text-foreground",
                )}
              >
                {date.getDate()}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
