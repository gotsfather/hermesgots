import { useMemo, useState } from "react"
import { Navigate, useParams } from "react-router"
import {
  AlertTriangleIcon,
  CalendarClockIcon,
  CheckIcon,
  PauseIcon,
  PencilIcon,
  PlayIcon,
  RotateCwIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react"

import { BackButton } from "@/components/back-button"
import { Bot } from "@/components/bot"
import { BarMenu } from "@/components/chat/bar-menu"
import { ChatHeader } from "@/components/chat/chat-header"
import { Chip, ChipRow } from "@/components/chip"
import { HeadMark } from "@/components/head-mark"
import { ItemGroup, ItemRow } from "@/components/item-list"
import { ListFoot } from "@/components/list-foot"
import { Popup, PopupContent, PopupHeader, PopupTitle } from "@/components/popup"
import { SearchField } from "@/components/search-field"
import { Caption, Group, ValueRow } from "@/components/settings-chrome"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { filterByFuzzy } from "@/lib/fuzzy"
import type { ListGroup } from "@/lib/item-groups"
import { PAGE, PAGE_BODY } from "@/lib/layout"
import { useXLarge } from "@/lib/media"
import { useNav } from "@/lib/nav"
import { itemToOpen, useRememberOpened, useRoutinesV2Pane, type FeaturePane } from "@/lib/pane"
import {
  agoWords,
  clock,
  dayWords,
  durationWords,
  failStreak,
  mockRoutines,
  mockState,
  todayMarks,
  untilWords,
  type MockRoutine,
  type MockRun,
  type MockState,
} from "@/lib/routines-v2-mock"
import { tell } from "@/lib/tell"
import { cn } from "@/lib/utils"

/**
 * Routines v2, the design mock (Developer > Routines v2). A list of every bot's routines in the
 * app's list-and-detail layout — one pane on a phone, the list beside the routine it opened where
 * `useSplit` says there is room — drawn from `routines-v2-mock.ts` alone: nothing here reads or
 * writes a host, and every action answers with a toast.
 */
export const ROUTINES_V2_PATH = "/routines-v2"

/** The moment the mock is laid out against, fixed for the visit so the rows don't drift as it ages. */
const NOW = Date.now()
const ROUTINES = mockRoutines(NOW)

const routinePath = (id: string) => `${ROUTINES_V2_PATH}/${id}`
const mockOnly = (what: string) => tell.info(`${what} is not wired up in the mock`)

type Filter = "all" | MockState

const FILTERS: readonly { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "healthy", label: "Healthy" },
  { key: "paused", label: "Paused" },
  { key: "failing", label: "Failing" },
]

/** The bar's colour for a run, as the strip under a row and the detail's history draw it. */
const RUN_INK: Record<MockRun["status"], string> = {
  ok: "bg-success",
  failed: "bg-destructive",
  running: "bg-warning",
}

/** The day strip's ticks: a hollow run ahead would be lost at 2px, so it is the track's own grey. */
const TICK_INK: Record<MockRun["status"] | "ahead", string> = {
  ok: "bg-success",
  failed: "bg-destructive",
  running: "bg-warning",
  ahead: "bg-muted-foreground/30",
}

/** `/routines-v2`: beside the list it opens the routine opened last, else the first. */
export function RoutinesV2Page() {
  const pane = useRoutinesV2Pane()
  if (!pane) return <RoutinesList />
  const open = itemToOpen(
    "routines",
    ordered(ROUTINES).map((r) => r.id),
  )
  return <Navigate to={routinePath(open ?? ROUTINES[0].id)} replace />
}

/** The list kept on screen beside the open routine (see `useRoutinesV2Pane`). */
export function RoutinesV2Pane({ pane }: { pane: FeaturePane }) {
  return <RoutinesList pane={pane} />
}

/** Failing first, then what runs soonest, then the paused ones. */
function ordered(routines: MockRoutine[]) {
  const rank: Record<MockState, number> = { failing: 0, healthy: 1, paused: 2 }
  return [...routines].sort(
    (a, b) =>
      rank[mockState(a)] - rank[mockState(b)] ||
      (a.nextAt ?? Infinity) - (b.nextAt ?? Infinity) ||
      a.name.localeCompare(b.name),
  )
}

function RoutinesList({ pane }: { pane?: FeaturePane }) {
  const wide = useXLarge()
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState<Filter>("all")
  const [bot, setBot] = useState<string>()
  const bots = [...new Set(ROUTINES.map((r) => r.botName))].sort()

  const shown = useMemo(
    () =>
      filterByFuzzy(
        ordered(ROUTINES).filter(
          (r) => (filter === "all" || mockState(r) === filter) && (!bot || r.botName === bot),
        ),
        query,
        (r) => [r.name, r.botName, r.schedule],
      ),
    [filter, bot, query],
  )
  const groups = (
    [
      {
        key: "waiting",
        label: "Needs attention",
        items: shown.filter((r) => mockState(r) === "failing"),
      },
      { label: "Up next", items: shown.filter((r) => mockState(r) === "healthy") },
      { label: "Paused", items: shown.filter((r) => mockState(r) === "paused") },
    ] satisfies ListGroup<MockRoutine>[]
  ).filter((group) => group.items.length > 0)

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <ChatHeader
        pinned
        heading
        title="Routines"
        below={
          <div className="flex flex-col gap-2">
            {wide && (
              <SearchField
                id="routines-search"
                value={query}
                onChange={setQuery}
                label="Search routines"
              />
            )}
            <ChipRow label="Filter routines">
              {FILTERS.map(({ key, label }) => (
                <Chip
                  key={key}
                  active={filter === key && !bot}
                  onClick={() => {
                    setBot(undefined)
                    setFilter(key)
                  }}
                >
                  {label}
                </Chip>
              ))}
              {bots.map((name) => (
                <Chip
                  key={name}
                  active={bot === name}
                  onClick={() => {
                    setFilter("all")
                    setBot(bot === name ? undefined : name)
                  }}
                >
                  {name}
                </Chip>
              ))}
            </ChipRow>
          </div>
        }
      />

      <div
        className={cn(
          PAGE_BODY,
          "flex flex-col gap-4 pt-2 pb-[max(6rem,env(safe-area-inset-bottom))]",
        )}
      >
        {!query.trim() && filter === "all" && !bot && <TodayStrip />}
        {shown.length === 0 && (
          <p className="py-8 text-center text-sm text-muted-foreground">No routines match.</p>
        )}
        {groups.map((group) => (
          <ItemGroup key={group.label} group={group} sticky>
            {group.items.map((routine) => (
              <li key={routine.id}>
                <RoutineRow routine={routine} pane={pane} />
              </li>
            ))}
          </ItemGroup>
        ))}
      </div>

      <ListFoot
        searchable={!wide}
        query={query}
        onQueryChange={setQuery}
        onNew={() => mockOnly("New routine")}
        newLabel="New routine"
        searchLabel="Search routines"
      />
    </div>
  )
}

/**
 * Today at a glance: one 24-hour track with a mark per run — filled in its outcome's ink where it
 * has run, hollow where it is still ahead — and a line for now. It answers "is everything fine, and
 * what's coming" before a single row is read.
 */
function TodayStrip() {
  const marks = todayMarks(ROUTINES, NOW)
  const start = new Date(NOW)
  start.setHours(0, 0, 0, 0)
  const at = (time: number) => ((time - start.getTime()) / (24 * 3_600_000)) * 100
  const ran = marks.filter((m) => m.status !== "ahead")
  const failed = ran.filter((m) => m.status === "failed").length
  const ahead = marks.length - ran.length
  return (
    <section
      aria-label="Today"
      className="flex flex-col gap-3 rounded-3xl bg-muted/60 px-4 pt-3 pb-4"
      data-slot="routines-today"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-medium">Today</h2>
        <p className="text-xs text-muted-foreground tabular-nums">
          {ran.length} ran
          {failed > 0 && <span className="text-destructive-ink"> · {failed} failed</span>} · {ahead}{" "}
          to go
        </p>
      </div>
      <div className="relative h-8">
        <div className="absolute inset-x-0 top-1/2 h-px bg-border" />
        {marks.map((mark, index) => (
          <span
            key={`${mark.routine.id}-${index}`}
            title={`${mark.routine.name}, ${clock(mark.at)}`}
            className={cn(
              "absolute top-1/2 h-3 w-[2px] -translate-x-1/2 -translate-y-1/2 rounded-full",
              TICK_INK[mark.status],
              mark.status === "failed" && "z-[1] h-6 w-[3px]",
            )}
            style={{ left: `${at(mark.at)}%` }}
          />
        ))}
        <span
          aria-hidden
          className="absolute -top-1 -bottom-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
          style={{ left: `${at(NOW)}%` }}
        />
      </div>
      <div className="flex justify-between text-[11px] text-muted-foreground tabular-nums">
        {["12 AM", "6 AM", "12 PM", "6 PM", "12 AM"].map((label, index) => (
          <span key={index}>{label}</span>
        ))}
      </div>
    </section>
  )
}

/** The newest runs as a strip of short bars, oldest left: a routine's health read at a glance. */
function RunStrip({ runs, count, tall }: { runs: MockRun[]; count: number; tall?: boolean }) {
  const recent = runs.slice(-count)
  const empty = count - recent.length
  return (
    <span aria-hidden className={cn("flex", tall ? "h-8 gap-[3px]" : "mt-2 h-3 gap-[3px]")}>
      {Array.from({ length: empty }, (_, i) => (
        <span
          key={`e${i}`}
          className={cn("rounded-full bg-muted", tall ? "flex-1" : "w-1 flex-none")}
        />
      ))}
      {recent.map((run) => (
        <span
          key={run.id}
          className={cn("rounded-full", RUN_INK[run.status], tall ? "flex-1" : "w-1 flex-none")}
        />
      ))}
    </span>
  )
}

const STATE_ICON: Record<MockState, typeof CalendarClockIcon> = {
  failing: AlertTriangleIcon,
  healthy: CalendarClockIcon,
  paused: PauseIcon,
}

const STATE_TONE = { failing: "destructive", healthy: "success", paused: "muted" } as const

function RoutineRow({ routine, pane }: { routine: MockRoutine; pane?: FeaturePane }) {
  const state = mockState(routine)
  const Icon = STATE_ICON[state]
  const streak = failStreak(routine)
  const when =
    state === "paused"
      ? "Paused"
      : state === "failing"
        ? agoWords(routine.runs.at(-1)!.at, NOW)
        : untilWords(routine.nextAt!, NOW)
  return (
    <ItemRow
      icon={<Icon />}
      tone={STATE_TONE[state]}
      botId={routine.botId}
      botName={routine.botName}
      title={routine.name}
      line={
        <span className="truncate">
          {state === "failing"
            ? streak > 1
              ? `Failed ${streak} times in a row`
              : "Last run failed"
            : `${routine.schedule} · ${routine.botName}`}
        </span>
      }
      when={when}
      selected={pane?.selected === routine.id}
      link={{ to: routinePath(routine.id), replace: Boolean(pane?.open) }}
    >
      <RunStrip runs={routine.runs} count={20} />
    </ItemRow>
  )
}

/** `/routines-v2/:id`: one routine — where it stands, its history, its runs and its settings. */
export function RoutineV2Page() {
  const { id = "" } = useParams()
  const pane = useRoutinesV2Pane()
  const beside = Boolean(pane?.open)
  const { up } = useNav()
  useRememberOpened("routines", id)
  const routine = ROUTINES.find((r) => r.id === id)
  const [tab, setTab] = useState("runs")
  const [run, setRun] = useState<MockRun>()
  if (!routine) return <Navigate to={ROUTINES_V2_PATH} replace />
  const state = mockState(routine)

  return (
    <div className={cn(PAGE, "flex min-h-0 flex-1 flex-col overflow-y-auto")} key={routine.id}>
      <ChatHeader
        className="relative pb-2"
        title={routine.name}
        line={{ words: `${routine.botName} · ${routine.schedule}` }}
        head={
          beside ? undefined : (
            <HeadMark name="routine">
              <Bot id={routine.botId} label={routine.botName} className="size-full" />
            </HeadMark>
          )
        }
        leading={
          beside ? null : (
            <BackButton label="Back to Routines" onClick={() => up(ROUTINES_V2_PATH)} />
          )
        }
        actions={
          <BarMenu
            label="Routine options"
            above={[
              { id: "edit", label: "Edit", icon: PencilIcon, onSelect: () => setTab("details") },
              { id: "run", label: "Run now", icon: PlayIcon, onSelect: () => mockOnly("Run now") },
            ]}
            marks={[
              routine.paused
                ? {
                    id: "resume",
                    label: "Resume",
                    icon: PlayIcon,
                    onSelect: () => mockOnly("Resume"),
                  }
                : {
                    id: "pause",
                    label: "Pause",
                    icon: PauseIcon,
                    onSelect: () => mockOnly("Pause"),
                  },
            ]}
            danger={[
              {
                id: "delete",
                label: "Delete",
                icon: Trash2Icon,
                onSelect: () => mockOnly("Delete"),
              },
            ]}
          />
        }
      />

      <div className="flex flex-col gap-6 px-4 pt-2 pb-[max(2rem,env(safe-area-inset-bottom))]">
        <StatusCard routine={routine} state={state} />

        <Tabs value={tab} onValueChange={(next) => setTab(String(next))}>
          <TabsList>
            <TabsTrigger value="runs">Runs</TabsTrigger>
            <TabsTrigger value="details">Details</TabsTrigger>
          </TabsList>
          <TabsContent value="runs" className="pt-4">
            <RunList routine={routine} onOpen={setRun} />
          </TabsContent>
          <TabsContent value="details" className="flex flex-col gap-6 pt-6">
            <Details routine={routine} />
          </TabsContent>
        </Tabs>
      </div>

      <RunPopup routine={routine} run={run} onClose={() => setRun(undefined)} />
    </div>
  )
}

/**
 * Where the routine stands, in one card: the next run large, or the failure that needs the reader,
 * or the pause — with the one action that answers it — over the last 30 runs as a strip and what
 * they add up to.
 */
function StatusCard({ routine, state }: { routine: MockRoutine; state: MockState }) {
  const last = routine.runs.at(-1)
  const recent = routine.runs.slice(-30)
  const ok = recent.filter((r) => r.status === "ok").length
  const average = Math.round(
    recent.reduce((sum, r) => sum + r.seconds, 0) / Math.max(1, recent.length),
  )
  const streak = failStreak(routine)
  return (
    <section
      data-slot="routine-status"
      className={cn(
        "flex flex-col gap-4 rounded-3xl p-5",
        state === "failing" ? "bg-destructive/10" : "bg-muted/60",
      )}
    >
      <div className="flex items-start gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {state === "healthy" && (
            <>
              <span className="text-sm text-muted-foreground">Next run</span>
              <span className="text-3xl font-semibold tracking-tight">
                {untilWords(routine.nextAt!, NOW)}
              </span>
              <span className="text-sm text-muted-foreground">
                {dayWords(routine.nextAt!, NOW)} at {clock(routine.nextAt!)}
              </span>
            </>
          )}
          {state === "failing" && (
            <>
              <span className="text-sm text-destructive-ink">
                {streak > 1 ? `Failed ${streak} times in a row` : "Last run failed"}
              </span>
              <span className="text-xl leading-snug font-semibold tracking-tight">
                {last?.summary}
              </span>
              <span className="text-sm text-muted-foreground">
                {agoWords(last!.at, NOW)} · next try {untilWords(routine.nextAt!, NOW)}
              </span>
            </>
          )}
          {state === "paused" && (
            <>
              <span className="text-sm text-muted-foreground">Paused</span>
              <span className="text-3xl font-semibold tracking-tight">Not running</span>
              <span className="text-sm text-muted-foreground">
                Last ran {agoWords(last!.at, NOW)}
              </span>
            </>
          )}
        </div>
        <Button
          size="lg"
          variant={state === "healthy" ? "outline" : "default"}
          className="h-11 shrink-0 rounded-full px-4"
          onClick={() => mockOnly(state === "paused" ? "Resume" : "Run now")}
        >
          {state === "paused" ? (
            <PlayIcon />
          ) : state === "failing" ? (
            <RotateCwIcon />
          ) : (
            <PlayIcon />
          )}
          {state === "paused" ? "Resume" : state === "failing" ? "Try again" : "Run now"}
        </Button>
      </div>
      <div className="flex flex-col gap-2">
        <RunStrip runs={routine.runs} count={30} tall />
        <p className="flex justify-between text-xs text-muted-foreground tabular-nums">
          <span>
            {ok} of the last {recent.length} succeeded
          </span>
          <span>Takes about {durationWords(average)}</span>
        </p>
      </div>
    </section>
  )
}

/** The runs, newest first, under a heading per day. A press opens what the run delivered. */
function RunList({ routine, onOpen }: { routine: MockRoutine; onOpen: (run: MockRun) => void }) {
  const days: ListGroup<MockRun>[] = []
  for (const run of [...routine.runs].reverse().slice(0, 24)) {
    const label = dayWords(run.at, NOW)
    const group = days.at(-1)
    if (group?.label === label) group.items.push(run)
    else days.push({ label, items: [run] })
  }
  return (
    <div className="flex flex-col gap-4">
      {days.map((day) => (
        <ItemGroup key={day.label} group={day}>
          {day.items.map((run) => (
            <li key={run.id}>
              <ItemRow
                icon={run.status === "ok" ? <CheckIcon /> : <XIcon />}
                tone={run.status === "ok" ? "success" : "destructive"}
                title={`${clock(run.at)} · ${run.status === "ok" ? "Succeeded" : "Failed"}`}
                line={<span className="truncate">{run.summary}</span>}
                warn={run.status === "failed"}
                when={durationWords(run.seconds)}
                onOpen={() => onOpen(run)}
              />
            </li>
          ))}
        </ItemGroup>
      ))}
    </div>
  )
}

/** The routine's settings as the app's value rows: a title over what it holds, each drilling in. */
function Details({ routine }: { routine: MockRoutine }) {
  return (
    <>
      <div className="flex flex-col gap-2">
        <Caption>Prompt</Caption>
        <button
          type="button"
          onClick={() => mockOnly("Editing the prompt")}
          className="rounded-3xl bg-card p-5 text-left text-[15px] leading-relaxed ring-1 ring-foreground/10 transition-colors hover:bg-muted"
        >
          {routine.prompt}
          <span className="mt-3 block text-xs text-muted-foreground tabular-nums">
            {routine.prompt.length} / 5,000
          </span>
        </button>
      </div>
      <div className="flex flex-col gap-2">
        <Caption>When</Caption>
        <Group>
          <ValueRow
            title="Schedule"
            value={routine.schedule}
            onClick={() => mockOnly("Schedule")}
          />
          <ValueRow
            title="Next run"
            value={
              routine.nextAt ? `${dayWords(routine.nextAt, NOW)} at ${clock(routine.nextAt)}` : null
            }
            muted={!routine.nextAt}
          />
        </Group>
      </div>
      <div className="flex flex-col gap-2">
        <Caption>How</Caption>
        <Group>
          <ValueRow title="Bot" value={routine.botName} onClick={() => mockOnly("Bot")} />
          <ValueRow
            title="Delivers to"
            value={routine.deliver}
            onClick={() => mockOnly("Delivery")}
          />
          <ValueRow
            title="Skills"
            value={routine.skills.join(", ")}
            onClick={() => mockOnly("Skills")}
          />
          <ValueRow title="Model" value={routine.model} onClick={() => mockOnly("Model")} />
        </Group>
      </div>
    </>
  )
}

/** What one run delivered: a bottom sheet on a phone, a side drawer from 1024px. */
function RunPopup({
  routine,
  run,
  onClose,
}: {
  routine: MockRoutine
  run: MockRun | undefined
  onClose: () => void
}) {
  return (
    <Popup open={Boolean(run)} onOpenChange={(open) => !open && onClose()}>
      <PopupContent>
        <PopupHeader>
          <PopupTitle>{run ? `${routine.name}, ${clock(run.at)}` : routine.name}</PopupTitle>
        </PopupHeader>
        {run && (
          <div className="flex flex-col gap-4 px-4 pb-6">
            <p
              className={cn(
                "flex items-center gap-2 text-sm",
                run.status === "ok" ? "text-success" : "text-destructive-ink",
              )}
            >
              {run.status === "ok" ? (
                <CheckIcon className="size-4" />
              ) : (
                <XIcon className="size-4" />
              )}
              {run.status === "ok" ? "Succeeded" : "Failed"}
              <span className="text-muted-foreground">
                · {dayWords(run.at, NOW)} at {clock(run.at)} · {durationWords(run.seconds)}
              </span>
            </p>
            <div className="flex flex-col gap-3 text-[15px] leading-relaxed">
              {run.output.map((line, index) => (
                <p key={index}>{line}</p>
              ))}
            </div>
            <Button
              variant="outline"
              className="h-11 self-start rounded-full"
              onClick={() => mockOnly("Opening the run's chat")}
            >
              Open the run
            </Button>
          </div>
        )}
      </PopupContent>
    </Popup>
  )
}
