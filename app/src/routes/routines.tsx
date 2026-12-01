import { useCallback, useEffect, useState } from "react"
import { useLiveQuery } from "dexie-react-hooks"
import { Navigate, useNavigate, useParams } from "react-router"
import {
  EllipsisIcon,
  PauseIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  RefreshCwIcon,
  RotateCwIcon,
  Trash2Icon,
} from "lucide-react"

import { botNewRoutinePath, botRoutinePath, botRoutinesPath } from "@/lib/bot-tabs"
import { LIST_MS, SAFETY_MS } from "@/lib/freshness"
import { BackButton } from "@/components/back-button"
import { ConfirmDestructive } from "@/components/confirm-destructive"
import { ChatHeader } from "@/components/chat/chat-header"
import { Chip, ChipRow } from "@/components/chip"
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
  PluginMissingError,
  controlJob,
  deleteRoutine,
  isFailing,
  isPaused,
  refusalWords,
  runRowOf,
  syncCron,
  type CronRun,
  type CronState,
} from "@/lib/cron"
import { db, conversationsOf, getActiveProfile, type Conversation, type Profile } from "@/lib/db"
import { usePluginFeatureOn } from "@/lib/features"
import { listPathOf, UNNAMED, useChatLead } from "@/lib/chat-lead"
import { useChatLayout } from "@/lib/chat-layout"
import { useChanges, useLive } from "@/lib/live"
import { useNav } from "@/lib/nav"
import { usePoll } from "@/lib/poll"
import { formatDuration, formatRelative } from "@/lib/format"
import { describeSchedule } from "@/lib/schedule"
import type { CronJob } from "@/lib/hermes"
import { HEADER_BUTTON, PAGE_BODY } from "@/lib/layout"
import { INSTALL_PLUGIN } from "@/lib/repo"
import { tell } from "@/lib/tell"
import { cn } from "@/lib/utils"

/**
 * A bot's routines: its jobs and their runs, at `/b/<bot>/routines`. The page names the screen alone:
 * a routine belongs to the bot whose list opened this one, so no face, name or count of the bot is
 * drawn — the top bar is the bot's chat list's, whose one control names only the screen it returns to,
 * and the pills over the jobs filter them by state.
 */
export function RoutinesPage() {
  const { profileId = "" } = useParams()
  // The answer names the address it ran for, so one bot's row can never pass for another's.
  const answered = useLiveQuery(async () => {
    const bot = profileId ? await db.profiles.get(profileId) : undefined
    return { profileId, bot: bot ?? null }
  }, [profileId])
  const bot = answered && answered.profileId === profileId ? answered.bot : undefined
  // A bot's screens all wear one way back — the control leading the bar, named for the list it lands on
  // — with the platform's press registered beside it (ADR 0144). The routines control stands in the
  // corner of the list its layout draws, so this page steps back onto that list: the Side Chat
  // List's, or the flat layout's bot screen. The lead withholds its own control until the device's
  // settings answer, and the new UX's list is what a device with no settings row draws, which is the
  // fallback below.
  // A page, not a chat: it keeps its way back even with the list beside it.
  const lead = useChatLead({ bot: profileId, beside: false })
  const layout = useChatLayout()
  const list = listPathOf(layout ?? "sides", profileId)
  const { up } = useNav()
  const navigate = useNavigate()
  const [tick, setTick] = useState(0)
  const [pollTick, setPollTick] = useState(0)
  // Which state the reader asked the page for. A page remembers nothing across visits: this is the
  // component's own state, not a kept setting.
  const [filter, setFilter] = useState<Filter>("all")
  const refresh = useCallback(() => setTick((n) => n + 1), [])

  usePoll(() => setPollTick((n) => n + 1), LIST_MS, [], { immediate: false, onShow: false })
  // Coming back reads everything, not just what's due.
  usePoll(refresh, false, [], { immediate: false })

  // The read lives here, above the bar and the list, because the bar's own actions will have to know
  // what it answered; the list is handed what it draws. It is held with the bot it was read for, so
  // one bot's jobs can never stand in for another's while the next read is out.
  const [read, setRead] = useState<RoutineRead>()
  const [ownTick, setOwnTick] = useState(0)
  const live = useLive(bot)
  const cronTick = useChanges("cron", bot)
  const timedTick = live ? Math.floor(pollTick / (SAFETY_MS / LIST_MS)) : pollTick

  useEffect(() => {
    const reading = bot
    if (!reading) return
    let cancelled = false
    syncCron(reading)
      .then((cron) => {
        if (cancelled) return
        setRead({
          profileId: reading.id,
          cron,
          syncedAt: Date.now(),
          error: null,
          pluginMissing: false,
        })
      })
      .catch((reason) => {
        if (cancelled) return
        // A refresh that failed leaves the jobs it last read on the page, as it always has.
        setRead((last) => ({
          profileId: reading.id,
          cron: last?.profileId === reading.id ? last.cron : undefined,
          syncedAt: last?.profileId === reading.id ? last.syncedAt : 0,
          error: refusalWords(reason, MISSING_JOBS),
          pluginMissing: reason instanceof PluginMissingError,
        }))
      })
    return () => {
      cancelled = true
    }
  }, [bot, tick, ownTick, timedTick, cronTick])

  const resync = useCallback(() => setOwnTick((n) => n + 1), [])
  const drawn = read?.profileId === bot?.id ? read : undefined

  if (bot === undefined) return null
  // A bot that is gone — deleted here or on another device — lands home rather than on a page it
  // cannot fill.
  if (!bot) return <Navigate to="/" replace />

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      {/*
        The app's bar in its pinned form (ADR 0140) — the same row, slots and frosted circles the chat
        and the bot's list draw. Its leading control is the way back at every width — a bot's list, or
        the legacy layout's chats. Its title is the screen's own, its action is Refresh, and the four
        states it filters by are pinned under the row inside the same sticky box, so a long list is
        filtered without scrolling back up to reach them.
      */}
      <ChatHeader
        pinned
        showBot={false}
        leading={lead.leading ?? <BackButton label={UNNAMED} onClick={() => up(list)} floating />}
        title="Routines"
        actions={
          <div className="flex shrink-0 items-center gap-2">
            {/* New is offered only where routines can be read: a form that could only fail to save
                is worse than no control at all. */}
            {drawn?.cron && (
              <Button
                variant="outline"
                size="icon-lg"
                className={cn(HEADER_BUTTON, "shrink-0 text-muted-foreground")}
                onClick={() => navigate(botNewRoutinePath(bot.id))}
                aria-label="New routine"
              >
                <PlusIcon />
              </Button>
            )}
            <Button
              variant="outline"
              size="icon-lg"
              className={cn(HEADER_BUTTON, "shrink-0 text-muted-foreground")}
              onClick={refresh}
              aria-label="Refresh"
            >
              <RefreshCwIcon />
            </Button>
          </div>
        }
        below={
          <ChipRow label="Routine states">
            {FILTERS.map(({ key, label }) => (
              <Chip key={key} active={filter === key} onClick={() => setFilter(key)}>
                {label}
              </Chip>
            ))}
          </ChipRow>
        }
      />

      <div
        className={cn(PAGE_BODY, "flex flex-col gap-3 pb-[max(2rem,env(safe-area-inset-bottom))]")}
      >
        <BotRoutines profile={bot} read={drawn} filter={filter} onChanged={resync} />
      </div>
    </div>
  )
}

/**
 * `/routines`, from before a bot's routines had an address under the bot: it lands on the active
 * bot's, which is somewhere sensible for an address this device kept.
 */
export function RoutinesHome() {
  const active = useLiveQuery(async () => (await getActiveProfile()) ?? null, [])
  if (active === undefined) return null
  return active ? <Navigate to={botRoutinesPath(active.id)} replace /> : <Navigate to="/" replace />
}

/**
 * What the list says when Hermes's cron routes are not on the host at all: the sentence a 404 is
 * drawn in, supplied by the caller that knows what the missing route meant.
 */
const MISSING_JOBS = "This Hermes version can't list routines yet."

/** One read of a bot's routines, held with the bot it was read for. */
interface RoutineRead {
  profileId: string
  cron?: CronState
  /** When the jobs were fetched; relative times count from it. */
  syncedAt: number
  /** The sentence a failed read is drawn in. */
  error: string | null
  /** The host has no Gots plugin at all, which is drawn as its own page rather than a refusal. */
  pluginMissing: boolean
}

/** The four states the page's pills name, and the page is filtered by. */
type Filter = "all" | "healthy" | "paused" | "failing"

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "healthy", label: "Healthy" },
  { key: "paused", label: "Paused" },
  { key: "failing", label: "Failing" },
]

/** What each pill keeps, and the one rule the pills and their empty lines both read. */
const SHOWS: Record<Filter, (job: CronJob) => boolean> = {
  all: () => true,
  healthy: (job) => job.enabled && !isFailing(job),
  paused: isPaused,
  failing: isFailing,
}

/** What a pill says when it holds nothing, in the page's own words rather than an empty box. */
const EMPTY: Record<Filter, string> = {
  all: "No routines yet.",
  healthy: "No healthy routines.",
  paused: "No paused routines.",
  failing: "No failing routines.",
}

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

function BotRoutines({
  profile,
  read,
  filter,
  onChanged,
}: {
  profile: Profile
  /** The page's read of this bot's routines, and the words its failure is drawn in. */
  read?: RoutineRead
  /** The state the page is asked for: the pills' own rule decides which jobs are drawn. */
  filter: Filter
  /** The read asked again, after a card's control wrote to the host. */
  onChanged: () => void
}) {
  // The rows this bot published for its runs: the only way a run's session is named here, since
  // Hermes's ledger keeps the execution and the session apart.
  const published = useLiveQuery(
    async () =>
      conversationsOf(profile.id)
        .filter((chat) => Boolean(chat.routine))
        .toArray(),
    [profile.id],
  )
  const jobs = read?.cron?.jobs
  const shown = jobs?.filter(SHOWS[filter])
  const navigate = useNavigate()

  return (
    <div className="flex flex-col gap-3">
      {read?.pluginMissing ? (
        <PluginMissing />
      ) : read?.error ? (
        // A host that answered with a refusal says so where its jobs would be: the page has no bot
        // header left to wear an Unreachable badge, and a bar with a Refresh is the way to ask again.
        <Card className="gap-1 rounded-3xl px-4 py-4">
          <p className="text-sm">{read.error}</p>
          <p className="text-xs text-muted-foreground">Refresh asks the bot's server again.</p>
        </Card>
      ) : !jobs ? (
        <p className="flex items-center gap-2 px-1 py-2 text-sm text-muted-foreground">
          <Spinner className="size-4" /> Loading routines…
        </p>
      ) : jobs.length === 0 ? (
        <div className="flex flex-col items-start gap-3 px-1 py-2">
          <p className="text-sm text-muted-foreground">{EMPTY.all}</p>
          <Button
            variant="outline"
            className="h-11 rounded-full"
            onClick={() => navigate(botNewRoutinePath(profile.id))}
          >
            <PlusIcon data-icon="inline-start" />
            New routine
          </Button>
        </div>
      ) : !shown?.length ? (
        <p className="px-1 py-2 text-sm text-muted-foreground">{EMPTY[filter]}</p>
      ) : (
        shown.map((job) => (
          <JobCard
            key={job.id}
            profile={profile}
            job={job}
            runs={read?.cron?.runs[job.id] ?? []}
            published={published ?? []}
            now={read?.syncedAt ?? 0}
            onChanged={onChanged}
          />
        ))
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

function formatWhen(timestamp: number) {
  return new Date(timestamp).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })
}

function JobCard({
  profile,
  job,
  runs,
  published,
  now,
  onChanged,
}: {
  profile: Profile
  job: CronJob
  /** Oldest first. */
  runs: CronRun[]
  /** This bot's routine rows, which name the sessions its runs wrote. */
  published: Conversation[]
  /** When the job was fetched; relative times count from it. */
  now: number
  onChanged: () => void
}) {
  const navigate = useNavigate()
  // A routine's screen writes through the plugin's own route, so a host whose plugin doesn't advertise
  // it offers no Edit at all rather than a control that could only fail.
  const canEdit = usePluginFeatureOn(profile, "routine_edit")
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
      onChanged()
      // A manual run starts in the background; look again once it has had a moment.
      if (action === "run") setTimeout(onChanged, 5_000)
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
              aria-label={`${STATUS_LABEL[run.status]}, ${formatWhen(run.startedAt)}`}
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
            {STATUS_LABEL[selected.status]} · {formatWhen(selected.startedAt)}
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
