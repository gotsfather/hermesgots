import type { Conversation, Profile } from "@/lib/db"
import {
  HermesError,
  controlCronJob,
  createCronJob,
  deleteCronJob,
  getCronJob,
  listCronJobs,
  listCronRuns,
  updateCronJob,
  type CronExecutionRun,
  type CronJob,
  type CronJobUpdate,
} from "@/lib/hermes"
/** Bars shown per job. */
export const HISTORY_LENGTH = 24

export type CronRunStatus = "ok" | "failed" | "running" | "unknown"

/** One cron run from Hermes's execution ledger, through the Gots plugin. */
export interface CronRun {
  id: string
  jobId: string
  startedAt: number
  finishedAt?: number
  status: CronRunStatus
  error?: string
}

/** Hermes mixes unix seconds and ISO strings with an offset. */
function toMillis(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return value < 1e12 ? value * 1000 : value
  }
  if (typeof value === "string" && value) {
    const parsed = Date.parse(value)
    if (!Number.isNaN(parsed)) return parsed
  }
  return undefined
}

function toRun(run: CronExecutionRun): CronRun | undefined {
  const startedAt = toMillis(run.started_at ?? run.claimed_at)
  if (!startedAt) return undefined
  // A completed agent turn can still fail to deliver.
  const status: CronRunStatus =
    run.status === "completed"
      ? run.delivery_outcome === "failed"
        ? "failed"
        : "ok"
      : run.status === "failed"
        ? "failed"
        : run.status === "claimed" || run.status === "running"
          ? "running"
          : "unknown"
  const error =
    run.error ?? (run.delivery_outcome === "failed" ? "The result couldn't be delivered." : null)
  return {
    id: run.id,
    jobId: run.job_id,
    startedAt,
    finishedAt: toMillis(run.finished_at),
    status,
    error: error ?? undefined,
  }
}

export interface CronState {
  jobs: CronJob[]
  /** Each job's runs, oldest first. */
  runs: Record<string, CronRun[]>
}

/** The id prefix a routine's row carries, as the plugin derives it: `routine-<job>-<session>`. */
export const ROUTINE_ROW_PREFIX = "routine-"

/**
 * How long after a run ends its delivery may still be published: a row written while the chat was in
 * a turn is queued and lands when the lease clears, so it can trail the run's own end a little.
 */
const RUN_ROW_GRACE = 5 * 60_000

/**
 * The row a run published, where this device holds it: a routine's row is keyed by the job and
 * the session the run wrote — a session Hermes's ledger never names — and stamped with the delivery's
 * own time, which is the run's end. So the row of a run is that job's routine row written while the
 * run was finishing: no other job's can be, and a job that runs twice makes two rows at two times.
 *
 * `undefined` for a run nothing delivered, or whose row this device doesn't hold — a silent run, a
 * delivery this bot never saw, a row the reader deleted — which is the page's to say rather than the
 * run's to open.
 */
export function runRowOf(
  rows: readonly Pick<Conversation, "id" | "createdAt">[],
  jobId: string,
  run: Pick<CronRun, "startedAt" | "finishedAt">,
): string | undefined {
  const prefix = `${ROUTINE_ROW_PREFIX}${jobId}-`
  const end = run.finishedAt ?? run.startedAt
  let found: { id: string; away: number } | undefined
  for (const row of rows) {
    if (!row.id.startsWith(prefix)) continue
    if (row.createdAt < run.startedAt || row.createdAt > end + RUN_ROW_GRACE) continue
    const away = Math.abs(row.createdAt - end)
    if (!found || away < found.away) found = { id: row.id, away }
  }
  return found?.id
}

/** The Hermes server behind a bot doesn't have the Gots plugin. */
export class PluginMissingError extends Error {
  constructor() {
    super("The Gots plugin isn't installed on this Hermes server.")
    this.name = "PluginMissingError"
  }
}

/** A routine that isn't running now: its host holds it disabled, or its state says it is paused. */
export const isPaused = (job: CronJob) => !job.enabled || job.state === "paused"

/**
 * A job that is failing now: by the streak it is on, or by what its last run answered — the run's own
 * error, or a run that succeeded and whose delivery did not.
 */
export const isFailing = (job: CronJob) =>
  job.failureStreak > 0 || job.lastStatus === "error" || job.lastStatus === "delivery_failed"

/** What a bot's heading wears for its whole set: the word, and the tone it is drawn in. */
export interface RoutineMark {
  word: "Failing" | "Paused"
  tone: RoutineTone
}

/**
 * What a bot's whole set says about it, for its heading's mark: Failing where any job is failing,
 * else Paused where any job is paused, else nothing. It reads the bot's whole set rather than the
 * pill's, so a heading counts what the pill leaves and still names what the bot is.
 */
export function routineMark(jobs: readonly CronJob[]): RoutineMark | undefined {
  if (jobs.some(isFailing)) return { word: "Failing", tone: "destructive" }
  if (jobs.some(isPaused)) return { word: "Paused", tone: "secondary" }
  return undefined
}

/** The four states a screen narrows routines by, in the order their pills stand. */
export type RoutineFilter = "all" | "healthy" | "paused" | "failing"

/**
 * The pills over routines, each with the words it wears, the jobs it keeps and the sentence it says
 * when it keeps none. The kept set and the sentence live here beside `isPaused` and `isFailing`, so a
 * heading's count, a screen's cards and the words an empty pill says all read one rule rather than
 * each keeping its own copy of it.
 */
export const ROUTINE_FILTERS: readonly {
  key: RoutineFilter
  label: string
  empty: string
  keeps: (job: CronJob) => boolean
}[] = [
  { key: "all", label: "All", empty: "No routines yet.", keeps: () => true },
  {
    key: "healthy",
    label: "Healthy",
    empty: "No healthy routines.",
    keeps: (job) => job.enabled && !isFailing(job),
  },
  { key: "paused", label: "Paused", empty: "No paused routines.", keeps: isPaused },
  { key: "failing", label: "Failing", empty: "No failing routines.", keeps: isFailing },
]

/** The jobs one pill keeps, in the order they were handed over. A pill never re-orders them. */
export function filterRoutineJobs(jobs: readonly CronJob[], filter: RoutineFilter): CronJob[] {
  const entry = ROUTINE_FILTERS.find((one) => one.key === filter) ?? ROUTINE_FILTERS[0]
  return jobs.filter(entry.keeps)
}

/** What a pill says when it keeps nothing, by its key. */
export function emptyRoutines(filter: RoutineFilter): string {
  return (ROUTINE_FILTERS.find((entry) => entry.key === filter) ?? ROUTINE_FILTERS[0]).empty
}

/** The tone a routine's state is drawn in, one per state. */
export type RoutineTone = "secondary" | "warning" | "destructive" | "outline" | "success"

/**
 * How each tone is drawn: the badge's own props for a routine's state, and the colour a plain-text
 * mark (the one screen's heading) wears for the same tone. One table, so a badge and a heading cannot
 * say one state in two colours.
 */
export const ROUTINE_TONE: Record<
  RoutineTone,
  {
    variant?: "secondary" | "destructive" | "outline"
    className?: string
    /** The text colour a heading's mark wears for this tone. */
    mark: string
  }
> = {
  secondary: { variant: "secondary", mark: "text-muted-foreground" },
  warning: { className: "bg-warning/15 text-warning", mark: "text-warning" },
  destructive: { variant: "destructive", mark: "text-destructive" },
  outline: { variant: "outline", mark: "text-muted-foreground" },
  success: { className: "bg-success/15 text-success", mark: "text-success" },
}

/** What a routine's badge says, and the tone it is drawn in. */
export interface RoutineState {
  word: "Paused" | "Running" | "Failing" | "No runs yet" | "Healthy"
  tone: RoutineTone
}

/**
 * A routine as its badge reads it: the one rule a screen draws a routine's state from, so the list's
 * card and the routine's own screen cannot say different things about the same job. `latest` is the
 * job's newest run, where this device has one.
 */
export function routineState(job: CronJob, latest?: CronRun): RoutineState {
  if (isPaused(job)) return { word: "Paused", tone: "secondary" }
  if (job.state === "running" || latest?.status === "running") {
    return { word: "Running", tone: "warning" }
  }
  if (job.failureStreak > 0 || latest?.status === "failed") {
    return { word: "Failing", tone: "destructive" }
  }
  if (!latest) return { word: "No runs yet", tone: "outline" }
  return { word: "Healthy", tone: "success" }
}

/**
 * The sentence a failed cron call is drawn in: a host that has no cron says so in the app's own
 * words, a 404 says what it meant to the caller that knows (`missing`), and every other refusal is
 * the host's own sentence. A failure that is no refusal at all keeps the generic sentence.
 */
export function refusalWords(error: unknown, missing: string): string {
  if (error instanceof HermesError) {
    if (error.status === 501) return "Cron isn't available on this Hermes server."
    if (error.status === 404) return missing
    return error.message
  }
  return error instanceof Error ? error.message : "Couldn't load routines."
}

/**
 * Pause, resume or run a routine now. No screen reaches Hermes's client for a routine: this is the
 * one door, and it answers what the host holds after the write, `null` where it named no job.
 */
export function controlJob(
  profile: Profile,
  jobId: string,
  action: "pause" | "resume" | "run",
): Promise<CronJob | null> {
  return controlCronJob(profile, jobId, action)
}

/**
 * One routine as its host holds it, read by id. No screen reaches Hermes's client for a routine: this
 * is the one door, and a job the host no longer has is its 404, thrown for the screen to read.
 */
export function getRoutine(profile: Profile, jobId: string): Promise<CronJob> {
  return getCronJob(profile, jobId)
}

/**
 * Change a routine's settings: the fields the reader changed, and nothing else. No screen reaches
 * Hermes's client for a routine — this is the one door. The answer is the job the host now holds,
 * which is what a form re-bases its draft on.
 */
export function updateRoutine(
  profile: Profile,
  jobId: string,
  patch: CronJobUpdate,
): Promise<CronJob> {
  return updateCronJob(profile, jobId, patch)
}

/**
 * Make a routine from the five settings a form holds. The official `POST /api/jobs`, since a create
 * has nothing to be partial about; the answer is the job the host made, whose id the screen it lands
 * on names.
 */
export function createRoutine(profile: Profile, body: CronJobUpdate): Promise<CronJob> {
  return createCronJob(profile, body)
}

/**
 * Take a routine away, and its run history with it. The official `DELETE /api/jobs/<id>`; a host
 * that answers 404 is not a refusal, since the routine is gone either way.
 */
export function deleteRoutine(profile: Profile, jobId: string): Promise<void> {
  return deleteCronJob(profile, jobId)
}

/** The profile's jobs and their recent runs. */
export async function syncCron(profile: Profile): Promise<CronState> {
  const [jobsResult, ledgerResult] = await Promise.allSettled([
    listCronJobs(profile),
    listCronRuns(profile, HISTORY_LENGTH),
  ])
  if (jobsResult.status === "rejected") throw jobsResult.reason
  if (ledgerResult.status === "rejected") {
    const error = ledgerResult.reason
    // Hermes's 404 for an unknown route skips its CORS middleware, so the browser blocks it and
    // fetch fails without a status. /api/jobs on the same server got through, so that's the plugin.
    const missing = error instanceof HermesError && (error.status === 404 || !error.status)
    throw missing ? new PluginMissingError() : error
  }
  const jobs = jobsResult.value
  const ledger = ledgerResult.value
  const runs: Record<string, CronRun[]> = {}
  for (const job of jobs) {
    runs[job.id] = (ledger[job.id] ?? [])
      .map(toRun)
      .filter((run): run is CronRun => run !== undefined)
      .sort((a, b) => a.startedAt - b.startedAt)
  }
  return { jobs, runs }
}

/**
 * A bot's jobs alone, with no run ledger — the read the Routines row's slow pass asks (ADR 0199).
 * Whether a routine is failing is answered by the job's own fields (`isFailing`), so the ledger is a
 * second request per bot that a dot does not need. The host's refusal is thrown as it came, for the
 * caller to draw through `refusalWords`; a pass that gets no answer writes nothing rather than guess.
 */
export function syncJobs(profile: Profile): Promise<CronJob[]> {
  return listCronJobs(profile)
}
