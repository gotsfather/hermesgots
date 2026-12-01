/**
 * A routine's state, worn as one badge wherever a routine is drawn: the list's card and the routine's
 * own screen say the same word in the same tone, because both ask `routineState` and both draw it
 * here. `latest` is the job's newest run, where the screen has one; a screen that read the job alone
 * leaves it off and the job's own last run speaks for it.
 */
import { Badge } from "@/components/ui/badge"
import { routineState, type CronRun, type RoutineTone } from "@/lib/cron"
import type { CronJob } from "@/lib/hermes"

/** How each of the routine's tones is drawn: the badge the card has always worn for that state. */
const TONE: Record<
  RoutineTone,
  { variant?: "secondary" | "destructive" | "outline"; className?: string }
> = {
  secondary: { variant: "secondary" },
  warning: { className: "bg-warning/15 text-warning" },
  destructive: { variant: "destructive" },
  outline: { variant: "outline" },
  success: { className: "bg-success/15 text-success" },
}

export function RoutineBadge({ job, latest }: { job: CronJob; latest?: CronRun }) {
  const { word, tone } = routineState(job, latest)
  return <Badge {...TONE[tone]}>{word}</Badge>
}
