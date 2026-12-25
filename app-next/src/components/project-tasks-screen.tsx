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
} from "lucide-react"
import { useLayoutEffect, useRef, useState, type ReactNode } from "react"

import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"
import { BOTS, botById } from "./bots"
import { BotText, MyBubble } from "./chat-parts"
import { WorkAside } from "./code-parts"
import { FloatButton } from "./float-button"
import { Toast } from "./hub"
import { MoreButton, OptionsMenu } from "./options-menu"
import {
  BackButton,
  FootSlot,
  HeadAction,
  PageFrame,
  PageSheet,
  PillButton,
  SectionHead,
} from "./page-frame"
import { ProjectBox } from "./project-board-chat"
import {
  BOARD_LANES,
  GOTS_PROJECT,
  LANE_MARK,
  PROGRESS_CHECKS,
  REVIEW_CHECKS,
  SCORES,
  TASKS,
  boxLabel,
  laneOf,
  type LaneId,
  type Task,
} from "./project-board-data"
import { LaneColumn } from "./project-parts"
import {
  ChecksCard,
  FoldRow,
  PlainRow,
  PrIcon,
  QuietCard,
  RowCard,
  TaskGroup,
  TaskLineRow,
  WeekFigure,
} from "./project-tasks-parts"
import { useDevice } from "./responsive"
import { SheetFrame, SheetHead, SheetRow } from "./sheets"
import { ThreadBar } from "./thread-bar"
import { FlowPill, GREEN_FILL, GREEN_TEXT, LeadParts, LetterCoin } from "./work-marks"

interface Begin {
  /** The project’s chat, open or closed. Left out, it starts open on a desktop alone. */
  chat?: boolean
  health?: boolean
  /** Lanes put away that stand open. */
  shown?: LaneId[]
  task?: string
  checks?: boolean
  sheet?: "options" | "lane"
  made?: boolean
}

const BEGIN = {
  tasks: {},
  backlog: { shown: ["backlog"], chat: false },
  made: { made: true },
  chat: { chat: true },
  closed: { chat: false },
  task: { task: "keep" },
  checks: { task: "keep", checks: true },
  ready: { task: "read" },
  options: { sheet: "options" },
  lane: { sheet: "lane" },
  health: { health: true },
} satisfies Record<string, Begin>

export type ProjectTasksStart = keyof typeof BEGIN

const NEW = ["keep", "order", "waiting", "read"]
/** The moment the chat made them: four fresh tasks, none begun. */
const JUST_MADE = [
  ...NEW.flatMap((id) => TASKS.filter((t) => t.id === id)).map((t): Task => ({
    ...t,
    lane: "todo",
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
  // A desktop has room for the chat beside every lane, so it starts open there.
  const [chatOpen, setChat] = useState(begin.chat)
  const chat = chatOpen ?? device === "desktop"
  const [health, setHealth] = useState(!!begin.health)
  const [open, setOpen] = useState(begin.task ?? "")
  const [sheet, setSheet] = useState(begin.sheet ?? "")
  const [made, setMade] = useState(begin.made ? 4 : 0)
  const [tasks, setTasks] = useState(begin.made ? JUST_MADE : TASKS)
  const [shown, setShown] = useState<LaneId[]>(begin.shown ?? [])
  const [toast, setToast] = useState("")
  const [paused, setPaused] = useState(false)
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
        <BackButton to="Projects" />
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
              paused
                ? [{ t: "Paused" }]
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
  // You ask in the chat. A phone keeps a box at the foot, since its chat covers the list.
  const talking = chat && !task && !health
  const talk = (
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
      {phone ? list : board}
    </div>
  )
  let foot: ReactNode = (phone || made > 0) && (
    <>
      {made > 0 && (
        <p
          role="status"
          className={cn(
            "pointer-events-auto mx-auto flex h-11 w-max items-center gap-1 rounded-full bg-foreground pr-1.5 pl-4 text-sm text-background shadow-lg",
            !phone && "mb-5",
          )}
        >
          Hermes made {made} {made === 1 ? "task" : "tasks"}
          <button type="button" onClick={undo} className="h-11 px-3 font-semibold">
            Undo
          </button>
        </p>
      )}
      {phone && (
        <div data-foot-slot className="flex items-end">
          <FloatButton
            aria-label="Open the chat"
            onClick={() => setChat(true)}
            size={52}
            className="pointer-events-auto mb-6 ml-3 shrink-0"
          >
            <MessagesSquareIcon aria-hidden />
          </FloatButton>
          <ProjectBox onSend={send} className="min-w-0 flex-1 pl-2" />
        </div>
      )}
    </>
  )
  if (health) {
    content = (
      <div className={cn("flex flex-col gap-5", phone ? "px-4 pt-1 pb-6" : "px-7 pt-4 pb-8")}>
        <header className={cn("flex min-h-14 items-center gap-3", phone && "pt-1")}>
          <span className="-mx-1.5">
            <BackButton to={GOTS_PROJECT.name} onClick={() => setHealth(false)} />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg leading-tight font-semibold">Health</h1>
            <p className="truncate text-[13px] text-muted-foreground">{GOTS_PROJECT.name}</p>
          </div>
        </header>
        <div className="mx-auto w-full max-w-[720px]">
          <Health />
        </div>
      </div>
    )
    foot = undefined
  }
  if (task) {
    content = (
      <TaskPage
        key={task.id}
        task={task}
        checks={begin.checks}
        onClose={() => setOpen("")}
        onSay={setToast}
      />
    )
    foot =
      task.id === "read" ? (
        <ReadyCard onSay={setToast} />
      ) : (
        <ProjectBox label={boxLabel(task)} onSend={() => setToast("Sent")} />
      )
  }

  const close = () => setSheet("")
  return (
    <PageFrame
      current="projects"
      bot={BOTS[0]}
      foot={foot}
      aside={
        talking &&
        !phone && (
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
                sub={`${GOTS_PROJECT.grade} at yesterday’s checkup`}
                onClick={() => {
                  close()
                  setHealth(true)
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
                sub="Chat and GitHub"
                onClick={() => setToast("Opens the sources")}
              />
              <SheetRow
                icon={GitMergeIcon}
                title="Merging"
                sub="You approve each one"
                onClick={() => setToast("Opens the merge rules")}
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
          {toast && <Toast>{toast}</Toast>}
        </>
      }
    >
      {content}
    </PageFrame>
  )
}

/** The one step that is yours, in the box's place as every answer the app asks for is. */
function ReadyCard({ onSay }: { onSay: (words: string) => void }) {
  return (
    <FootSlot>
      <section
        aria-label="Ready to merge"
        className="flex flex-col gap-3 rounded-3xl bg-popover p-4 shadow-lg ring-1 ring-border"
      >
        <div>
          <h3 className="font-semibold">Ready to merge</h3>
          <p className="text-sm text-muted-foreground">Approving merges #266.</p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <PillButton size={48} className="text-base" onClick={() => onSay("Sent back")}>
            Send back
          </PillButton>
          <button
            type="button"
            onClick={() => onSay("Merged")}
            className="col-span-2 h-12 rounded-full bg-(--hub) font-semibold whitespace-nowrap text-primary-foreground"
          >
            Approve
          </button>
        </div>
      </section>
    </FootSlot>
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

/** A task on its own page: its title, its state, its checks folded to a ring, and the talk. */
function TaskPage({
  task: t,
  checks,
  onClose,
  onSay,
}: {
  task: Task
  checks?: boolean
  onClose: () => void
  onSay: (words: string) => void
}) {
  const phone = useDevice() === "phone"
  const [open, setOpen] = useState(!!checks)
  const review = t.lane === "review"
  const bot = botById(t.who ?? "hermes")
  return (
    <>
      <div className="sticky top-0 z-10">
        <ThreadBar
          bot={bot}
          title={bot.name}
          line={t.line}
          lineTone={t.needs ? "info" : t.spin ? "green" : "muted"}
          backTo="Gots app"
          onBack={onClose}
          onMenu={() => onSay("Assign, link, copy or delete")}
          phone={phone}
        />
      </div>
      <div className="mx-auto flex w-full max-w-[752px] flex-col gap-4 px-4 pt-3 pb-6">
        <h1 className="text-[26px] leading-[1.15] font-semibold tracking-tight text-balance">
          {t.title}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <FlowPill flow={t.needs ? "needs" : t.spin ? "working" : "todo"}>
            {laneOf(t.lane).name}
          </FlowPill>
          {t.pr && (
            <button
              type="button"
              aria-label={`Open pull request ${t.pr.n} on GitHub`}
              onClick={() => onSay("Opens it on GitHub")}
              className="relative inline-flex h-7 items-center rounded-full bg-muted px-2.5 after:absolute after:-inset-2 hover:bg-accent"
            >
              <PrIcon pr={t.pr} number />
            </button>
          )}
          <span className="px-1 text-[13px] text-muted-foreground tabular-nums">{t.no}</span>
        </div>
        {t.gate && (
          <ChecksCard
            checks={review ? REVIEW_CHECKS : PROGRESS_CHECKS}
            state={review ? { second: true, comments: true } : { asked: true, tests: true }}
            notes={review ? undefined : { ci: "3 of 8 still running" }}
            next={review ? "Your yes is the last one" : "Then it moves to In review"}
            open={open}
            onOpen={() => setOpen(!open)}
          />
        )}
        <div className="flex flex-col gap-4 pt-1">
          {review ? (
            <BotText text="Threads you’ve opened in the last 30 days now read without a connection. Older ones say they need one." />
          ) : t.id === "sync" ? (
            <BotText text="Old phones still send the first sync format. Keeping both adds about 90 lines. Should I drop the old one?" />
          ) : (
            <>
              <MyBubble botName="Hermes" text="Keep unsent messages for 7 days, not forever." />
              <BotText text="Done. After 7 days a message asks if you still want to send it." />
            </>
          )}
        </div>
      </div>
    </>
  )
}

/** Twelve weeks of each number, the latest last. */
const WEEKS = [
  {
    name: "Cost per merged PR",
    value: "$4.20",
    was: "was $8.40",
    weeks: [8.4, 8.6, 8.1, 8.3, 7.6, 7.9, 6.8, 6.2, 5.9, 5.1, 4.6, 4.2],
  },
  {
    name: "Your replies per PR",
    value: "1.4",
    was: "was 4.1",
    weeks: [4.1, 3.8, 3.9, 3.2, 3.3, 2.8, 2.5, 2.1, 2.2, 1.8, 1.5, 1.4],
  },
  {
    name: "Merged a week",
    value: "14",
    was: "was 6",
    weeks: [6, 7, 6, 8, 9, 8, 11, 10, 11, 12, 13, 14],
  },
  {
    name: "Reverted",
    value: "3%",
    was: "was 12%",
    weeks: [12, 11, 12, 9, 10, 8, 6, 5, 5, 4, 4, 3],
  },
]

/** How well the bots do here: one grade, what is behind it, and four numbers over twelve weeks. */
function Health() {
  const phone = useDevice() === "phone"
  return (
    <div className="flex flex-col gap-3">
      <section
        aria-label="Grade"
        className={cn(
          "flex gap-6 rounded-3xl bg-primary/6 p-5 ring-1 ring-primary/20 dark:bg-success/8 dark:ring-success/25",
          phone && "flex-col gap-5",
        )}
      >
        <div className={cn("flex shrink-0 flex-col items-start gap-1", !phone && "w-52")}>
          <span className={cn("text-sm font-semibold", GREEN_TEXT)}>Checkup · Yesterday</span>
          <span className="flex items-baseline gap-3">
            <span className="text-[64px] leading-none font-semibold tracking-tight">
              {GOTS_PROJECT.grade}
            </span>
            <span className="text-[15px] text-muted-foreground">82 of 100, up 5</span>
          </span>
          <PillButton dark size={44} className="mt-3">
            See 3 fixes
          </PillButton>
        </div>
        <ul className="flex min-w-0 flex-1 flex-col justify-center gap-3">
          {SCORES.map((s) => (
            <li key={s.id} className="grid grid-cols-[1fr_38%_1.75rem] items-center gap-3 text-sm">
              <span className="truncate">{s.name}</span>
              <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-foreground/10">
                <span
                  className={cn("block h-full rounded-full", s.v < 80 ? "bg-warning" : GREEN_FILL)}
                  style={{ width: `${s.v}%` }}
                />
              </span>
              <span className="text-right font-medium tabular-nums">{s.v}</span>
            </li>
          ))}
        </ul>
      </section>
      <div className="grid grid-cols-2 gap-3">
        {WEEKS.map((w) => (
          <WeekFigure key={w.name} {...w} />
        ))}
      </div>
    </div>
  )
}
