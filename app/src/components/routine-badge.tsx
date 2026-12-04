/**
 * A routine's state, worn as one badge wherever a routine is drawn: the list's card and the routine's
 * own screen say the same word in the same tone, because both ask `routineState` and both draw it
 * here. `latest` is the job's newest run, where the screen has one; a screen that read the job alone
 * leaves it off and the job's own last run speaks for it.
 *
 * How a tone is drawn lives here rather than in the routines domain (`cron.ts`), which knows the
 * states and says nothing about Tailwind: this table is the one place a tone becomes a badge's props
 * and a line's ink, so a badge and the heading's mark cannot say one state in two colours.
 */
import { Badge } from "@/components/ui/badge"
import { routineState, type CronRun, type RoutineTone } from "@/lib/cron"
import type { CronJob } from "@/lib/hermes"

const TONE: Record<
  RoutineTone,
  {
    variant?: "secondary" | "destructive" | "outline"
    className?: string
    /** The text colour a heading's mark wears for this tone. */
    text: string
  }
> = {
  secondary: { variant: "secondary", text: "text-muted-foreground" },
  warning: { className: "bg-warning/15 text-warning-ink", text: "text-warning-ink" },
  destructive: { variant: "destructive", text: "text-destructive-ink" },
  outline: { variant: "outline", text: "text-muted-foreground" },
  success: { className: "bg-success/15 text-success", text: "text-success" },
}

/** The ink a plain-text mark (the one screen's heading) wears for a tone. */
export function toneText(tone: RoutineTone): string {
  return TONE[tone].text
}

export function RoutineBadge({ job, latest }: { job: CronJob; latest?: CronRun }) {
  const { word, tone } = routineState(job, latest)
  const { variant, className } = TONE[tone]
  return (
    <Badge variant={variant} className={className}>
      {word}
    </Badge>
  )
}
