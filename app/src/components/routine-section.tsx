/**
 * One bot's routines, drawn: its jobs and their runs, and the states its own read can be in — loading,
 * plugin missing, refused, empty. It takes the bot, the read held for it, the jobs the screen's pill
 * keeps and the routines rows this device holds, and draws nothing else: the page around it owns the
 * bar, the pills and the read.
 *
 * Each state is drawn where this bot's cards would be, so one bot's refusal, missing plugin or empty
 * list never stands in another section's place. A read that failed over jobs an earlier answer landed
 * keeps drawing those cards and says a quiet line above them: the refusal is not swallowed, and the
 * evidence of a job is still worth more than the words of a refresh that could not be answered.
 */
import { useEffect, useRef, useState } from "react"
import { useNavigate } from "react-router"
import {
  EllipsisIcon,
  PauseIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  RotateCwIcon,
  Trash2Icon,
} from "lucide-react"

import { botNewRoutinePath, botRoutinePath } from "@/lib/bot-tabs"
import { ConfirmDestructive } from "@/components/confirm-destructive"
import { CopyBlock } from "@/components/copy-block"
import { RoutineBadge } from "@/components/routine-badge"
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
  emptyRoutines,
  isPaused,
  refusalWords,
  runRowOf,
  type CronRun,
} from "@/lib/cron"
import type { Conversation, Profile } from "@/lib/db"
import { usePluginFeatureOn } from "@/lib/features"
import { useChanges } from "@/lib/live"
import { MISSING_JOBS, type RoutineRead } from "@/lib/routine-reads"
import { formatDuration, formatRelative } from "@/lib/format"
import { describeSchedule } from "@/lib/schedule"
import type { CronJob } from "@/lib/hermes"
import { INSTALL_PLUGIN } from "@/lib/repo"
import { tell } from "@/lib/tell"
import { cn } from "@/lib/utils"

function PluginMissing() {
  return (
    <Card className="gap-3 rounded-3xl px-4 py-4">
      <p className="text-sm">
        Routines need the Gots plugin on this Hermes server. Install it from the Hermes CLI:
      </p>
      <CopyBlock label="Copy install commands" text={INSTALL_PLUGIN} />
    </Card>
  )
}

/** A read that failed, in the host's own words, where this bot's cards would stand. */
function Refused({ words }: { words: string }) {
  return (
    <Card className="gap-1 rounded-3xl px-4 py-4">
      <p className="text-sm">{words}</p>
      {/* One bar reads every bot again, this one among them, so the words name what the reader's
          Refresh does for the section they are standing in. */}
      <p className="text-xs text-muted-foreground">Refresh reads this bot again.</p>
    </Card>
  )
}

export function RoutineSection({
  profile,
  read,
  jobs,
  published,
  onChanged,
}: {
  profile: Profile
  /** The page's read of this bot's routines, and the words its failure is drawn in. */
  read?: RoutineRead
  /** The jobs the screen's pill keeps, already narrowed to this bot. */
  jobs: readonly CronJob[]
  /** This bot's routine rows, which name the sessions its runs wrote. */
  published: readonly Conversation[]
  /** The read asked again, after a card's control wrote to the host. */
  onChanged: () => void
}) {
  const navigate = useNavigate()
  // A routine's screen writes through the plugin's own route, so a host whose plugin doesn't advertise
  // it offers no Edit at all rather than a control that could only fail. Asked once for the section,
  // where every card used to ask it for itself.
  const canEdit = usePluginFeatureOn(profile, "routine_edit")
  // A host streams a cron change when a job of its moves — a manual run starting, a run ending, a
  // job paused from another device — and this section reads its bot again on the news, so a run the
  // reader started draws its own result rather than a moment guessed at afterwards.
  const cron = useChanges("cron", profile)
  const heard = useRef(cron)
  useEffect(() => {
    if (cron === heard.current) return
    heard.current = cron
    onChanged()
  }, [cron, onChanged])

  return (
    <div className="flex flex-col gap-3">
      {jobs.length === 0 ? (
        // This bot's own answer, in place of its cards: a host with no plugin, one that refused the
        // read, and one that answered with an empty list each say their own thing here. Nothing is
        // said before an answer lands, and a bot whose pill keeps none of its jobs is not drawn at
        // all, so an empty set here is always the bot's own answer.
        read?.pluginMissing ? (
          <PluginMissing />
        ) : read?.error ? (
          <Refused words={read.error} />
        ) : read ? (
          <div className="flex flex-col items-start gap-3 px-1 py-2">
            {/* A bot with no jobs at all says what All says: no pill is what emptied it. */}
            <p className="text-sm text-muted-foreground">{emptyRoutines("all")}</p>
            <Button
              variant="outline"
              className="h-11 rounded-full"
              onClick={() => navigate(botNewRoutinePath(profile.id))}
            >
              <PlusIcon data-icon="inline-start" />
              New routine
            </Button>
          </div>
        ) : (
          <p className="flex items-center gap-2 px-1 py-2 text-sm text-muted-foreground">
            <Spinner className="size-4" /> Loading routines…
          </p>
        )
      ) : (
        <>
          {/* A ledger the host couldn't answer for: the jobs half still landed, so the cards stand
              and one quiet line says only the run history is missing. */}
          {read?.ledger === "failed" && (
            <p className="px-1 text-xs text-muted-foreground">
              Run history isn't available from this host.
            </p>
          )}
          {/* A refresh the host refused over jobs an earlier answer landed: the cards are still the
              best evidence the section has, so they stay, and one quiet line says the read failed. */}
          {read?.error && (
            <p className="px-1 text-xs text-muted-foreground">
              Couldn't read this bot just now. Showing what it last said.
            </p>
          )}
          {jobs.map((job) => (
            <JobCard
              key={job.id}
              profile={profile}
              job={job}
              runs={read?.cron?.runs[job.id] ?? []}
              published={published}
              canEdit={canEdit}
              now={read?.syncedAt ?? 0}
              onChanged={onChanged}
            />
          ))}
        </>
      )}
    </div>
  )
}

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

/** A run's moment, in the words the screen has always drawn it in. Built once for every bar. */
const WHEN = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
})

function JobCard({
  profile,
  job,
  runs,
  published,
  canEdit,
  now,
  onChanged,
}: {
  profile: Profile
  job: CronJob
  /** Oldest first. */
  runs: CronRun[]
  /** This bot's routine rows, which name the sessions its runs wrote. */
  published: readonly Conversation[]
  /** Whether this host's plugin advertises the routine edit route. */
  canEdit: boolean
  /** When the job was fetched; relative times count from it. */
  now: number
  onChanged: () => void
}) {
  const navigate = useNavigate()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [pending, setPending] = useState<"pause" | "resume" | "run" | null>(null)
  const [deleting, setDeleting] = useState(false)
  const selected = runs.find((run) => run.id === selectedId)
  const latest = runs.at(-1)
  const paused = isPaused(job)
  const nextRun = job.nextRunAt ? Date.parse(job.nextRunAt) : NaN
  const schedule = describeSchedule(job.schedule, job.nextRunAt)
  const slots: (CronRun | null)[] = [
    ...Array<null>(Math.max(0, HISTORY_LENGTH - runs.length)).fill(null),
    ...runs.slice(-HISTORY_LENGTH),
  ]

  /**
   * A bar picks its run: one whose delivery published a row opens that row — the same read-only screen
   * the bot's list opens it on — and one with no row of its own, because it was silent or its row
   * is gone from this device, says what happened here in the card under the bars.
   */
  const pick = (run: CronRun) => {
    const row = runRowOf(published, job.id, run)
    if (row) return navigate(`/c/${row}`, { state: { bot: profile.id } })
    setSelectedId(run.id === selectedId ? null : run.id)
  }

  const act = async (action: "pause" | "resume" | "run") => {
    setPending(action)
    try {
      await controlJob(profile, job.id, action)
      const done = { pause: "Paused", resume: "Resumed", run: "Started" }[action]
      tell.success(`${done} “${job.title}”`)
      // The write is the news at once; a manual run's own state, which the host streams as a cron
      // change, is what the section's subscription reads again (above).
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
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate font-medium">{job.title}</h3>
            <RoutineBadge job={job} latest={latest} />
          </div>
          {schedule && <p className="text-xs text-muted-foreground">{schedule}</p>}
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
              aria-pressed={run.id === selectedId}
              className="flex h-full min-w-0 flex-1 items-center outline-none"
            >
              <span
                className={cn(
                  "h-7 w-full rounded-full transition-[height,opacity]",
                  BAR_COLOR[run.status],
                  run.id === selectedId && "h-9 ring-2 ring-ring ring-offset-2 ring-offset-card",
                )}
              />
            </button>
          ) : (
            <span key={`empty-${index}`} className="h-7 min-w-0 flex-1 rounded-full bg-muted" />
          ),
        )}
      </div>

      <div className="flex justify-between gap-2 text-xs text-muted-foreground">
        <span>{runs[0] ? formatRelative(runs[0].startedAt, now) : "No history yet"}</span>
        <span>
          {paused
            ? "Paused"
            : Number.isNaN(nextRun)
              ? latest
                ? `Last ${formatRelative(latest.startedAt, now)}`
                : ""
              : nextRun <= now
                ? "Due now"
                : `Next ${formatRelative(nextRun, now)}`}
        </span>
      </div>

      {selected && (
        <div className="rounded-2xl bg-muted px-3 py-2 text-sm">
          <p className="font-medium">
            {STATUS_LABEL[selected.status]} · {WHEN.format(selected.startedAt)}
            {selected.finishedAt && selected.finishedAt > selected.startedAt && (
              <span className="font-normal text-muted-foreground">
                {" "}
                · took {formatDuration(selected.finishedAt - selected.startedAt)}
              </span>
            )}
          </p>
          {selected.error && (
            <p className="mt-1 text-xs break-words text-destructive">{selected.error}</p>
          )}
        </div>
      )}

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
