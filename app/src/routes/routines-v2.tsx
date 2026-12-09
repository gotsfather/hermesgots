import { useMemo, useState } from "react"
import { Navigate, useParams } from "react-router"
import {
  AlertTriangleIcon,
  CalendarClockIcon,
  CheckIcon,
  PauseIcon,
  PencilIcon,
  PlayIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react"

import { BackButton } from "@/components/back-button"
import { Banner } from "@/components/banner"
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
import { homeAge as compactAge } from "@/lib/home-tree"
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
 * Today at a glance, in one line of words over one quiet track: how far through the day it is, with
 * a red dot only where a run failed. Successes and runs ahead are counted in the words rather than
 * drawn one by one.
 */
function TodayStrip() {
  const marks = todayMarks(ROUTINES, NOW)
  const start = new Date(NOW)
  start.setHours(0, 0, 0, 0)
  const at = (time: number) => ((time - start.getTime()) / (24 * 3_600_000)) * 100
  const ran = marks.filter((m) => m.status !== "ahead")
  const failures = ran.filter((m) => m.status === "failed")
  const ahead = marks.length - ran.length
  return (
    <section
      aria-label="Today"
      className="flex flex-col gap-2.5 px-1 pt-1 pb-2"
      data-slot="routines-today"
    >
      <p className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium">Today</span>
        <span className="text-muted-foreground tabular-nums">
          {ran.length} ran
          {failures.length > 0 && (
            <span className="text-destructive-ink"> · {failures.length} failed</span>
          )}{" "}
          · {ahead} to go
        </span>
      </p>
      <div className="relative h-1.5 rounded-full bg-muted">
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-success/70"
          style={{ width: `${at(NOW)}%` }}
        />
        {failures.map((mark, index) => (
          <span
            key={`${mark.routine.id}-${index}`}
            title={`${mark.routine.name}, ${clock(mark.at)}`}
            className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-destructive ring-2 ring-background"
            style={{ left: `${at(mark.at)}%` }}
          />
        ))}
      </div>
    </section>
  )
}

/** The newest runs as a strip of bars, oldest left: a routine's health read at a glance. */
function RunStrip({ runs, count }: { runs: MockRun[]; count: number }) {
  const recent = runs.slice(-count)
  return (
    <span aria-hidden className="flex h-8 gap-[3px]">
      {Array.from({ length: count - recent.length }, (_, i) => (
        <span key={`e${i}`} className="flex-1 rounded-full bg-muted" />
      ))}
      {recent.map((run) => (
        <span key={run.id} className={cn("flex-1 rounded-full", RUN_INK[run.status])} />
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
  // Home's marker: the compact age a row ends with ("5m", "2h"), and for a run still ahead the same
  // count with "in" before it. A paused routine has no time to say; its line and disc say paused.
  const when =
    state === "paused"
      ? undefined
      : state === "failing"
        ? compactAge(routine.runs.at(-1)!.at, NOW)
        : `in ${compactAge(NOW, routine.nextAt!)}`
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
            : state === "paused"
              ? `Paused · ${routine.botName}`
              : `${routine.schedule} · ${routine.botName}`}
        </span>
      }
      when={when}
      selected={pane?.selected === routine.id}
      link={{ to: routinePath(routine.id), replace: Boolean(pane?.open) }}
    />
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
        <FailureBanner routine={routine} />
        <Standing routine={routine} state={state} />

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
 * A failure is the page's one notice: the streak and the host's own words in an error banner above
 * everything else, with the one action that answers it.
 */
function FailureBanner({ routine }: { routine: MockRoutine }) {
  if (mockState(routine) !== "failing") return null
  const last = routine.runs.at(-1)!
  const streak = failStreak(routine)
  return (
    <Banner
      tone="error"
      actionKind="button"
      action={
        <Button
          variant="outline"
          size="sm"
          className="h-9 rounded-full"
          onClick={() => mockOnly("Try again")}
        >
          Try again
        </Button>
      }
    >
      <span className="font-medium">
        {streak > 1 ? `Failed ${streak} times in a row.` : "The last run failed."}
      </span>{" "}
      {last.summary}
    </Banner>
  )
}

/**
 * Where the routine stands, drawn on the page itself rather than in a card: when it runs next on top
 * and how far off that is under it (or that it is paused, and when it last ran), the one action
 * beside them, and under both the last 30 runs as a strip with what they add up to.
 */
function Standing({ routine, state }: { routine: MockRoutine; state: MockState }) {
  const last = routine.runs.at(-1)
  const recent = routine.runs.slice(-30)
  const ok = recent.filter((r) => r.status === "ok").length
  const average = Math.round(
    recent.reduce((sum, r) => sum + r.seconds, 0) / Math.max(1, recent.length),
  )
  const paused = state === "paused"
  return (
    <section data-slot="routine-status" aria-label="Status" className="flex flex-col gap-4 px-1">
      <div className="flex items-center gap-4">
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-xl font-semibold tracking-tight sm:text-2xl">
            {paused ? "Paused" : `${dayWords(routine.nextAt!, NOW)} at ${clock(routine.nextAt!)}`}
          </span>
          <span className="text-sm text-muted-foreground">
            {paused ? `Last ran ${agoWords(last!.at, NOW)}` : untilWords(routine.nextAt!, NOW)}
          </span>
        </div>
        <Button
          variant={paused ? "default" : "outline"}
          className="h-11 shrink-0 rounded-full px-4"
          onClick={() => mockOnly(paused ? "Resume" : "Run now")}
        >
          <PlayIcon />
          {paused ? "Resume" : "Run now"}
        </Button>
      </div>
      <div className="flex flex-col gap-2">
        <RunStrip runs={routine.runs} count={30} />
        <p className="flex justify-between text-xs text-muted-foreground tabular-nums">
          <span>
            {ok} of {recent.length} succeeded
          </span>
          <span>~{durationWords(average)}</span>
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
