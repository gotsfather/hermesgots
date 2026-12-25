/**
 * A project as its tasks: one line each on a phone, a board on anything wider, with one box to ask
 * for more and everything else a tap away. The screen's width picks the layout, so there is no view
 * to choose, and there are no tabs. The chat opens beside the board, or over the list as a sheet.
 * It keeps Linear's simplicity and is drawn in the app's own pieces: bot faces, coloured headings
 * and soft cards.
 */
import {
  ActivityIcon,
  GitMergeIcon,
  InboxIcon,
  ListChecksIcon,
  MessagesSquareIcon,
  PauseIcon,
  PlusIcon,
  RepeatIcon,
  StethoscopeIcon,
} from "lucide-react"
import { useLayoutEffect, useRef, useState, type ReactNode } from "react"

import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"
import { BOTS } from "./bots"
import { BotText, MyBubble } from "./chat-parts"
import { WorkAside } from "./code-parts"
import { Toast } from "./hub"
import { MoreButton, OptionsMenu } from "./options-menu"
import { BackButton, HeadAction, PageFrame, PageSheet, PillButton, SectionHead } from "./page-frame"
import { ProjectBox } from "./project-tasks-parts"
import {
  BOARD_LANES,
  FINDINGS,
  GOTS_PROJECT,
  LANE_MARK,
  OUTSIDE_TASKS,
  PROGRESS_CHECKS,
  STUCK_TASKS,
  TASKS,
  awaitsMerge,
  laneOf,
  type LaneId,
  type Task,
} from "./project-tasks-data"
import { FixBody, ProjectHealth, type HealthPage } from "./project-health"
import { LaneColumn } from "./project-parts"
import { TaskChat, TaskPage, YesBar } from "./project-task-page"
import {
  FoldRow,
  PlainRow,
  QuietCard,
  RowCard,
  TaskGroup,
  TaskLineRow,
} from "./project-tasks-parts"
import { ProjectTasksHome } from "./project-tasks-home"
import {
  GitHubSheet,
  LinearSheet,
  MergeSheet,
  SourcesSheet,
  SprintSheet,
} from "./project-tasks-sheets"
import { useDevice } from "./responsive"
import { SheetFrame, SheetHead, SheetRow } from "./sheets"
import { EmptyState, GREEN_FILL, LeadParts, LetterCoin } from "./work-marks"

type SheetId = "options" | "lane" | "sources" | "github" | "linear" | "merge" | "sprint"

interface Begin {
  /** The project’s chat, open. */
  chat?: boolean
  health?: HealthPage
  /** The fix that is open. */
  fix?: string
  /** Lanes put away that stand open. */
  shown?: LaneId[]
  task?: string
  checks?: boolean
  sheet?: SheetId
  made?: boolean
  /** The tasks it holds, where they aren't the everyday ones. */
  tasks?: Task[]
  /** Every project, rather than this one. */
  all?: boolean
  sprint?: boolean
  paused?: boolean
  /** GitHub merges what meets your rules. */
  auto?: boolean
  /** GitHub can't reach the host. */
  slow?: boolean
}

const BEGIN = {
  tasks: {},
  backlog: { shown: ["backlog"] },
  made: { made: true },
  chat: { chat: true },
  todo: { task: "order" },
  unowned: { task: "since" },
  task: { task: "keep" },
  checks: { task: "keep", checks: true },
  ready: { task: "read" },
  talk: { task: "read", chat: true },
  done: { task: "synctest" },
  "done-seen": { task: "export" },
  question: { task: "sync" },
  failed: { task: "drawer" },
  options: { sheet: "options" },
  lane: { sheet: "lane" },
  all: { all: true },
  sources: { sheet: "sources" },
  github: { sheet: "github" },
  "github-slow": { sheet: "github", slow: true },
  linear: { sheet: "linear" },
  merging: { sheet: "merge" },
  "auto-merge": { sheet: "merge", auto: true },
  sprint: { sprint: true },
  "sprint-set": { sprint: true, sheet: "sprint" },
  empty: { tasks: [] },
  paused: { paused: true },
  stuck: { tasks: STUCK_TASKS, task: "drawer" },
  outsider: { tasks: OUTSIDE_TASKS, task: "outsider" },
  health: { health: "grade" },
  fix: { health: "grade", fix: "build" },
  checkup: { health: "running" },
  early: { health: "early" },
} satisfies Record<string, Begin>

export type ProjectTasksStart = keyof typeof BEGIN

const NEW = ["keep", "order", "waiting", "read"]
/** The moment the chat made them: four fresh tasks, none begun. */
const JUST_MADE = [
  ...NEW.flatMap((id) => TASKS.filter((t) => t.id === id)).map((t): Task => ({
    ...t,
    lane: "todo",
    line: t.after ? t.line : "Next up",
    needs: false,
    spin: false,
    pr: undefined,
    gate: undefined,
  })),
  ...TASKS.filter((t) => !NEW.includes(t.id)),
]

/** What a lane holds before it is unfolded, latest state first. */
const OPEN_LANES: LaneId[] = ["review", "progress", "todo"]
const FOLDED_LANES: LaneId[] = ["backlog", "done"]

export function ProjectTasksScreen({ start = "tasks" }: { start?: ProjectTasksStart }) {
  const begin: Begin = BEGIN[start]
  const device = useDevice()
  const phone = device === "phone"
  const [chat, setChat] = useState(!!begin.chat)
  const [health, setHealth] = useState(begin.health)
  const [fix, setFix] = useState(begin.fix ?? "")
  const [open, setOpen] = useState(begin.task ?? "")
  const [sheet, setSheet] = useState<SheetId | "">(begin.sheet ?? "")
  const [made, setMade] = useState(begin.made ? 4 : 0)
  const [tasks, setTasks] = useState(begin.tasks ?? (begin.made ? JUST_MADE : TASKS))
  const [shown, setShown] = useState<LaneId[]>(begin.shown ?? [])
  const [toast, setToast] = useState("")
  const [all, setAll] = useState(!!begin.all)
  const [paused, setPaused] = useState(!!begin.paused)
  const [sprint, setSprint] = useState(!!begin.sprint)
  const [auto, setAuto] = useState(!!begin.auto)
  const menuButton = useRef<HTMLElement>(null)

  const task = tasks.find((t) => t.id === open)
  const inLane = (id: LaneId) => tasks.filter((t) => t.lane === id)
  const fresh = (t: Task) =>
    made > 0 && (t.id.startsWith("sent") || (!!begin.made && NEW.includes(t.id)))
  const undo = () => {
    setTasks(tasks.filter((t) => !fresh(t)))
    setMade(0)
  }
  const send = (text: string) => {
    setTasks([
      ...tasks,
      {
        id: `sent-${tasks.length}`,
        no: "T-60",
        source: "chat",
        title: text,
        lane: "todo",
        who: "hermes",
        line: "Next up",
      },
    ])
    setMade(made + 1)
  }
  /** A bot takes it now: whoever it was for, or the project's own bot. */
  const begun = (id: string) =>
    setTasks(
      tasks.map((t): Task =>
        t.id === id
          ? {
              ...t,
              lane: "progress",
              who: t.who ?? "hermes",
              line: "Reading the code",
              tone: "green",
              spin: true,
              gate: [0, 4],
            }
          : t,
      ),
    )
  const row = (t: Task) => (
    <TaskLineRow key={t.id} task={t} fresh={fresh(t)} onOpen={() => setOpen(t.id)} />
  )
  const group = (id: LaneId) => (
    <TaskGroup key={id} name={laneOf(id).name} lane={id} count={inLane(id).length}>
      {inLane(id).map(row)}
    </TaskGroup>
  )
  const fold = (id: LaneId) =>
    setShown(shown.includes(id) ? shown.filter((s) => s !== id) : [...shown, id])
  const folded = (id: LaneId) => (
    <FoldRow
      key={id}
      lane={id}
      name={laneOf(id).name}
      count={inLane(id).length}
      open={shown.includes(id)}
      onOpen={() => fold(id)}
    >
      {inLane(id).map(row)}
    </FoldRow>
  )

  /* ---------- A list on a phone, a board on anything wider ---------- */

  const list = (
    <div className="flex flex-col gap-6">
      {OPEN_LANES.filter((id) => inLane(id).length).map(group)}
      <RowCard>{FOLDED_LANES.map(folded)}</RowCard>
    </div>
  )

  const away = FOLDED_LANES.filter((id) => !shown.includes(id))
  const board = (
    // A lane cut off by the edge fades out, so it reads as more to scroll to.
    <div className="-mx-7 flex [scrollbar-width:none] items-start gap-3 overflow-x-auto [mask-image:linear-gradient(to_right,black_calc(100%-1.75rem),transparent)] px-7 pb-2">
      {BOARD_LANES.map((l) => l.id)
        .filter((id) => !away.includes(id))
        .map((id) => (
          <LaneColumn
            key={id}
            name={laneOf(id).name}
            count={inLane(id).length}
            {...LANE_MARK[id]}
            className="min-w-52 flex-1"
            more={
              FOLDED_LANES.includes(id) && (
                <button
                  type="button"
                  onClick={() => fold(id)}
                  className="h-11 rounded-full text-sm font-medium whitespace-nowrap text-muted-foreground hover:bg-accent"
                >
                  Put away
                </button>
              )
            }
          >
            {inLane(id).map((t) => (
              <QuietCard key={t.id} task={t} fresh={fresh(t)} onOpen={() => setOpen(t.id)} />
            ))}
          </LaneColumn>
        ))}
      {away.length > 0 && (
        <div className="flex w-32 shrink-0 flex-col gap-3">
          {away.map((id) => (
            <button
              key={id}
              type="button"
              aria-expanded={false}
              onClick={() => fold(id)}
              className="flex min-h-12 items-center rounded-[20px] bg-muted/60 px-4 hover:bg-accent"
            >
              <SectionHead name={laneOf(id).name} count={inLane(id).length} {...LANE_MARK[id]} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
  const working = tasks.filter((t) => t.spin).length

  /* ---------- The page ---------- */

  const needs = tasks.filter((t) => t.needs).length
  const head = (
    <header className={cn("flex min-h-14 items-center gap-3", phone && "pt-1")}>
      <span className="-mx-1.5">
        <BackButton to="Projects" onClick={() => setAll(true)} />
      </span>
      <LetterCoin
        hue={GOTS_PROJECT.hue}
        lobes={GOTS_PROJECT.lobes}
        phase={GOTS_PROJECT.phase}
        letter={GOTS_PROJECT.name[0]}
        size={phone ? 40 : 44}
      />
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-lg leading-tight font-semibold">{GOTS_PROJECT.name}</h1>
        <p className="truncate text-[13px] text-muted-foreground">
          <LeadParts
            parts={
              !tasks.length
                ? [{ t: "No tasks yet" }]
                : [
                    { t: `${needs} ${needs === 1 ? "needs" : "need"} you`, tone: "info" },
                    { t: ", " },
                    { t: `${working} working`, tone: "green" },
                  ]
            }
          />
        </p>
      </div>
      {!phone && !chat && (
        <HeadAction icon={MessagesSquareIcon} label="Open the chat" onClick={() => setChat(true)}>
          Chat
        </HeadAction>
      )}
      {/* The menu hangs from its button, also in the moment that opens with it. */}
      <span
        className="contents"
        ref={(el) => {
          menuButton.current = el?.querySelector("button") ?? null
        }}
      >
        <MoreButton label="Project options" onOpen={() => setSheet("options")} />
      </span>
    </header>
  )
  // You ask in the chat, so the page has no box of its own: one button opens it.
  // An outsider's issue has no bot on it yet, so there is nobody to talk to.
  const mute = task?.told === "outsider"
  const talking = chat && !health && !all && !mute
  const talk = task ? (
    <TaskChat task={task} onSay={setToast} onClose={() => setChat(false)} />
  ) : (
    <ProjectChat
      tasks={tasks}
      onOpen={(id) => {
        if (phone) setChat(false)
        setOpen(id)
      }}
      onSend={send}
      onClose={() => setChat(false)}
    />
  )
  let content: ReactNode = (
    <div className={cn("flex flex-col gap-5", phone ? "px-4 pt-1 pb-6" : "px-7 pt-4 pb-8")}>
      {head}
      {paused && tasks.length > 0 && (
        <Strip>
          <PauseIcon aria-hidden className="size-4.5 shrink-0" />
          <p className="min-w-0 flex-1 text-[15px] leading-snug text-pretty">
            <span className="font-semibold">Paused.</span> What’s at work finishes, and nothing new
            starts.
          </p>
          <PillButton size={38} dark onClick={() => setPaused(false)}>
            Start again
          </PillButton>
        </Strip>
      )}
      {sprint && <SprintStrip tasks={tasks} onOpen={() => setSheet("sprint")} />}
      {!tasks.length ? (
        <EmptyState
          icon={<MessagesSquareIcon aria-hidden />}
          className={phone ? "pt-28" : "py-32"}
          action={
            <PillButton
              size={48}
              className="px-6 text-base"
              onClick={() => setToast("12 issues are on their way")}
            >
              Bring in 12 from GitHub
            </PillButton>
          }
        >
          Say what you want built in the chat, and it becomes tasks here.
        </EmptyState>
      ) : phone ? (
        list
      ) : (
        board
      )}
    </div>
  )
  const ready = !!task && awaitsMerge(task)
  const chatFab = (
    <button
      type="button"
      aria-label="Open the chat"
      onClick={() => setChat(true)}
      className={cn(
        "pointer-events-auto inline-flex shrink-0 items-center justify-center rounded-full shadow-lg",
        // Beside Open on GitHub it steps back, so one button on the page is green.
        ready ? "size-12 bg-muted hover:bg-accent" : "size-14 bg-(--hub) text-primary-foreground",
      )}
    >
      <MessagesSquareIcon aria-hidden className="size-6" />
    </button>
  )
  let foot: ReactNode = (phone || made > 0) && (
    <div
      data-foot-slot
      className={cn("relative flex items-end justify-end gap-3", phone ? "px-4 pb-6" : "px-7 pb-5")}
    >
      {made > 0 && (
        <p
          role="status"
          className="pointer-events-auto m-auto flex h-11 w-max items-center gap-1 rounded-full bg-foreground pr-1.5 pl-4 text-sm text-background shadow-lg"
        >
          Hermes made {made} {made === 1 ? "task" : "tasks"}
          <button type="button" onClick={undo} className="h-11 px-3 font-semibold">
            Undo
          </button>
        </p>
      )}
      {phone && chatFab}
    </div>
  )
  if (health) {
    content = (
      <div className={cn("flex flex-col gap-5", phone ? "px-4 pt-1 pb-6" : "px-7 pt-4 pb-8")}>
        <header className={cn("flex min-h-14 items-center gap-3", phone && "pt-1")}>
          <span className="-mx-1.5">
            <BackButton to={GOTS_PROJECT.name} onClick={() => setHealth(undefined)} />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg leading-tight font-semibold">Health</h1>
            <p className="truncate text-[13px] text-muted-foreground">
              {GOTS_PROJECT.name}
              {health === "grade" && " · Checked yesterday"}
            </p>
          </div>
          {health === "grade" && (
            <HeadAction icon={StethoscopeIcon} onClick={() => setHealth("running")}>
              Run a checkup
            </HeadAction>
          )}
        </header>
        <div className="mx-auto w-full max-w-[1080px]">
          <ProjectHealth page={health} onFix={setFix} onStop={() => setHealth("grade")} />
        </div>
      </div>
    )
    foot = undefined
  }
  if (all) {
    content = (
      <div className="@container">
        <ProjectTasksHome
          onOpen={() => setAll(false)}
          onTask={(id) => {
            setAll(false)
            setOpen(id)
          }}
          onSay={setToast}
        />
      </div>
    )
    foot = undefined
  } else if (task) {
    content = (
      <TaskPage
        key={task.id}
        task={task}
        checks={begin.checks}
        onClose={() => setOpen("")}
        onStart={() => begun(task.id)}
        onSay={setToast}
        action={
          !phone &&
          !chat &&
          !mute && (
            <HeadAction
              icon={MessagesSquareIcon}
              label="Open the chat"
              onClick={() => setChat(true)}
            >
              Chat
            </HeadAction>
          )
        }
      />
    )
    foot = (
      <YesBar
        ready={ready && device !== "desktop"}
        chat={phone && !mute && chatFab}
        onSay={setToast}
      />
    )
  }

  const close = () => setSheet("")
  const found = FINDINGS.find((f) => f.id === fix)
  const answer = (words: string) => {
    setFix("")
    setToast(words)
  }
  return (
    <PageFrame
      current="projects"
      bot={BOTS[0]}
      foot={foot}
      aside={
        !phone &&
        talking && (
          <WorkAside
            device={device}
            label="Project chat"
            className={device === "tablet" ? "flex-[0_0_320px]" : "flex-[0_0_380px]"}
          >
            {talk}
          </WorkAside>
        )
      }
      over={
        <>
          {talking && phone && (
            <SheetFrame
              label="Project chat"
              onClose={() => setChat(false)}
              className="h-[88%] overflow-hidden"
            >
              {talk}
            </SheetFrame>
          )}
          {sheet === "options" && (
            <OptionsMenu label="Project options" anchor={menuButton} onClose={close}>
              <SheetRow
                icon={ActivityIcon}
                title="Health"
                sub={tasks.length ? `${GOTS_PROJECT.grade} at yesterday’s checkup` : "No grade yet"}
                onClick={() => {
                  close()
                  setHealth(tasks.length ? "grade" : "early")
                }}
              />
              <SheetRow
                icon={ListChecksIcon}
                title="Lane checks"
                sub="What moves a task on"
                onClick={() => setSheet("lane")}
              />
              <SheetRow
                icon={InboxIcon}
                title="Tasks come from"
                sub="Chat, GitHub and meetings"
                onClick={() => setSheet("sources")}
              />
              <SheetRow
                icon={GitMergeIcon}
                title="Merging"
                sub={auto ? "GitHub, by your rules" : "You do it on GitHub"}
                onClick={() => setSheet("merge")}
              />
              <SheetRow
                icon={RepeatIcon}
                title="Sprints"
                sub={sprint ? "Every 2 weeks" : "Off"}
                onClick={() => setSheet("sprint")}
              />
              <SheetRow
                icon={PauseIcon}
                title="Pause new work"
                checked={paused}
                onClick={() => setPaused(!paused)}
              />
            </OptionsMenu>
          )}
          {sheet === "lane" && (
            <PageSheet
              title="In progress"
              sub="Moves to In review once these are met"
              onClose={close}
            >
              <div className="flex flex-col">
                {PROGRESS_CHECKS.map((c) => (
                  <PlainRow key={c.id} name={c.t}>
                    <Switch aria-label={c.t} defaultChecked />
                  </PlainRow>
                ))}
                <button
                  type="button"
                  onClick={() => setToast("Say it in your own words")}
                  className="flex min-h-12 items-center gap-2 text-left text-[15px] font-medium text-muted-foreground"
                >
                  <PlusIcon aria-hidden className="size-4" />
                  Add a check
                </button>
              </div>
            </PageSheet>
          )}
          {sheet === "sources" && (
            <SourcesSheet onOpen={setSheet} onSay={setToast} onClose={close} />
          )}
          {sheet === "github" && <GitHubSheet slow={begin.slow} onSay={setToast} onClose={close} />}
          {sheet === "linear" && <LinearSheet onSay={setToast} onClose={close} />}
          {sheet === "merge" && <MergeSheet auto={auto} onAuto={setAuto} onClose={close} />}
          {sheet === "sprint" && (
            <SprintSheet
              on={sprint}
              onSwitch={() => setSprint(!sprint)}
              onSay={setToast}
              onClose={close}
            />
          )}
          {found && (
            <PageSheet
              title={found.t}
              sub={`In ${found.sub}`}
              onClose={() => setFix("")}
              foot={
                <>
                  <PillButton
                    size={48}
                    className="flex-1 text-base"
                    onClick={() => answer("Skipped")}
                  >
                    Skip
                  </PillButton>
                  <PillButton
                    dark
                    size={48}
                    className="flex-[2] text-base"
                    onClick={() => answer("Its pull request is on the board")}
                  >
                    Open a pull request
                  </PillButton>
                </>
              }
            >
              <FixBody id={found.id} />
            </PageSheet>
          )}
          {toast && <Toast>{toast}</Toast>}
        </>
      }
    >
      {content}
    </PageFrame>
  )
}

/** One quiet line over the tasks, for what is true of all of them. */
function Strip({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-16 items-center gap-3 rounded-3xl bg-muted/70 py-3 pr-3 pl-5">
      {children}
    </div>
  )
}

/** How far this sprint is: what's done, then what's at work, over all it holds. */
function SprintStrip({ tasks, onOpen }: { tasks: Task[]; onOpen: () => void }) {
  const inIt = tasks.filter((t) => t.lane !== "backlog")
  const done = inIt.filter((t) => t.lane === "done").length
  const going = inIt.filter((t) => t.lane === "progress" || t.lane === "review").length
  const part = (n: number) => ({ width: `${(100 * n) / Math.max(inIt.length, 1)}%` })
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full flex-col gap-3 rounded-3xl bg-muted/70 px-5 py-4 text-left hover:bg-accent"
    >
      <span className="flex w-full items-baseline gap-2">
        <span className="font-semibold">Dec 15 to 28</span>
        <span className="text-[13px] text-muted-foreground">3 days left</span>
        <span className="ml-auto text-[13px] text-muted-foreground tabular-nums">
          {done} of {inIt.length} done
        </span>
      </span>
      <span aria-hidden className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-border">
        <span className="bg-merged" style={part(done)} />
        <span className={GREEN_FILL} style={part(going)} />
      </span>
    </button>
  )
}

/**
 * The project's chat: what you asked for, and the tasks it became, each as it stands now. The same
 * pane sits beside the board and rises as a sheet on a phone, with the box at its foot.
 */
function ProjectChat({
  tasks,
  onOpen,
  onSend,
  onClose,
}: {
  tasks: Task[]
  onOpen: (id: string) => void
  onSend: (text: string) => void
  onClose: () => void
}) {
  const phone = useDevice() === "phone"
  const [said, setSaid] = useState("")
  const sent = tasks.filter((t) => t.id.startsWith("sent"))
  const words = useRef<HTMLDivElement>(null)
  // A chat opens on its latest words, and stays there as you add to it.
  useLayoutEffect(() => {
    if (words.current) words.current.scrollTop = words.current.scrollHeight
  }, [said, sent.length])
  const lines = (made: Task[]) => (
    <RowCard>
      {made.map((t) => (
        <TaskLineRow key={t.id} task={t} onOpen={() => onOpen(t.id)} />
      ))}
    </RowCard>
  )
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className={cn("shrink-0", phone ? "px-4 pt-3" : "px-3 pt-5")}>
        <SheetHead title="Chat" sub="What you ask for becomes tasks" onClose={onClose} />
      </div>
      <div
        ref={words}
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 pt-4 pb-4"
      >
        <MyBubble
          botName="Hermes"
          text="People should be able to use Gots offline. What they write waits, and sends itself when they’re back."
        />
        <BotText text="I made 4 tasks." />
        {lines(tasks.filter((t) => NEW.includes(t.id)))}
        <BotText text="Should photos wait offline too?" />
        {said ? (
          <MyBubble botName="Hermes" text={said} />
        ) : (
          <div className="flex flex-wrap gap-2">
            {["Text only", "Photos too"].map((o) => (
              <PillButton key={o} size={44} onClick={() => setSaid(o)}>
                {o}
              </PillButton>
            ))}
          </div>
        )}
        {sent.map((t) => (
          <div key={t.id} className="flex flex-col gap-4">
            <MyBubble botName="Hermes" text={t.title} />
            <BotText text="I made a task." />
            {lines([t])}
          </div>
        ))}
      </div>
      <ProjectBox onSend={onSend} className={phone ? "shrink-0" : "shrink-0 px-3 pb-5"} />
    </div>
  )
}
