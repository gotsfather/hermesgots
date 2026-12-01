/**
 * A routine's form, as the values it opens with: the five settings a save writes, read from the job the
 * host answered. This is the module's first half; the patch a save sends is built here too, when the
 * form learns to write.
 *
 * `schedule` is the string the host's own parser accepts that means what the stored schedule means — an
 * interval's `<minutes>m`, a cron expression as it is stored, a one-shot's own `run_at` text, and a
 * display nothing else can read, as it stands — so the form opens saying the job's own when, in the one
 * grammar a save is written in.
 */
import type { CronJob } from "@/lib/hermes"
import { readSchedule } from "@/lib/schedule"

/** What a routine's form holds, field by field, as a save would write it. */
export interface RoutineDraft {
  name: string
  prompt: string
  /** The schedule string the host parses, meaning what the stored schedule means. */
  schedule: string
  /** Where a run delivers: `gots…` for this bot's chats, `local` for nowhere, another target as stored. */
  deliver: string
  skills: string[]
}

/** The job's schedule as the string a save would send, meaning the same thing. */
export function scheduleTextOf(job: CronJob): string {
  const value = readSchedule(job.schedule)
  switch (value.kind) {
    case "interval":
      return `${value.minutes}m`
    case "cron":
      return value.expr
    case "once":
      // `readSchedule` reads a one-shot only where the stored text parses, so that text is the value.
      return job.schedule.runAt ?? new Date(value.at).toISOString()
    case "display":
      return value.text
  }
}

/** The values a routine's form opens with: what the host holds, and nothing invented. */
export function draftOf(job: CronJob): RoutineDraft {
  return {
    name: job.name,
    prompt: job.prompt,
    schedule: scheduleTextOf(job),
    deliver: job.deliver,
    skills: [...job.skills],
  }
}
