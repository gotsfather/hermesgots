/**
 * A project as a board: lanes of tasks, the same tasks as a list, and how well its bots work. You
 * tell the project's chat what you need and it makes the tasks; a task opens beside the board, where
 * you work in it with whoever has it. Every project works this way, so there is no place for it of
 * its own.
 *
 * `start` is the moment a story shows (`docs/specs/project-board.md`); the width it is drawn at
 * picks the layout.
 */
import { EllipsisIcon, GaugeIcon, HandIcon, InboxIcon, PauseIcon, PlayIcon } from "lucide-react"
import { useState, type ReactNode } from "react"

import { cn } from "@/lib/utils"
import { BOTS } from "./bots"
import { Toast } from "./hub"
import { BackButton, HeadAction, PageFrame, PageTitle, PageTopBar } from "./page-frame"
import { ChatDock, ProjectBox, ProjectTalk } from "./project-board-chat"
import { HealthView, type HealthPage } from "./project-board-health"
import {
  BoardLane,
  Faces,
  GradeMark,
  LaneBar,
  LaneSpread,
  LaneStrip,
  TaskCard,
  TaskGroup,
  TaskRow,
  TonePill,
  WhoFace,
} from "./project-board-parts"
import {
  BOARD_LANES,
  BOARD_PROJECTS,
  FIRST_TASKS,
  GITHUB_TASKS,
  GOTS_PROJECT,
  OTHER_TASKS,
  SOURCE_TASKS,
  STUCK_TASKS,
  TASKS,
  laneOf,
  type LaneCheck,
  type LaneId,
  type Task,
  type WhoId,
  whoName,
  boxLabel,
  momentOf,
  type TaskMoment,
} from "./project-board-data"
import {
  AddCheckSheet,
  GateSheet,
  LaneSheet,
  LevelSheet,
  LinearSheet,
  LiveSheet,
  MergeSheet,
  PracticeSheet,
  SourcesSheet,
} from "./project-board-sheets"
import { TaskView } from "./project-board-task"
import { useDevice } from "./responsive"
import { Segmented } from "./segmented"
import { FilterChips, GREEN_FILL, LetterCoin } from "./work-marks"

type View = "board" | "list" | "health"
type Sheet =
  | ""
  | "level"
  | "lane"
  | "add"
  | "gate"
  | "live"
  | "live-down"
  | "merge"
  | "practice"
  | "sources"
  | "linear"
/** Where the project's chat stands. */
type Chat = "foot" | "beside" | "first" | "split"
type Group = "lane" | "who" | "request"

interface Begin {
  view?: View
  tasks?: Task[]
  /** Its lanes check their cards. */
  checks?: boolean
  chat?: Chat
  talk?: boolean
  task?: string
  moment?: TaskMoment
  sheet?: Sheet
  group?: Group
  lane?: LaneId
  paused?: boolean
  sprint?: boolean
  health?: HealthPage
  home?: "projects" | "tasks"
}

const BEGIN = {
  /* Where the chat sits */
  foot: { tasks: FIRST_TASKS, talk: true, lane: "todo" },
  beside: { tasks: FIRST_TASKS, chat: "beside" },
  first: { tasks: FIRST_TASKS, chat: "first" },
  split: { tasks: FIRST_TASKS, chat: "split", task: "keep" },
  /* 1 Board and chat */
  home: { home: "projects" },
  github: { tasks: GITHUB_TASKS },
  board: { tasks: FIRST_TASKS },
  list: { tasks: FIRST_TASKS, view: "list" },
  people: { tasks: FIRST_TASKS, view: "list", group: "who" },
  task: { tasks: FIRST_TASKS, task: "keep", moment: "first" },
  "all-tasks": { home: "tasks" },
  empty: { tasks: [], lane: "todo" },
  paused: { tasks: GITHUB_TASKS, paused: true, lane: "todo" },
  /* 2 Lane checks */
  checks: { checks: true },
  lane: { checks: true, sheet: "lane" },
  "add-check": { checks: true, sheet: "add" },
  working: { checks: true, task: "keep" },
  fixing: { checks: true, task: "drawer" },
  stuck: { checks: true, tasks: STUCK_TASKS, task: "drawer", moment: "stuck" },
  gate: { checks: true, sheet: "gate" },
  live: { checks: true, sheet: "live" },
  "live-down": { checks: true, sheet: "live-down" },
  sprint: { checks: true, sprint: true },
  /* 3 Health */
  health: { checks: true, view: "health" },
  "health-early": { checks: true, view: "health", health: "early" },
  /* 4 Merging */
  level: { checks: true, sheet: "level" },
  ready: { checks: true, task: "read" },
  merge: { checks: true, sheet: "merge", lane: "review" },
  practice: { checks: true, sheet: "practice", lane: "review" },
  merged: { checks: true, task: "synctest", moment: "merged" },
  /* 5 More sources */
  sources: { checks: true, sheet: "sources" },
  linear: { checks: true, sheet: "linear" },
  mixed: { checks: true, tasks: SOURCE_TASKS, view: "list" },
  stranger: { checks: true, tasks: SOURCE_TASKS, task: "stranger", lane: "backlog" },
  /* 6 Doctor */
  checkup: { checks: true, view: "health", health: "running" },
  report: { checks: true, view: "health", health: "report" },
  fix: { checks: true, view: "health", health: "fix" },
} satisfies Record<string, Begin>

export type ProjectBoardStart = keyof typeof BEGIN

const hermes = BOTS[0]

export function ProjectBoardScreen({ start = "board" }: { start?: ProjectBoardStart }) {
  const begin: Begin = BEGIN[start]
  const device = useDevice()
  const phone = device === "phone"
  const desktop = device === "desktop"
  const chat = begin.chat ?? "foot"
  const checks = !!begin.checks
  const [home, setHome] = useState<"" | "projects" | "tasks">(begin.home ?? "")
  const [view, setView] = useState<View>(begin.view ?? "board")
  const [tasks, setTasks] = useState<Task[]>(begin.tasks ?? TASKS)
  const [open, setOpen] = useState(begin.task ?? "")
  const [sheet, setSheet] = useState<Sheet>(begin.sheet ?? "")
  const [talk, setTalk] = useState(!!begin.talk)
  const [sent, setSent] = useState<string[]>([])
  const [extra, setExtra] = useState<LaneCheck>()
  const [paused, setPaused] = useState(!!begin.paused)
  const [group, setGroup] = useState<Group>(begin.group ?? "lane")
  const [lane, setLane] = useState<LaneId>(begin.lane ?? "progress")
  const [backlog, setBacklog] = useState(false)
  const [half, setHalf] = useState<"chat" | "tasks">("chat")
  const [toast, setToast] = useState("")

  const task = tasks.find((t) => t.id === open)
  const moment = task && open === begin.task && begin.moment ? begin.moment : task && momentOf(task)
  const inLane = (id: LaneId) => tasks.filter((t) => t.lane === id)
  const count = (id: LaneId) => inLane(id).length
  const needing = tasks.filter((t) => t.needs)
  const working = tasks.filter((t) => t.spin).length
  const quiet = !tasks.some((t) => t.source === "chat")
  const go = (t: Task) => setOpen(t.id)
  const send = (text: string) => {
    setSent([...sent, text])
    setTasks([
      ...tasks,
      {
        id: `sent-${sent.length}`,
        no: `T-${60 + sent.length}`,
        source: "chat",
        title: text,
        lane: "todo",
        who: "hermes",
        line: "Next up",
      },
    ])
    setTalk(true)
    setOpen("")
  }

  /* ---------- The lanes ---------- */

  const cards = (id: LaneId) =>
    inLane(id).map((t) => (
      <TaskCard
        key={t.id}
        task={t}
        on={t.id === open}
        fresh={t.id.startsWith("sent")}
        onOpen={() => go(t)}
      />
    ))
  const column = (id: LaneId, bare?: boolean) => (
    <BoardLane
      key={id}
      lane={laneOf(id)}
      count={count(id)}
      checks={checks}
      hand={paused}
      scroll={!phone}
      bare={bare}
      onRule={() => setSheet(id === "review" ? "merge" : id === "progress" ? "lane" : "level")}
    >
      {cards(id)}
    </BoardLane>
  )
  const lanes = (narrow?: boolean) =>
    phone ? (
      <div className="flex flex-col gap-3 pb-4">
        <LaneBar
          counts={
            Object.fromEntries(BOARD_LANES.map((l) => [l.id, count(l.id)])) as Record<
              LaneId,
              number
            >
          }
          needs={[...new Set(needing.map((t) => t.lane))]}
          value={lane}
          onChange={setLane}
        />
        {column(lane, true)}
      </div>
    ) : (
      // The lanes end above the chat's button, so it never stands on a card.
      <div
        className={cn(
          "flex min-h-0 flex-1 gap-3 overflow-x-auto",
          chat === "foot" && !quiet && !(desktop && task) ? "pb-14" : "pb-3",
        )}
      >
        {backlog ? (
          <div className="flex min-h-0 w-[250px] shrink-0 flex-col *:min-h-0 *:flex-1">
            {column("backlog")}
          </div>
        ) : (
          <LaneStrip
            lane={laneOf("backlog")}
            count={count("backlog")}
            onOpen={() => setBacklog(true)}
          />
        )}
        <div
          className="grid min-h-0 flex-1 gap-3"
          style={{
            gridTemplateColumns: `repeat(4, minmax(${narrow ? 224 : 196}px, 1fr))`,
            gridTemplateRows: "minmax(0, 1fr)",
          }}
        >
          {BOARD_LANES.filter((l) => l.id !== "backlog").map((l) => column(l.id))}
        </div>
      </div>
    )

  /* ---------- The list ---------- */

  const groups: { key: string; name: string; look?: LaneId; who?: WhoId; tasks: Task[] }[] =
    group === "lane"
      ? BOARD_LANES.map((l) => ({ key: l.id, name: l.name, look: l.id, tasks: inLane(l.id) }))
      : group === "who"
        ? (["you", "hermes", "scout", "courier", undefined] as (WhoId | undefined)[]).map((id) => ({
            key: id ?? "nobody",
            name: whoName(id),
            who: id,
            tasks: tasks.filter((t) => t.who === id && t.lane !== "done"),
          }))
        : [...new Set(tasks.map((t) => t.request ?? "On their own"))].map((r) => ({
            key: r,
            name: r,
            tasks: tasks.filter((t) => (t.request ?? "On their own") === r),
          }))
  const list = (tight?: boolean) => (
    <div className="flex flex-col gap-3 pb-6">
      {!tight && (
        <FilterChips
          label="Group by"
          value={group}
          onChange={setGroup}
          items={[
            { key: "lane", name: "State" },
            { key: "who", name: "Person" },
            { key: "request", name: "Request" },
          ]}
        />
      )}
      {groups
        .filter((g) => g.tasks.length)
        .map((g) => (
          <TaskGroup
            key={g.key}
            name={g.name}
            count={g.tasks.length}
            look={g.look}
            lead={group === "who" ? <WhoFace id={g.who} size={24} /> : undefined}
          >
            {g.tasks.map((t) => (
              <TaskRow key={t.id} task={t} tight={tight} on={t.id === open} onOpen={() => go(t)} />
            ))}
          </TaskGroup>
        ))}
    </div>
  )

  /* ---------- The page ---------- */

  const sub = paused ? (
    "Paused. Nothing new starts."
  ) : !tasks.length ? (
    GOTS_PROJECT.goal
  ) : (
    <>
      {needing.length > 0 && (
        <span className="font-semibold text-info-ink">
          {needing.length} {needing.length === 1 ? "needs" : "need"} you
        </span>
      )}
      {needing.length > 0 && ", "}
      {working} working
    </>
  )
  const coin = (size: number) => (
    <LetterCoin
      hue={GOTS_PROJECT.hue}
      lobes={GOTS_PROJECT.lobes}
      phase={GOTS_PROJECT.phase}
      letter="G"
      size={size}
    />
  )
  const views = (
    <Segmented
      label="View"
      value={view}
      onChange={(v) => {
        setView(v)
        setOpen("")
        setTalk(false)
      }}
      options={[
        { value: "board", label: "Board" },
        { value: "list", label: "List" },
        { value: "health", label: "Health" },
      ]}
      className={phone ? "w-full" : "w-[264px] shrink-0"}
    />
  )
  const more = (
    <button
      type="button"
      aria-label="Project options"
      onClick={() => setToast("Edit, files, usage, pin and archive")}
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-muted hover:bg-accent"
    >
      <EllipsisIcon aria-hidden className="size-5" />
    </button>
  )
  // Beside an open task the header has room for the name, the views and the options.
  const roomy = !(desktop && task)
  const actions = (
    <>
      {roomy && checks && (
        <HeadAction
          icon={GaugeIcon}
          label="Autopilot: bots build, you merge"
          onClick={() => setSheet("level")}
        >
          Autopilot
        </HeadAction>
      )}
      {roomy && checks && !phone && (
        <HeadAction
          icon={InboxIcon}
          label="Where tasks come from"
          onClick={() => setSheet("sources")}
        >
          Sources
        </HeadAction>
      )}
      {roomy && (
        <HeadAction
          icon={paused ? PlayIcon : PauseIcon}
          dark={paused}
          onClick={() => setPaused(!paused)}
        >
          {paused ? "Go on" : "Pause"}
        </HeadAction>
      )}
      {more}
    </>
  )
  const head = phone ? (
    <div className="flex flex-col gap-3">
      <div className="flex min-h-14 items-center gap-2 pt-1">
        <BackButton to="Projects" onClick={() => setHome("projects")} />
        <span className="min-w-0 flex-1">
          <h1 className="truncate text-lg leading-tight font-semibold">{GOTS_PROJECT.name}</h1>
          <span className="block truncate text-[13px] text-muted-foreground">{sub}</span>
        </span>
        {actions}
      </div>
      {views}
    </div>
  ) : (
    <div className="flex items-center gap-3">
      <BackButton to="Projects" onClick={() => setHome("projects")} />
      {coin(44)}
      <span className="min-w-0 flex-1">
        <h1 className="truncate text-2xl leading-tight font-semibold">{GOTS_PROJECT.name}</h1>
        <span className="block truncate text-sm text-muted-foreground">{sub}</span>
      </span>
      {views}
      {actions}
    </div>
  )
  const sprint = begin.sprint && (
    <section
      aria-label="Sprint 12"
      className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-[22px] bg-muted/60 px-4 py-3"
    >
      <span className="text-[15px] font-semibold">Sprint 12</span>
      <span className="text-sm text-muted-foreground">Dec 21 to Jan 3</span>
      <span
        role="meter"
        aria-label="Done in this sprint"
        aria-valuemin={0}
        aria-valuemax={18}
        aria-valuenow={11}
        className="h-2.5 min-w-40 flex-1 overflow-hidden rounded-full bg-muted-foreground/20"
      >
        <span className={cn("block h-full rounded-full", GREEN_FILL)} style={{ width: "61%" }} />
      </span>
      <span className="text-sm font-semibold tabular-nums">11 of 18 done</span>
      <TonePill>9 days left</TonePill>
    </section>
  )

  const talkPane = (
    <ProjectTalk
      sent={sent}
      onOpen={(t) => {
        setOpen(t.id)
        setTalk(false)
      }}
    />
  )
  const board = lanes(chat === "beside" || (desktop && !!task))

  const page = (
    <div
      className={cn(
        "flex h-full min-w-0 flex-1 flex-col",
        phone ? "gap-4 px-4" : "gap-4 px-7 pt-5",
      )}
    >
      {head}
      {sprint}
      {view === "board" && board}
      {view === "list" && list()}
      {view === "health" && <HealthView start={begin.health ?? "health"} onSay={setToast} />}
    </div>
  )

  let content: ReactNode = page
  let foot: ReactNode =
    view === "health" ? undefined : (
      <ChatDock open={talk} quiet={quiet} onOpen={setTalk} onSend={send}>
        {talkPane}
      </ChatDock>
    )

  if (home) {
    content = <BoardHome view={home} onView={setHome} onOpen={() => setHome("")} />
    foot = (
      <ProjectBox label="Tell Hermes what you need, in any project" onSend={() => setHome("")} />
    )
  } else if (chat === "first" || chat === "beside") {
    const talking = (
      <div className={cn("mx-auto w-full max-w-[720px] pb-6", phone ? "" : "px-6 pt-4")}>
        {talkPane}
      </div>
    )
    if (phone) {
      content = (
        <div className="flex flex-col gap-4 px-4">
          <div className="flex min-h-14 items-center gap-2 pt-1">
            <BackButton to="Projects" onClick={() => setHome("projects")} />
            <h1 className="min-w-0 flex-1 truncate text-lg font-semibold">{GOTS_PROJECT.name}</h1>
            {more}
          </div>
          <Segmented
            label="Chat or tasks"
            value={half}
            onChange={setHalf}
            options={[
              { value: "chat", label: "Chat" },
              { value: "tasks", label: chat === "first" ? "Tasks" : "Board" },
            ]}
          />
          {half === "chat" ? talking : chat === "first" ? list(true) : lanes()}
        </div>
      )
      foot = <ProjectBox onSend={send} />
    } else if (chat === "beside") {
      content = (
        <div className="flex h-full">
          <aside
            aria-label="Project chat"
            className="flex min-h-0 w-[380px] shrink-0 flex-col border-r border-border"
          >
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5">{talkPane}</div>
            <ProjectBox onSend={send} className="px-3" />
          </aside>
          {page}
        </div>
      )
      foot = undefined
    } else {
      content = (
        <div className="flex h-full">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div className="flex items-center gap-3 px-7 pt-5">
              <BackButton to="Projects" onClick={() => setHome("projects")} />
              {coin(44)}
              <h1 className="min-w-0 flex-1 truncate text-2xl font-semibold">
                {GOTS_PROJECT.name}
              </h1>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">{talking}</div>
            <ProjectBox onSend={send} />
          </div>
          <aside
            aria-label="Tasks"
            className="min-h-0 w-[380px] shrink-0 overflow-y-auto border-l border-border px-3 py-5"
          >
            {list(true)}
          </aside>
        </div>
      )
      foot = undefined
    }
  } else if (chat === "split" && !phone) {
    content = (
      <div className="flex h-full">
        <div className="flex min-h-0 w-[380px] shrink-0 flex-col gap-3 border-r border-border px-3 pt-5">
          <div className="flex items-center gap-2 pr-1">
            <BackButton to="Projects" onClick={() => setHome("projects")} />
            <h1 className="min-w-0 flex-1 truncate text-lg font-semibold">{GOTS_PROJECT.name}</h1>
            {more}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">{list(true)}</div>
        </div>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto">
            {task && moment && (
              <TaskView key={task.id} task={task} moment={moment} onSay={setToast} />
            )}
          </div>
          <ProjectBox label={task ? boxLabel(task) : undefined} />
        </div>
      </div>
    )
    foot = undefined
  } else if (task && moment) {
    const shown = (
      <TaskView
        key={task.id}
        task={task}
        moment={moment}
        side={desktop}
        onClose={() => setOpen("")}
        onSay={setToast}
      />
    )
    if (desktop) {
      content = (
        <div className="flex h-full">
          {page}
          {shown}
        </div>
      )
      foot = undefined
    } else {
      content = shown
      foot = <ProjectBox label={boxLabel(task)} onSend={() => setToast("Sent")} />
    }
  }

  const close = () => setSheet("")
  return (
    <PageFrame
      current="projects"
      bot={hermes}
      foot={foot}
      over={
        <>
          {sheet === "level" && <LevelSheet onClose={close} />}
          {sheet === "lane" && (
            <LaneSheet extra={extra} onAdd={() => setSheet("add")} onClose={close} />
          )}
          {sheet === "add" && (
            <AddCheckSheet
              onAdd={(c) => {
                setExtra(c)
                setSheet("lane")
              }}
              onClose={() => setSheet("lane")}
            />
          )}
          {sheet === "gate" && (
            <GateSheet
              onClose={close}
              onMove={() => {
                setTasks(
                  tasks.map((t) =>
                    t.id === "keep"
                      ? { ...t, lane: "review", spin: false, line: "Moved by you", tone: undefined }
                      : t,
                  ),
                )
                close()
              }}
            />
          )}
          {(sheet === "live" || sheet === "live-down") && (
            <LiveSheet down={sheet === "live-down"} onClose={close} />
          )}
          {sheet === "merge" && (
            <MergeSheet onPractice={() => setSheet("practice")} onClose={close} />
          )}
          {sheet === "practice" && (
            <PracticeSheet
              onClose={close}
              onSay={(t) => {
                close()
                setToast(t)
              }}
            />
          )}
          {sheet === "sources" && (
            <SourcesSheet
              onLive={() => setSheet("live")}
              onConnect={(id) => (id === "linear" ? setSheet("linear") : setToast("Opens Jira"))}
              onClose={close}
            />
          )}
          {sheet === "linear" && <LinearSheet onClose={close} />}
          {toast && <Toast>{toast}</Toast>}
        </>
      }
    >
      {content}
    </PageFrame>
  )
}

/* ---------- Projects ---------- */

/** Every project at a glance, or every project's tasks in one list. */
function BoardHome({
  view,
  onView,
  onOpen,
}: {
  view: "projects" | "tasks"
  onView: (v: "projects" | "tasks") => void
  onOpen: () => void
}) {
  const device = useDevice()
  const phone = device === "phone"
  const needs = BOARD_PROJECTS.reduce((n, p) => n + p.needs, 0)
  const title = (
    <PageTitle
      title="Projects"
      sub={<span className="font-semibold text-info-ink">{needs} tasks need you</span>}
    />
  )
  const tabs = (
    <Segmented
      label="Show"
      value={view}
      onChange={onView}
      options={[
        { value: "projects", label: "Projects" },
        { value: "tasks", label: "All tasks" },
      ]}
      className={phone ? "w-full" : "w-[240px]"}
    />
  )
  const tasksOf = (id: string) =>
    (OTHER_TASKS[id] ?? TASKS).filter((t) => t.lane === "progress" || t.lane === "review")
  const waiting = BOARD_PROJECTS.flatMap((p) => tasksOf(p.id).filter((t) => t.needs))
  return (
    <div className={cn("flex flex-col gap-5", phone ? "px-4 pb-6" : "px-7 pt-7 pb-8")}>
      {phone ? (
        <>
          <PageTopBar>{title}</PageTopBar>
          {tabs}
        </>
      ) : (
        <div className="flex items-end justify-between gap-4">
          {title}
          {tabs}
        </div>
      )}
      {view === "projects" ? (
        <>
          <div
            className={cn(
              "grid gap-3",
              phone ? "grid-cols-1" : device === "tablet" ? "grid-cols-2" : "grid-cols-3",
            )}
          >
            {BOARD_PROJECTS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={onOpen}
                className={cn(
                  "flex flex-col gap-4 rounded-3xl bg-card p-5 text-left hover:bg-accent",
                  p.needs ? "ring-[1.5px] ring-info/50" : "ring-1 ring-border",
                )}
              >
                <span className="flex items-center gap-3">
                  <LetterCoin hue={p.hue} lobes={p.lobes} phase={p.phase} letter={p.name[0]} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-lg font-semibold">{p.name}</span>
                    <span className="block truncate text-sm text-muted-foreground">{p.goal}</span>
                  </span>
                  <GradeMark grade={p.grade} score={p.score} />
                </span>
                <span className="flex flex-col gap-2">
                  <LaneSpread lanes={p.lanes} />
                  <span className="text-[13px] text-muted-foreground">
                    {p.lanes[2]} in progress, {p.lanes[4]} done this week
                  </span>
                </span>
                <span className="flex min-h-7 items-center justify-between">
                  {p.needs ? (
                    <TonePill tone="info">
                      <HandIcon aria-hidden className="size-3.5" />
                      {p.needs} {p.needs === 1 ? "needs" : "need"} you
                    </TonePill>
                  ) : (
                    <span className="text-[13px] text-muted-foreground">Nothing needs you</span>
                  )}
                  <Faces ids={p.who} />
                </span>
              </button>
            ))}
          </div>
          <TaskGroup
            name="Needs you"
            count={waiting.length}
            lead={<HandIcon aria-hidden className="size-4 text-info-ink" />}
          >
            {waiting.map((t) => (
              <TaskRow key={t.id} task={t} onOpen={onOpen} />
            ))}
          </TaskGroup>
        </>
      ) : (
        <div className="flex flex-col gap-3">
          {BOARD_PROJECTS.map((p) => (
            <TaskGroup
              key={p.id}
              name={p.name}
              count={tasksOf(p.id).length}
              lead={
                <LetterCoin
                  hue={p.hue}
                  lobes={p.lobes}
                  phase={p.phase}
                  letter={p.name[0]}
                  size={24}
                />
              }
            >
              {tasksOf(p.id).map((t) => (
                <TaskRow key={t.id} task={t} onOpen={onOpen} />
              ))}
            </TaskGroup>
          ))}
        </div>
      )}
    </div>
  )
}
