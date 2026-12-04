/**
 * A routine's state, worn as one badge wherever a routine is drawn: the list's card and the routine's
 * own screen say the same word in the same tone, because both ask `routineState` and both draw it
 * here. `latest` is the job's newest run, where the screen has one; a screen that read the job alone
 * leaves it off and the job's own last run speaks for it.
 */
import { Badge } from "@/components/ui/badge"
import { ROUTINE_TONE, routineState, type CronRun } from "@/lib/cron"
import type { CronJob } from "@/lib/hermes"

export function RoutineBadge({ job, latest }: { job: CronJob; latest?: CronRun }) {
  const { word, tone } = routineState(job, latest)
  const { variant, className } = ROUTINE_TONE[tone]
  return (
    <Badge variant={variant} className={className}>
      {word}
    </Badge>
  )
}
