/**
 * The routines agenda's one drawing: a continuous list of days, each a heading and the runs of that
 * day in time order, with the time in a gutter so a column of runs can be read at a glance.
 *
 * It is the shape this app kept from the tasks-and-events timeline it was asked for: the day-by-day
 * rail, the toned mark beside each run and the time on the left. The timeline's own header, its day
 * tablist, its add form and its attendees answered a week calendar; none of them is here. The marks
 * are the app's 8px state dots rather than a plate, and a run is a row, so a day reads as one card
 * (DESIGN.md: rows are square inside their group, the mark says a state and never carries words).
 *
 * Every day of the window is drawn, an empty one as its heading alone with "No runs" quiet beside
 * it: the list runs from the oldest day to the newest without gaps, so the week strip above it can
 * follow the reader down a stretch nobody scheduled.
 *
 * Nothing here knows what a routine is: a caller hands over days of items and what a press on one
 * means. That keeps the routine's vocabulary, and the check that names its state, out of `ui/`.
 */
import { PencilIcon } from "lucide-react"

import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"

/** The tone a run's dot is drawn in: its state, with no words on the screen. */
export type TimelineTone = "success" | "warning" | "destructive" | "muted"

/** One run, or one item, on a day. */
export interface TimelineItem {
  id: string
  /** The words the item is read by. */
  title: string
  /** The one muted line under the title: whose it is and how often it repeats. */
  line?: string
  /** The time it starts, in the app's own words. */
  time: string
  /** The state the dot carries, in words for assistive tech: the mark's colour alone is not it. */
  status?: string
  tone?: TimelineTone
  /** A day that has gone is drawn quieter, so today stands out of the list. */
  past?: boolean
  /**
   * Whether the row itself is a press. A day that has not come holds no run to open, so its row
   * stands as words and only its edit control can be pressed.
   */
  pressable?: boolean
  /**
   * Whether the row carries a pencil onto the routine's settings. A host whose plugin is missing has
   * no screen to write, so its runs are drawn without one.
   */
  editable?: boolean
}

/** One day of the agenda: its key, the words that name it, and what runs on it. */
export interface TimelineDay {
  key: string
  /** `Today`, `Tomorrow`, or the weekday. */
  label: string
  /** `Sat, Dec 5`. */
  date: string
  items: TimelineItem[]
}

const TONE: Record<TimelineTone, string> = {
  success: "bg-success",
  warning: "bg-warning",
  destructive: "bg-destructive",
  muted: "bg-muted-foreground/40",
}

export interface TasksEventsTimelineProps {
  days: TimelineDay[]
  /** What a press on a run means, where the caller has something to open. */
  onPick?: (id: string) => void
  /** What the pencil beside a run opens, where the caller has a screen to edit it on. */
  onEdit?: (id: string) => void
  className?: string
}

export function TasksEventsTimeline({ days, onPick, onEdit, className }: TasksEventsTimelineProps) {
  return (
    <div className={cn("flex flex-col gap-4", className)}>
      {days.map((day) => (
        // The key rides as an attribute so a screen that scrolls this list can name the day it
        // landed on without walking a second structure.
        <section key={day.key} data-agenda-day={day.key} className="flex flex-col gap-1.5">
          <h3 className="flex items-baseline gap-2 px-1 text-sm">
            <span className="font-medium">{day.label}</span>
            <span className="text-xs text-muted-foreground">{day.date}</span>
            {day.items.length === 0 && (
              <span className="ml-auto text-xs text-muted-foreground">No runs</span>
            )}
          </h3>
          {day.items.length > 0 && (
            <Card className="gap-0 rounded-3xl py-0">
              {day.items.map((item) => {
                const pressable = Boolean(onPick) && item.pressable !== false
                const row = (
                  <>
                    <span className="w-14 shrink-0 text-left font-mono text-[11px] text-muted-foreground tabular-nums">
                      {item.time}
                    </span>
                    <span
                      aria-hidden
                      className={cn("size-2 shrink-0 rounded-full", TONE[item.tone ?? "muted"])}
                    />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span
                        className={cn(
                          "truncate text-[15px] font-medium",
                          item.past && "text-muted-foreground",
                        )}
                      >
                        {item.title}
                      </span>
                      {item.line && (
                        <span className="truncate text-xs text-muted-foreground">{item.line}</span>
                      )}
                    </span>
                  </>
                )
                const className = cn(
                  "flex min-h-16 min-w-0 flex-1 items-center gap-3 px-4 py-2.5 text-left",
                  pressable && "transition-colors hover:bg-accent focus-visible:bg-accent",
                  pressable && "focus-visible:outline-none",
                )
                return (
                  <div key={item.id} className="flex items-center">
                    {pressable && onPick ? (
                      <button
                        type="button"
                        onClick={() => onPick(item.id)}
                        aria-label={[day.label, item.time, item.title, item.status, item.line]
                          .filter(Boolean)
                          .join(", ")}
                        className={className}
                      >
                        {row}
                      </button>
                    ) : (
                      <div className={className}>{row}</div>
                    )}
                    {onEdit && item.editable !== false && (
                      // The pencil is its own control, never nested in the row's: a run's output and
                      // the routine's settings are two different screens.
                      <button
                        type="button"
                        onClick={() => onEdit(item.id)}
                        aria-label={`Edit ${item.title}`}
                        className="mr-1 grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:bg-accent focus-visible:outline-none"
                      >
                        <PencilIcon className="size-4" />
                      </button>
                    )}
                  </div>
                )
              })}
            </Card>
          )}
        </section>
      ))}
    </div>
  )
}

export default TasksEventsTimeline
