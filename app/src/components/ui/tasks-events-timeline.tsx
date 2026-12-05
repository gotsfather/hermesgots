/**
 * The routines agenda's one drawing: days down the page, each a card of the runs that day, in time
 * order, with the time in a gutter so a column of runs can be read at a glance.
 *
 * It is the shape this app kept from the tasks-and-events timeline it was asked for: the day-by-day
 * rail, the toned mark beside each run and the time on the left. The timeline's own header, its day
 * tablist, its add form and its attendees answered a week calendar; none of them is here. The marks
 * are the app's 8px state dots rather than a plate, and a run is a row, so a day reads as one card
 * (DESIGN.md: rows are square inside their group, the mark says a state and never carries words).
 *
 * Nothing here knows what a routine is: a caller hands over days of items and what a press on one
 * means. That keeps the routine's vocabulary, and the check that names its state, out of `ui/`.
 */
import { ChevronRightIcon } from "lucide-react"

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

/** A group of days under one label: the next thirty, the past thirty. */
export interface TimelineSection {
  key: string
  label: string
  days: TimelineDay[]
}

const TONE: Record<TimelineTone, string> = {
  success: "bg-success",
  warning: "bg-warning",
  destructive: "bg-destructive",
  muted: "bg-muted-foreground/40",
}

export interface TasksEventsTimelineProps {
  sections: TimelineSection[]
  /** What a press on a run means, where the caller has something to open. */
  onPick?: (id: string) => void
  className?: string
}

export function TasksEventsTimeline({ sections, onPick, className }: TasksEventsTimelineProps) {
  return (
    <div className={cn("flex flex-col gap-6", className)}>
      {sections.map((section) => (
        <section key={section.key} aria-label={section.label} className="flex flex-col gap-3">
          <h2 className="px-1 text-xs font-medium text-muted-foreground">{section.label}</h2>
          {section.days.map((day) => (
            <div key={day.key} className="flex flex-col gap-1.5">
              <h3 className="flex items-baseline gap-2 px-1 text-sm">
                <span className="font-medium">{day.label}</span>
                <span className="text-xs text-muted-foreground">{day.date}</span>
              </h3>
              <Card className="gap-0 divide-y divide-border/60 rounded-3xl py-0">
                {day.items.map((item) => {
                  const row = (
                    <>
                      <span className="w-16 shrink-0 text-right font-mono text-[11px] text-muted-foreground tabular-nums">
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
                          <span className="truncate text-xs text-muted-foreground">
                            {item.line}
                          </span>
                        )}
                      </span>
                      {onPick && (
                        <ChevronRightIcon
                          aria-hidden
                          className="size-4 shrink-0 text-muted-foreground/60"
                        />
                      )}
                    </>
                  )
                  const className = cn(
                    "flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left",
                    onPick && "transition-colors hover:bg-accent",
                  )
                  return onPick ? (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onPick(item.id)}
                      aria-label={[day.label, item.time, item.title, item.status, item.line]
                        .filter(Boolean)
                        .join(", ")}
                      className={cn(
                        className,
                        "focus-visible:bg-accent focus-visible:outline-none",
                      )}
                    >
                      {row}
                    </button>
                  ) : (
                    <div key={item.id} className={className}>
                      {row}
                    </div>
                  )
                })}
              </Card>
            </div>
          ))}
        </section>
      ))}
    </div>
  )
}

export default TasksEventsTimeline
