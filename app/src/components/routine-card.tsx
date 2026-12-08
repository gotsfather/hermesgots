/**
 * One routine, drawn as a card: its name, the schedule it keeps, one bar per run it has left (oldest
 * on the left), and the menu of what may be done to it — Edit where the host can write one, Run now,
 * Pause or Resume, and Delete behind the app's own confirmation. A press on a bar opens that run's
 * summary inside the card rather than the run itself.
 *
 * The card names no state of its own: whether a routine is healthy or failing is what its bars say.
 * Two states it speaks anyway, in the footer — a paused routine, where a routine that runs names its
 * next run, and a failure with no bars to show it, where the last run's time would stand, since a
 * routine whose run history could not be read must not read as a healthy one.
 *
 * Two screens draw this card and no third: the Routines screen, one per job under its bot's heading,
 * and a bot's profile, one per routine the bot will run. Both hand it the read its bars are drawn
 * from, so neither words a routine's state its own way.
 */
import { useEffect, useRef, useState } from "react"
import { useNavigate } from "react-router"
import {
  EllipsisIcon,
  ExternalLinkIcon,
  PauseIcon,
  PencilIcon,
  PlayIcon,
  RotateCwIcon,
  Trash2Icon,
} from "lucide-react"

import { botRoutinePath } from "@/lib/bot-tabs"
import { ConfirmDestructive } from "@/components/confirm-destructive"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Spinner } from "@/components/ui/spinner"
import {
  HISTORY_LENGTH,
  controlJob,
  deleteRoutine,
  isFailing,
  isPaused,
  refusalWords,
  routineState,
  type CronRun,
} from "@/lib/cron"
import type { Profile } from "@/lib/db"
import { formatRelative } from "@/lib/format"
import { describeSchedule } from "@/lib/schedule"
import type { CronJob } from "@/lib/hermes"
import { routineRunPath } from "@/lib/routine-run"
import { MISSING_JOBS } from "@/lib/routine-reads"
import { tell } from "@/lib/tell"
import { cn } from "@/lib/utils"

const STATUS_LABEL: Record<CronRun["status"], string> = {
  ok: "Succeeded",
  failed: "Failed",
  running: "Running",
  unknown: "Unknown outcome",
}

const BAR_COLOR: Record<CronRun["status"], string> = {
  ok: "bg-success",
  failed: "bg-destructive",
  running: "bg-warning",
  unknown: "bg-muted-foreground/40",
}

/** The ink a run's state is said in inside the summary panel: the bar's colour, in words. */
const TONE_TEXT: Record<CronRun["status"], string> = {
  ok: "text-success",
  failed: "text-destructive-ink",
  running: "text-warning-ink",
  unknown: "text-muted-foreground",
}

/**
 * How long a run took, in the few words a summary line has room for. A run with no end is only still
 * running when it says it is: the ledger leaves `finished_at` off a failed or unknown run too, and a
 * failure that reads "Still running" is a lie about the one thing a summary is for.
 */
function took(run: CronRun): string {
  if (run.finishedAt === undefined)
    return run.status === "running" ? "Still running" : "No duration recorded"
  const seconds = Math.max(0, Math.round((run.finishedAt - run.startedAt) / 1000))
  return `Took ${seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`}`
}

/** A run's moment, in the words the screen has always drawn it in. Built once for every bar. */
const WHEN = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
})

export function RoutineCard({
  profile,
  job,
  runs,
  canEdit,
  now,
  onChanged,
}: {
  profile: Profile
  job: CronJob
  /** Oldest first. */
  runs: CronRun[]
  /** Whether this host's plugin advertises the routine edit route. */
  canEdit: boolean
  /** When the job was fetched; relative times count from it. */
  now: number
  onChanged: () => void
}) {
  const navigate = useNavigate()
  const [pending, setPending] = useState<"pause" | "resume" | "run" | null>(null)
  const [deleting, setDeleting] = useState(false)
  // The run whose summary this card holds open, by its id, and nothing while the card holds none.
  // It is this card's own state: reading one run says nothing about the next.
  const [picked, setPicked] = useState<string | null>(null)
  const latest = runs.at(-1)
  const paused = isPaused(job)
  const state = routineState(job, latest)
  const nextRun = job.nextRunAt ? Date.parse(job.nextRunAt) : NaN
  const schedule = describeSchedule(job.schedule, job.nextRunAt)
  const slots: (CronRun | null)[] = [
    ...Array<null>(Math.max(0, HISTORY_LENGTH - runs.length)).fill(null),
    ...runs.slice(-HISTORY_LENGTH),
  ]

  /**
   * A bar is its run, and pressing it opens that run's summary inside this card — its state, when it
   * ran, how long it took and any error the host kept — rather than the run's screen. The transcript
   * is one press further, on the panel's own icon, so a reader who only wants to know how a routine
   * has been doing never leaves the list. A second press on the same bar puts the summary away.
   */
  const pick = (run: CronRun) => setPicked((held) => (held === run.id ? null : run.id))
  const held = picked ? runs.find((run) => run.id === picked) : undefined
  // The panel takes the focus it was opened with. It stands after up to 24 bars, so a keyboard reader
  // who opened it would tab through the rest of the history to reach its one control; focused, what
  // opened is announced, and its icon is the next stop.
  const summary = useRef<HTMLDivElement>(null)
  const shownRun = held?.id
  useEffect(() => {
    if (shownRun) summary.current?.focus()
  }, [shownRun])

  const act = async (action: "pause" | "resume" | "run") => {
    setPending(action)
    try {
      await controlJob(profile, job.id, action)
      const done = { pause: "Paused", resume: "Resumed", run: "Started" }[action]
      tell.success(`${done} “${job.title}”`)
      // The write is the news at once; a manual run's own state, which the host streams as a cron
      // change, is what the section's subscription reads again (below).
      onChanged()
    } catch (error) {
      tell.error(refusalWords(error, MISSING_JOBS))
    } finally {
      setPending(null)
    }
  }

  return (
    <Card className="gap-2 rounded-3xl px-4 py-3" aria-label={job.title}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-medium">{job.title}</h3>
          {schedule && <p className="truncate text-xs text-muted-foreground">{schedule}</p>}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-lg"
                className="-mt-1.5 -mr-2 size-11 shrink-0 rounded-full"
                aria-label={`${job.title} options`}
                disabled={pending !== null}
              />
            }
          >
            {pending !== null ? <Spinner className="size-4" /> : <EllipsisIcon />}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-40">
            {canEdit && (
              <DropdownMenuItem onClick={() => navigate(botRoutinePath(profile.id, job.id))}>
                <PencilIcon />
                Edit
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => act("run")}>
              <RotateCwIcon />
              Run now
            </DropdownMenuItem>
            {paused ? (
              <DropdownMenuItem onClick={() => act("resume")}>
                <PlayIcon />
                Resume
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onClick={() => act("pause")}>
                <PauseIcon />
                Pause
              </DropdownMenuItem>
            )}
            {/* The one destructive item, apart from the switches above it and behind the app's own
                confirmation — which is also where a refusal is read, since a dialog is what the
                reader is looking at. */}
            <DropdownMenuItem variant="destructive" onClick={() => setDeleting(true)}>
              <Trash2Icon />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="flex h-11 items-center gap-[3px]">
        {slots.map((run, index) =>
          run ? (
            <button
              key={run.id}
              type="button"
              onClick={() => pick(run)}
              aria-label={`${STATUS_LABEL[run.status]}, ${WHEN.format(run.startedAt)}`}
              aria-expanded={run.id === picked}
              aria-controls={`run-summary-${job.id}`}
              className="flex h-full min-w-0 flex-1 items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                className={cn(
                  "h-7 w-full rounded-full transition-[height,opacity]",
                  BAR_COLOR[run.status],
                  // The bar the card holds open says so on its own surface: a colour change alone is
                  // no state a reader who cannot tell the greens apart can read.
                  run.id === picked && "ring-2 ring-foreground/40 ring-offset-1 ring-offset-card",
                )}
              />
            </button>
          ) : (
            <span key={`empty-${index}`} className="h-7 min-w-0 flex-1 rounded-full bg-muted" />
          ),
        )}
      </div>

      {/* The run a bar opened, summarised where the bars are: how it ended, when it ran, how long it
          took and the host's own error. The icon in the panel's corner is the one way to the run's
          transcript, so a press on a bar never leaves the list by itself. */}
      {held && (
        <div
          ref={summary}
          id={`run-summary-${job.id}`}
          data-slot="run-summary"
          role="region"
          aria-label={`${job.title} run summary`}
          tabIndex={-1}
          className="flex items-start gap-2 rounded-2xl bg-muted/60 p-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">
              <span className={TONE_TEXT[held.status]}>{STATUS_LABEL[held.status]}</span>
              <span className="font-normal text-muted-foreground">
                {` · ${WHEN.format(held.startedAt)}`}
              </span>
            </p>
            <p className="text-xs text-muted-foreground">{took(held)}</p>
            {held.error && (
              <p className="mt-1 text-xs wrap-anywhere text-destructive-ink">{held.error}</p>
            )}
          </div>
          {/* The one way out of the card: a link, at its trailing edge, on the summary's centre
              line — where a reader looks for the thing a summary opens. */}
          <Button
            variant="ghost"
            size="icon-sm"
            className="-mr-1 shrink-0 self-center rounded-full"
            aria-label="Open the run"
            onClick={() => navigate(routineRunPath(held.id))}
          >
            <ExternalLinkIcon />
          </Button>
        </div>
      )}

      <div className="flex justify-between gap-2 text-xs text-muted-foreground">
        {/* The left slot is the last run's: its clock, or — where no bar could be drawn — the one
            fact a reader would otherwise lose with the bars, that the run it holds failed. */}
        <span>
          {runs[0]
            ? formatRelative(runs[0].startedAt, now)
            : isFailing(job)
              ? "Last run failed"
              : "No history yet"}
        </span>
        {/* A paused routine names its state in this slot, where a routine that runs names its next
            run: it has no next run to name, and "Paused" twice in one card is noise. */}
        <span>
          {paused
            ? state.word
            : Number.isNaN(nextRun)
              ? latest
                ? `Last ${formatRelative(latest.startedAt, now)}`
                : ""
              : nextRun <= now
                ? "Due now"
                : `Next ${formatRelative(nextRun, now)}`}
        </span>
      </div>

      {/* The dialog owns the write, so a host that refuses keeps the reader's words where the reader
          is looking, and cancelling writes nothing at all. */}
      <ConfirmDestructive
        open={deleting}
        title="Delete this routine?"
        description={
          <>
            “{job.title}” and its run history are removed from the bot's server. This can't be
            undone.
          </>
        }
        confirmLabel="Delete routine"
        onOpenChange={setDeleting}
        onConfirm={async () => {
          await deleteRoutine(profile, job.id)
          tell.success(`Deleted “${job.title}”`)
          onChanged()
        }}
      />
    </Card>
  )
}
