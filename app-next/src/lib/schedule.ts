/**
 * The shapes a routine's form can say — how often it runs, and for the timed ones, at what time —
 * plus `custom`, which is any other expression taken exactly as it was typed. A stored schedule no
 * preset rebuilds opens here rather than being rewritten into something that means less.
 *
 * Only the type lives here for now: the routines board's sample rows use it. The rules that read and
 * write a cron schedule arrive with the Routines milestone, with their tests.
 */
export type SchedulePreset = "minutes" | "hours" | "daily" | "weekdays" | "once" | "custom"
