import { useEffect, useMemo, useRef, useState } from "react"
import { Navigate, useLocation, useNavigate, useParams } from "react-router"
import {
  CalendarClockIcon,
  CheckIcon,
  PauseIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  RefreshCwIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react"

import { BackButton } from "@/components/back-button"
import { Banner } from "@/components/banner"
import { Bot } from "@/components/bot"
import { BarMenu } from "@/components/chat/bar-menu"
import { BotChooser } from "@/components/chat/bot-picker"
import { ChatHeader } from "@/components/chat/chat-header"
import { Chip, ChipRow } from "@/components/chip"
import { ConfirmDestructive } from "@/components/confirm-destructive"
import { CopyBlock } from "@/components/copy-block"
import { HeadMark } from "@/components/head-mark"
import { ItemGroup, ItemRow } from "@/components/item-list"
import { ListFoot } from "@/components/list-foot"
import { RoutineRow } from "@/components/routine-row"
import { SearchField } from "@/components/search-field"
import { Caption, Group, ValueRow } from "@/components/settings-chrome"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { labelOf } from "@/lib/bot-name"
import { botNewRoutinePath, botRoutinePath, openedByVisit } from "@/lib/bot-tabs"
import { connectionKey } from "@/lib/connection"
import {
  HISTORY_LENGTH,
  ROUTINE_FILTERS,
  controlJob,
  deleteRoutine,
  emptyRoutines,
  filterRoutineJobs,
  refusalWords,
  type CronRun,
  type RoutineFilter,
} from "@/lib/cron"
import type { Profile } from "@/lib/db"
import { usePluginFeatureOn } from "@/lib/features"
import { filterByFuzzy } from "@/lib/fuzzy"
import type { CronJob } from "@/lib/hermes"
import type { ListGroup } from "@/lib/item-groups"
import { PAGE, PAGE_BODY } from "@/lib/layout"
import { useChanges } from "@/lib/live"
import { useXLarge } from "@/lib/media"
import { useNav } from "@/lib/nav"
import { itemToOpen, useRememberOpened, useRoutinesPane, type FeaturePane } from "@/lib/pane"
import { usePoll } from "@/lib/poll"
import { INSTALL_PLUGIN } from "@/lib/repo"
import {
  MISSING_JOBS,
  askAll,
  askRoutine,
  useRoutineReads,
  type RoutineRead,
} from "@/lib/routine-reads"
import { ROUTINES_PATH, routinePath, routineRunPath } from "@/lib/routine-run"
import { STANDING_GROUPS, byStanding, standingOf, type Standing } from "@/lib/routine-standing"
import { agoWords, clockWords, dayWords, durationWords, untilWords } from "@/lib/routine-words"
import { describeSchedule } from "@/lib/schedule"
import { tell } from "@/lib/tell"
import { useNow } from "@/lib/threads"
import { useBotLabels } from "@/lib/use-bot-labels"
import { useBotOptions } from "@/lib/use-bot-options"
import { cn } from "@/lib/utils"

/**
 * Routines (ADR 0242): every enabled bot's routines in the app's list-and-detail layout — one pane on
 * a phone, and with room (`useRoutinesPane`) the list in its lane beside the routine it opened. The
 * list groups routines by what they need — Needs attention, Up next, Paused — rather than by bot; a
 * bot is a pill and a picture on the row's disc. A routine's page says where it stands under its bar
 * — a failure as the page's one error banner, the next run as a day and a clock over how far off it
 * is, its last runs as a strip — over two tabs: its runs, each opening the run's own screen, and its
 * settings, each opening the routine's form.
 */

/** One routine as the list draws it: whose it is, the job, its runs and where it stands. */
interface Item {
  key: string
  bot: Profile
  label: string
  job: CronJob
  title: string
  runs: CronRun[]
  standing: Standing
}

/** Each bot's read and the routines it answered with, in the order the bots are listed. */
function itemsOf(
  bots: readonly Profile[],
  of: (profileId: string, connection: string) => RoutineRead | undefined,
  labels: Map<string, string> | undefined,
) {
  const reads = bots.map((bot) => ({
    bot,
    label: labelOf(labels, bot),
    read: of(bot.id, connectionKey(bot)),
  }))
  const items: Item[] = reads.flatMap(({ bot, label, read }) =>
    (read?.cron?.jobs ?? []).map((job) => {
      const runs = read?.cron?.runs[job.id] ?? []
      return {
        key: `${bot.id}/${job.id}`,
        bot,
        label,
        job,
        title: job.title,
        runs,
        standing: standingOf(job, runs),
      }
    }),
  )
  return { reads, items }
}

/**
 * Every enabled bot read once as the list opens, again when the set of bots changes, and again when
 * the app comes back — the reads door holds one answer per bot and connection, each landing on its
 * own, so a slow or refused host never holds another bot's routines.
 */
function useReadEveryBot(bots: Profile[] | undefined) {
  const ids = bots?.map((bot) => `${bot.id}\n${connectionKey(bot)}`).join("|")
  const readFor = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (!bots || ids === readFor.current) return
    readFor.current = ids
    void askAll(bots)
  }, [bots, ids])
  usePoll(
    () => {
      if (bots) void askAll(bots)
    },
    false,
    [],
    { immediate: false, onShow: true, active: bots !== undefined },
  )
}

/** A bot's host streaming a cron change — a manual run finished, a routine edited — reads it again. */
function CronHeard({ profile }: { profile: Profile }) {
  const change = useChanges("cron", profile)
  const heard = useRef(change)
  useEffect(() => {
    if (change === heard.current) return
    heard.current = change
    void askRoutine(profile)
  }, [change, profile])
  return null
}

/** `/routines`: the list, or beside it the routine opened last, else the first, else a way to make one. */
export function RoutinesScreen() {
  const pane = useRoutinesPane()
  if (!pane) return <RoutinesList />
  return <OpenLastRoutine />
}

/** The list kept on screen beside the open routine (see `useRoutinesPane`). */
export function RoutinesPane({ pane }: { pane: FeaturePane }) {
  return <RoutinesList pane={pane} />
}

function OpenLastRoutine() {
  const bots = useBotOptions()
  const labels = useBotLabels()
  const { of } = useRoutineReads()
  const [asking, setAsking] = useState(false)
  const navigate = useNavigate()
  if (!bots) return null
  const { reads, items } = itemsOf(bots, of, labels)
  const settled = reads.every(({ read }) => read !== undefined)
  const ordered = STANDING_GROUPS.flatMap((group) =>
    items.filter((item) => group.holds.includes(item.standing.state)).sort(byStanding),
  )
  const open = itemToOpen(
    "routines",
    ordered.map((item) => item.key),
  )
  const item = ordered.find((one) => one.key === open)
  if (item) return <Navigate to={routinePath(item.bot.id, item.job.id)} replace />
  if (!settled) return null
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <span className="flex size-16 items-center justify-center rounded-full bg-primary/10 text-primary">
        <CalendarClockIcon className="size-8" aria-hidden />
      </span>
      <h2 className="text-lg font-semibold tracking-tight">No routines yet</h2>
      {bots.length > 0 && (
        <Button size="lg" className="h-12 rounded-full px-5" onClick={() => setAsking(true)}>
          <PlusIcon /> New routine
        </Button>
      )}
      <BotChooser
        open={asking}
        onOpenChange={(next) => !next && setAsking(false)}
        title="New routine"
        onPick={(bot) => {
          setAsking(false)
          navigate(botNewRoutinePath(bot.id))
        }}
      />
    </div>
  )
}

/** What a host without the Gots plugin needs, said once per bot where its routines would stand. */
function PluginMissing({ label }: { label: string }) {
  return (
    <div className="flex flex-col gap-3 rounded-3xl bg-muted/60 p-4" data-slot="routines-plugin">
      <p className="text-sm">
        {label}&rsquo;s routines need the Gots plugin on its Hermes server. Install it from the
        Hermes CLI:
      </p>
      <CopyBlock label="Copy install commands" text={INSTALL_PLUGIN} />
    </div>
  )
}

function RoutinesList({ pane }: { pane?: FeaturePane }) {
  const navigate = useNavigate()
  const location = useLocation()
  const wide = useXLarge()
  const now = useNow()
  const bots = useBotOptions()
  const labels = useBotLabels()
  const { of } = useRoutineReads()
  useReadEveryBot(bots)
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState<RoutineFilter>("all")
  // A bot's own routines address lands here with that bot's pill on, for the visit alone: the entry's
  // state is spent as the screen draws, so Back or a reload comes back to every bot.
  const [botPill, setBotPill] = useState<string | undefined>(() => openedByVisit(location.state))
  useEffect(() => {
    if (!openedByVisit(location.state)) return
    navigate(location.pathname, { replace: true, state: null })
  }, [location.state, location.pathname, navigate])
  const [asking, setAsking] = useState(false)

  const { reads, items } = useMemo(
    () => (bots ? itemsOf(bots, of, labels) : { reads: [], items: [] }),
    [bots, of, labels],
  )
  const shown = useMemo(() => {
    const kept = new Set(
      filterRoutineJobs(
        items.map((item) => item.job),
        filter,
      ),
    )
    return filterByFuzzy(
      items.filter((item) => kept.has(item.job) && (!botPill || item.bot.id === botPill)),
      query,
      (item) => [item.title, item.label, describeSchedule(item.job.schedule)],
    )
  }, [items, filter, botPill, query])
  const groups = STANDING_GROUPS.map((group) => ({
    label: group.label,
    key: group.label === "Needs attention" ? ("waiting" as const) : undefined,
    items: shown.filter((item) => group.holds.includes(item.standing.state)).sort(byStanding),
  })).filter((group) => group.items.length > 0) satisfies ListGroup<Item>[]

  if (!bots) return null
  const settled = reads.every(({ read }) => read !== undefined)
  const botsWithRoutines = reads.filter(({ read }) => read?.cron?.jobs.length)

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      {bots.map((bot) => (
        <CronHeard key={bot.id} profile={bot} />
      ))}
      <ChatHeader
        pinned
        heading
        title="Routines"
        actions={
          <BarMenu
            label="Routine actions"
            variant="ghost"
            above={[
              {
                id: "refresh",
                label: "Refresh",
                icon: RefreshCwIcon,
                onSelect: () => void askAll(bots),
              },
            ]}
          />
        }
        below={
          items.length > 0 || wide ? (
            <div className="flex flex-col gap-2">
              {wide && (
                <SearchField
                  id="routines-search"
                  value={query}
                  onChange={setQuery}
                  label="Search routines"
                />
              )}
              {items.length > 0 && (
                <ChipRow label="Filter routines">
                  {ROUTINE_FILTERS.map(({ key, label }) => (
                    <Chip
                      key={key}
                      active={filter === key && !botPill}
                      onClick={() => {
                        setBotPill(undefined)
                        setFilter(key)
                      }}
                    >
                      {label}
                    </Chip>
                  ))}
                  {botsWithRoutines.length > 1 &&
                    botsWithRoutines.map(({ bot, label }) => (
                      <Chip
                        key={bot.id}
                        active={botPill === bot.id}
                        onClick={() => {
                          setFilter("all")
                          setBotPill(botPill === bot.id ? undefined : bot.id)
                        }}
                      >
                        {label}
                      </Chip>
                    ))}
                </ChipRow>
              )}
            </div>
          ) : undefined
        }
      />

      <div
        className={cn(
          PAGE_BODY,
          "flex flex-col gap-4 pt-2 pb-[max(6rem,env(safe-area-inset-bottom))]",
        )}
      >
        {/* Each bot's own trouble, where its routines would stand: a host without the plugin, a
            refusal, a run history it couldn't answer, or a refresh that failed over what it said. */}
        {reads.map(({ bot, label, read }) =>
          read?.pluginMissing ? (
            <PluginMissing key={bot.id} label={label} />
          ) : read?.error ? (
            <Banner key={bot.id} tone="warning">
              {read.cron
                ? `Couldn't read ${label} just now. Showing what it last said.`
                : `${label}: ${read.error}`}
            </Banner>
          ) : read?.ledger === "failed" ? (
            <p key={bot.id} className="px-1 text-xs text-muted-foreground">
              {label}&rsquo;s run history isn&rsquo;t available from its host.
            </p>
          ) : null,
        )}

        {items.length === 0 &&
          (settled ? (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <p className="text-sm text-muted-foreground">{emptyRoutines("all")}</p>
              {bots.length > 0 && (
                <Button
                  variant="outline"
                  className="h-11 rounded-full"
                  onClick={() => setAsking(true)}
                >
                  <PlusIcon data-icon="inline-start" />
                  New routine
                </Button>
              )}
            </div>
          ) : (
            <p className="flex items-center gap-2 px-1 py-2 text-sm text-muted-foreground">
              <Spinner className="size-4" /> Loading routines…
            </p>
          ))}

        {items.length > 0 && shown.length === 0 && (
          <p role="status" className="py-8 text-center text-sm text-muted-foreground">
            {query.trim() ? "No routines match." : emptyRoutines(filter)}
          </p>
        )}

        {groups.map((group) => (
          <ItemGroup key={group.label} group={group} sticky listSlot="routine-rows">
            {group.items.map((item) => (
              <li key={item.key}>
                <RoutineRow
                  profileId={item.bot.id}
                  botId={item.bot.botId}
                  botName={item.label}
                  job={item.job}
                  standing={item.standing}
                  now={now}
                  selected={pane?.selected === item.key}
                  replace={Boolean(pane?.open)}
                />
              </li>
            ))}
          </ItemGroup>
        ))}
      </div>

      <ListFoot
        searchable={!wide}
        query={query}
        onQueryChange={setQuery}
        onNew={() => setAsking(true)}
        newLabel="New routine"
        searchLabel="Search routines"
      />
      <BotChooser
        open={asking}
        onOpenChange={(next) => !next && setAsking(false)}
        title="New routine"
        onPick={(bot) => {
          setAsking(false)
          navigate(botNewRoutinePath(bot.id))
        }}
      />
    </div>
  )
}

/** The words a run's ending is said in, and its disc. */
const RUN_STATUS: Record<
  CronRun["status"],
  { words: string; tone: "success" | "destructive" | "warning" | "muted" }
> = {
  ok: { words: "Succeeded", tone: "success" },
  failed: { words: "Failed", tone: "destructive" },
  running: { words: "Running", tone: "warning" },
  unknown: { words: "Not recorded", tone: "muted" },
}

const RUN_INK: Record<CronRun["status"], string> = {
  ok: "bg-success",
  failed: "bg-destructive",
  running: "bg-warning",
  unknown: "bg-muted-foreground/40",
}

/** `/routines/<bot>/<job>`: one routine — where it stands, its runs and its settings. */
export function RoutineScreen() {
  const { profileId = "", jobId = "" } = useParams()
  const bots = useBotOptions()
  const labels = useBotLabels()
  const { of } = useRoutineReads()
  const bot = bots?.find((one) => one.id === profileId)
  const read = bot ? of(bot.id, connectionKey(bot)) : undefined
  useRememberOpened("routines", `${profileId}/${jobId}`)
  // A page opened cold — a link, a reload, a phone with no list behind it — reads its own bot once;
  // the list beside it reads every bot already.
  const asked = useRef(false)
  useEffect(() => {
    if (!bot || read || asked.current) return
    asked.current = true
    void askRoutine(bot)
  }, [bot, read])

  if (!bots) return null
  if (!bot) return <Navigate to={ROUTINES_PATH} replace />
  const job = read?.cron?.jobs.find((one) => one.id === jobId)
  if (!job) {
    if (read && (read.cron || read.error)) return <Navigate to={ROUTINES_PATH} replace />
    return (
      <p className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground">
        <Spinner className="size-4" /> Loading routine…
      </p>
    )
  }
  return (
    <RoutineView
      key={`${profileId}/${jobId}`}
      bot={bot}
      label={labelOf(labels, bot)}
      job={job}
      runs={read?.cron?.runs[job.id] ?? []}
    />
  )
}

const DONE_WORDS = { pause: "Paused", resume: "Resumed", run: "Started" } as const

function RoutineView({
  bot,
  label,
  job,
  runs,
}: {
  bot: Profile
  label: string
  job: CronJob
  runs: CronRun[]
}) {
  const navigate = useNavigate()
  const { up } = useNav()
  const beside = Boolean(useRoutinesPane()?.open)
  const now = useNow()
  const canEdit = usePluginFeatureOn(bot, "routine_edit")
  const standing = standingOf(job, runs)
  const [tab, setTab] = useState("runs")
  const [pending, setPending] = useState<"pause" | "resume" | "run" | null>(null)
  const [deleting, setDeleting] = useState(false)
  const schedule = describeSchedule(job.schedule, job.nextRunAt)
  const edit = canEdit ? () => navigate(botRoutinePath(bot.id, job.id)) : undefined

  const act = async (action: keyof typeof DONE_WORDS) => {
    setPending(action)
    try {
      await controlJob(bot, job.id, action)
      tell.success(`${DONE_WORDS[action]} “${job.title}”`)
      void askRoutine(bot)
    } catch (error) {
      tell.error(refusalWords(error, MISSING_JOBS))
    } finally {
      setPending(null)
    }
  }
  const paused = standing.state === "paused"

  return (
    <div className={cn(PAGE, "flex min-h-0 flex-1 flex-col overflow-y-auto")}>
      <ChatHeader
        className="relative pb-2"
        title={job.title}
        line={{ words: [label, schedule].filter(Boolean).join(" · ") }}
        head={
          beside ? undefined : (
            <HeadMark name="routine">
              <Bot id={bot.botId} label={label} className="size-full" />
            </HeadMark>
          )
        }
        leading={
          beside ? null : <BackButton label="Back to Routines" onClick={() => up(ROUTINES_PATH)} />
        }
        actions={
          <BarMenu
            label="Routine options"
            above={[
              ...(edit ? [{ id: "edit", label: "Edit", icon: PencilIcon, onSelect: edit }] : []),
              { id: "run", label: "Run now", icon: PlayIcon, onSelect: () => void act("run") },
            ]}
            marks={[
              paused
                ? {
                    id: "resume",
                    label: "Resume",
                    icon: PlayIcon,
                    onSelect: () => void act("resume"),
                  }
                : {
                    id: "pause",
                    label: "Pause",
                    icon: PauseIcon,
                    onSelect: () => void act("pause"),
                  },
            ]}
            danger={[
              {
                id: "delete",
                label: "Delete",
                icon: Trash2Icon,
                onSelect: () => setDeleting(true),
              },
            ]}
          />
        }
      />

      <div className="flex flex-col gap-6 px-4 pt-2 pb-[max(2rem,env(safe-area-inset-bottom))]">
        {standing.state === "failing" && (
          <Banner tone="error">
            <span className="font-medium">
              {standing.deliveryFailed
                ? "The last delivery failed."
                : standing.streak > 1
                  ? `Failed ${standing.streak} times in a row.`
                  : "The last run failed."}
            </span>
            {standing.error && <> {standing.error}</>}
          </Banner>
        )}

        <section
          data-slot="routine-status"
          aria-label="Status"
          className="flex flex-col gap-4 px-1"
        >
          <div className="flex items-center gap-4">
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="text-xl font-semibold tracking-tight sm:text-2xl">
                {paused
                  ? "Paused"
                  : standing.state === "running"
                    ? "Running now"
                    : standing.nextAt
                      ? `${dayWords(standing.nextAt, now)} at ${clockWords(standing.nextAt)}`
                      : "Not scheduled"}
              </span>
              <span className="text-sm text-muted-foreground">
                {paused || standing.state === "running" || !standing.nextAt
                  ? standing.lastAt
                    ? `Last ran ${agoWords(standing.lastAt, now)}`
                    : "No runs yet"
                  : untilWords(standing.nextAt, now)}
              </span>
            </div>
            <Button
              variant={paused ? "default" : "outline"}
              className="h-11 shrink-0 rounded-full px-4"
              disabled={pending !== null || standing.state === "running"}
              onClick={() => void act(paused ? "resume" : "run")}
            >
              {pending === "run" || pending === "resume" ? <Spinner /> : <PlayIcon />}
              {paused ? "Resume" : "Run now"}
            </Button>
          </div>
          <RunHistory runs={runs} />
        </section>

        <Tabs value={tab} onValueChange={(next) => setTab(String(next))}>
          <TabsList>
            <TabsTrigger value="runs">Runs</TabsTrigger>
            <TabsTrigger value="details">Details</TabsTrigger>
          </TabsList>
          <TabsContent value="runs" className="pt-4">
            <RunList runs={runs} now={now} onOpen={(run) => navigate(routineRunPath(run.id))} />
          </TabsContent>
          <TabsContent value="details" className="flex flex-col gap-6 pt-6">
            <Details job={job} label={label} standing={standing} now={now} onEdit={edit} />
          </TabsContent>
        </Tabs>
      </div>

      <ConfirmDestructive
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete “${job.title}”?`}
        description="Its run history goes with it."
        confirmLabel="Delete"
        onConfirm={async () => {
          await deleteRoutine(bot, job.id)
          tell.success(`Deleted “${job.title}”`)
          await askRoutine(bot)
          up(ROUTINES_PATH)
        }}
      />
    </div>
  )
}

/** The last runs as a strip, oldest left, over how many succeeded and how long one takes. */
function RunHistory({ runs }: { runs: CronRun[] }) {
  const recent = runs.slice(-HISTORY_LENGTH)
  if (!recent.length) return null
  const ok = recent.filter((run) => run.status === "ok").length
  const timed = recent.filter((run) => run.finishedAt)
  const average = timed.length
    ? timed.reduce((sum, run) => sum + (run.finishedAt! - run.startedAt), 0) / timed.length
    : undefined
  return (
    <div className="flex flex-col gap-2" data-slot="routine-history">
      <span aria-hidden className="flex h-8 gap-[3px]">
        {Array.from({ length: HISTORY_LENGTH - recent.length }, (_, index) => (
          <span key={`empty-${index}`} className="flex-1 rounded-full bg-muted" />
        ))}
        {recent.map((run) => (
          <span key={run.id} className={cn("flex-1 rounded-full", RUN_INK[run.status])} />
        ))}
      </span>
      <p className="flex justify-between text-xs text-muted-foreground tabular-nums">
        <span>
          {ok} of {recent.length} succeeded
        </span>
        {average !== undefined && <span>~{durationWords(average)}</span>}
      </p>
    </div>
  )
}

/** The runs, newest first, under a heading per day. A press opens the run's own screen. */
function RunList({
  runs,
  now,
  onOpen,
}: {
  runs: CronRun[]
  now: number
  onOpen: (run: CronRun) => void
}) {
  if (!runs.length) return <p className="px-1 text-sm text-muted-foreground">No runs yet.</p>
  const days: ListGroup<CronRun>[] = []
  for (const run of [...runs].reverse()) {
    const label = dayWords(run.startedAt, now)
    const group = days.at(-1)
    if (group?.label === label) group.items.push(run)
    else days.push({ label, items: [run] })
  }
  return (
    <div className="flex flex-col gap-4" data-slot="routine-runs">
      {days.map((day) => (
        <ItemGroup key={day.label} group={day}>
          {day.items.map((run) => {
            const status = RUN_STATUS[run.status]
            return (
              <li key={run.id}>
                <ItemRow
                  icon={
                    run.status === "ok" ? (
                      <CheckIcon />
                    ) : run.status === "failed" ? (
                      <XIcon />
                    ) : run.status === "running" ? (
                      <Spinner />
                    ) : (
                      <CalendarClockIcon />
                    )
                  }
                  tone={status.tone}
                  title={`${clockWords(run.startedAt)} · ${status.words}`}
                  line={run.error ? <span className="truncate">{run.error}</span> : undefined}
                  warn={run.status === "failed"}
                  when={run.finishedAt ? durationWords(run.finishedAt - run.startedAt) : undefined}
                  onOpen={() => onOpen(run)}
                />
              </li>
            )
          })}
        </ItemGroup>
      ))}
    </div>
  )
}

/** The routine's settings as the app's value rows: a title over what it holds, each opening the form. */
function Details({
  job,
  label,
  standing,
  now,
  onEdit,
}: {
  job: CronJob
  label: string
  standing: Standing
  now: number
  onEdit?: () => void
}) {
  return (
    <>
      <div className="flex flex-col gap-2">
        <Caption>Prompt</Caption>
        <button
          type="button"
          disabled={!onEdit}
          onClick={onEdit}
          className="rounded-3xl bg-card p-5 text-left text-[15px] leading-relaxed whitespace-pre-wrap ring-1 ring-foreground/10 transition-colors enabled:hover:bg-muted"
        >
          {job.prompt || <span className="text-muted-foreground">No prompt</span>}
        </button>
      </div>
      <div className="flex flex-col gap-2">
        <Caption>When</Caption>
        <Group>
          <ValueRow
            title="Schedule"
            value={describeSchedule(job.schedule, job.nextRunAt)}
            onClick={onEdit}
          />
          <ValueRow
            title="Next run"
            value={
              standing.nextAt
                ? `${dayWords(standing.nextAt, now)} at ${clockWords(standing.nextAt)}`
                : null
            }
          />
        </Group>
      </div>
      <div className="flex flex-col gap-2">
        <Caption>How</Caption>
        <Group>
          <ValueRow title="Bot" value={label} />
          <ValueRow title="Delivers to" value={job.deliver || null} onClick={onEdit} />
          <ValueRow title="Skills" value={job.skills.join(", ") || null} onClick={onEdit} />
        </Group>
      </div>
    </>
  )
}
