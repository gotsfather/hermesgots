/**
 * A project, kept quiet: its tasks as lines, one box to ask for more, and everything else a tap
 * away. The three ways it can open (by state, as a board, or what needs you first) are one choice
 * to make; they draw the same tasks with the same marks.
 */
import { EllipsisIcon, KanbanIcon, ListIcon, PlusIcon } from "lucide-react"
import { useState, type ReactNode } from "react"

import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"
import { BOTS } from "./bots"
import { BotText, MyBubble } from "./chat-parts"
import { BackButton, PageFrame, PageSheet, PillButton } from "./page-frame"
import { Toast } from "./hub"
import { ProjectBox } from "./project-board-chat"
import {
  GOTS_PROJECT,
  MONTHS,
  PROGRESS_CHECKS,
  REVIEW_CHECKS,
  SCORES,
  TASKS,
  boxLabel,
  gradeInk,
  laneOf,
  whoName,
  type LaneId,
  type Task,
} from "./project-board-data"
import { WhoFace } from "./project-board-parts"
import {
  GroupLabel,
  PlainRow,
  PrIcon,
  QuietCard,
  QuietChecks,
  StateMark,
  TaskLineRow,
  TrendFigure,
  WordTabs,
} from "./project-tasks-parts"
import { useDevice } from "./responsive"

type Tab = "tasks" | "chat" | "health"
type Look = "list" | "board" | "you"

interface Begin {
  tab?: Tab
  look?: Look
  task?: string
  checks?: boolean
  sheet?: "options" | "lane"
  made?: boolean
}

const BEGIN = {
  list: {},
  board: { look: "board" },
  you: { look: "you" },
  made: { made: true },
  chat: { tab: "chat" },
  task: { task: "keep" },
  checks: { task: "keep", checks: true },
  ready: { task: "read" },
  options: { sheet: "options" },
  lane: { sheet: "lane" },
  health: { tab: "health" },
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

export function ProjectTasksScreen({ start = "list" }: { start?: ProjectTasksStart }) {
  const begin: Begin = BEGIN[start]
  const phone = useDevice() === "phone"
  const [tab, setTab] = useState<Tab>(begin.tab ?? "tasks")
  const [look, setLook] = useState<Look>(begin.look ?? "list")
  const [open, setOpen] = useState(begin.task ?? "")
  const [sheet, setSheet] = useState(begin.sheet ?? "")
  const [made, setMade] = useState(begin.made ? 4 : 0)
  const [tasks, setTasks] = useState(begin.made ? JUST_MADE : TASKS)
  const [shown, setShown] = useState<LaneId[]>([])
  const [all, setAll] = useState(false)
  const [toast, setToast] = useState("")
  const [paused, setPaused] = useState(false)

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
  const folded = (id: LaneId) => {
    const isOpen = shown.includes(id)
    return (
      <section key={id} aria-label={laneOf(id).name}>
        <GroupLabel
          lane={id}
          name={laneOf(id).name}
          count={inLane(id).length}
          folded={!isOpen}
          onFold={() => setShown(isOpen ? shown.filter((s) => s !== id) : [...shown, id])}
        />
        {isOpen && inLane(id).map(row)}
      </section>
    )
  }

  /* ---------- Three ways to open ---------- */

  // A line's ground reaches past the column, so its words stand on the same edge as the box.
  const edge = phone ? "-mx-2" : "-mx-3"

  const list = (
    <div className={cn("flex flex-col gap-4", edge)}>
      {OPEN_LANES.filter((id) => inLane(id).length).map((id) => (
        <section key={id} aria-label={laneOf(id).name}>
          <GroupLabel name={laneOf(id).name} count={inLane(id).length} />
          {inLane(id).map(row)}
        </section>
      ))}
      <div>{FOLDED_LANES.map(folded)}</div>
    </div>
  )

  const board = (
    <div
      className={cn(
        "flex gap-6",
        phone &&
          "-mx-4 snap-x snap-mandatory scroll-px-4 [scrollbar-width:none] gap-4 overflow-x-auto px-4 pb-2",
      )}
    >
      {[...OPEN_LANES].reverse().map((id) => (
        <section
          key={id}
          aria-label={laneOf(id).name}
          className={cn(
            "flex min-w-0 flex-col gap-2",
            phone ? "w-[82%] shrink-0 snap-start" : "flex-1",
          )}
        >
          <h2 className="flex h-9 items-center gap-2 px-1 text-[13px]">
            <StateMark lane={id} size={16} />
            {laneOf(id).name}
            <span className="text-muted-foreground tabular-nums">{inLane(id).length}</span>
          </h2>
          {inLane(id).map((t) => (
            <QuietCard key={t.id} task={t} onOpen={() => setOpen(t.id)} />
          ))}
        </section>
      ))}
      {!phone && (
        <section aria-label="Folded lanes" className="flex w-32 shrink-0 flex-col">
          {FOLDED_LANES.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setLook("list")}
              className="flex h-9 items-center gap-2 rounded-lg px-1 text-[13px] text-muted-foreground hover:bg-muted/60"
            >
              <StateMark lane={id} size={16} />
              {laneOf(id).name}
              <span className="tabular-nums">{inLane(id).length}</span>
            </button>
          ))}
        </section>
      )}
    </div>
  )

  const moving = tasks.filter((t) => t.spin)
  const rest = tasks.filter((t) => !["review", "progress"].includes(t.lane))
  const you = (
    <div className={cn("flex flex-col gap-7", edge)}>
      <section aria-label="Needs you" className="flex flex-col gap-6 px-3 pt-2">
        <Waiting
          task="Keep sync from stalling"
          who="scout"
          q="Old phones still send the first sync format. Keep it?"
          options={["Drop it", "Keep both"]}
          onOpen={() => setOpen("sync")}
        />
        <Waiting
          task="Read threads without a connection"
          who="hermes"
          q="Finished, and every check passed."
          options={["Approve", "Look first"]}
          onOpen={() => setOpen("read")}
        />
      </section>
      <section aria-label="Working">
        <GroupLabel name="Working" count={moving.length} />
        {moving.map(row)}
      </section>
      <section aria-label="Everything else">
        <GroupLabel
          name="Everything else"
          count={rest.length}
          folded={!all}
          onFold={() => setAll(!all)}
        />
        {all && rest.map(row)}
      </section>
    </div>
  )

  /* ---------- The page ---------- */

  const tabs = (
    <WordTabs
      label="Project"
      value={tab}
      onChange={setTab}
      items={[
        { id: "tasks", name: "Tasks" },
        { id: "chat", name: "Chat" },
        { id: "health", name: "Health" },
      ]}
    />
  )
  const icon =
    "inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-accent"
  const more = (
    <button
      type="button"
      aria-label="View and project settings"
      onClick={() => setSheet("options")}
      className={icon}
    >
      <EllipsisIcon aria-hidden className="size-5" />
    </button>
  )
  const name = (
    <h1 className="min-w-0 truncate text-[17px] font-semibold">
      {GOTS_PROJECT.name}
      {paused && <span className="font-normal text-muted-foreground"> · Paused</span>}
    </h1>
  )
  const head = phone ? (
    <header>
      <div className="flex min-h-14 items-center gap-1">
        <span className="-ml-2.5">
          <BackButton to="Projects" />
        </span>
        {name}
        <span className="-mr-2.5 ml-auto">{more}</span>
      </div>
      <div className="px-1">{tabs}</div>
    </header>
  ) : (
    <header className="flex min-h-14 items-center gap-1">
      <BackButton to="Projects" />
      {name}
      <span className="ml-8">{tabs}</span>
      <span className="ml-auto flex">
        {tab === "tasks" && (
          <button
            type="button"
            aria-label={look === "board" ? "Show as a list" : "Show as a board"}
            onClick={() => setLook(look === "board" ? "list" : "board")}
            className={icon}
          >
            {look === "board" ? (
              <ListIcon aria-hidden className="size-5" />
            ) : (
              <KanbanIcon aria-hidden className="size-5" />
            )}
          </button>
        )}
        {more}
      </span>
    </header>
  )
  // Lines read best in a column; the board takes the width.
  const column = !phone && !(tab === "tasks" && look === "board")
  let content: ReactNode = (
    <div className={cn("flex flex-col gap-3", phone ? "px-4 pt-1 pb-6" : "px-6 pt-4 pb-8")}>
      {head}
      <div
        className={cn(column && "mx-auto w-full max-w-[720px] pt-4", !column && !phone && "pt-3")}
      >
        {tab === "tasks" && (look === "list" ? list : look === "board" ? board : you)}
        {tab === "chat" && <Talk onOpen={setOpen} />}
        {tab === "health" && <Health />}
      </div>
    </div>
  )
  let foot: ReactNode = tab !== "health" && (
    <>
      {made > 0 && (
        <p
          role="status"
          className={cn(
            "pointer-events-auto mx-auto flex h-10 max-w-[720px] items-center text-[13px] text-muted-foreground",
            phone && "px-6",
          )}
        >
          Hermes made {made} {made === 1 ? "task" : "tasks"}
          <button
            type="button"
            onClick={undo}
            className="ml-auto h-11 px-1 font-semibold text-foreground"
          >
            Undo
          </button>
        </p>
      )}
      <ProjectBox onSend={send} />
    </>
  )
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
    foot = (
      <>
        {task.id === "read" && (
          <div
            className={cn("pointer-events-auto mx-auto flex max-w-[720px] gap-2", phone && "px-3")}
          >
            <PillButton size={48} dark className="flex-1" onClick={() => setToast("Merged")}>
              Approve
            </PillButton>
            <PillButton size={48} className="flex-1" onClick={() => setToast("Sent back")}>
              Send back
            </PillButton>
          </div>
        )}
        <ProjectBox label={boxLabel(task)} onSend={() => setToast("Sent")} />
      </>
    )
  }

  const close = () => setSheet("")
  return (
    <PageFrame
      current="projects"
      bot={BOTS[0]}
      foot={foot}
      over={
        <>
          {sheet === "options" && (
            <PageSheet title="View" onClose={close}>
              <div role="radiogroup" aria-label="Show tasks as" className="flex flex-col">
                {(
                  [
                    ["list", "List by state"],
                    ["board", "Board"],
                    ["you", "What needs you first"],
                  ] as const
                ).map(([id, words]) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={look === id}
                    onClick={() => {
                      setLook(id)
                      setTab("tasks")
                      close()
                    }}
                    className="flex min-h-12 items-center text-left text-[15px]"
                  >
                    {words}
                    {look === id && (
                      <span aria-hidden className="ml-auto size-2 rounded-full bg-foreground" />
                    )}
                  </button>
                ))}
              </div>
              <div className="flex flex-col border-t border-border pt-3">
                <PlainRow name="Lane checks" onClick={() => setSheet("lane")}>
                  4
                </PlainRow>
                <PlainRow name="Tasks come from" onClick={() => setToast("Opens the sources")}>
                  Chat, GitHub
                </PlainRow>
                <PlainRow name="Merging" onClick={() => setToast("Opens the merge rules")}>
                  You approve
                </PlainRow>
                <PlainRow name="Pause new work">
                  <Switch
                    aria-label="Pause new work"
                    checked={paused}
                    onCheckedChange={setPaused}
                  />
                </PlainRow>
              </div>
            </PageSheet>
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
                  className="flex min-h-12 items-center gap-2 text-left text-[15px] text-muted-foreground"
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

/** Something only you can settle, with its answers right there. */
function Waiting({
  task,
  who,
  q,
  options,
  onOpen,
}: {
  task: string
  who: "hermes" | "scout"
  q: string
  options: string[]
  onOpen: () => void
}) {
  const [said, setSaid] = useState("")
  return (
    <div className="flex gap-3">
      <span className="pt-0.5">
        <WhoFace id={who} size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpen}
          className="block text-left text-[15px] font-semibold"
        >
          {task}
        </button>
        <p className="text-[15px] text-pretty text-muted-foreground">{said ? `You: ${said}` : q}</p>
        {!said && (
          <div className="flex flex-wrap gap-2 pt-3">
            {options.map((o, i) => (
              <PillButton key={o} size={44} dark={i === 0} onClick={() => setSaid(o)}>
                {o}
              </PillButton>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

/** The project's chat: what you asked for, and the lines it became. */
function Talk({ onOpen }: { onOpen: (id: string) => void }) {
  const [said, setSaid] = useState("")
  return (
    <div className="mx-auto flex max-w-[720px] flex-col gap-4 pt-3">
      <MyBubble
        botName="Hermes"
        text="People should be able to use Gots offline. What they write waits, and sends itself when they’re back."
      />
      <BotText text="I made 4 tasks and started on the first." />
      <div className="-mx-3">
        {JUST_MADE.filter((t) => NEW.includes(t.id)).map((t) => (
          <TaskLineRow
            key={t.id}
            task={t.id === "keep" ? { ...t, lane: "progress" } : t}
            onOpen={() => onOpen(t.id)}
          />
        ))}
      </div>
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
    </div>
  )
}

/** A task on its own page: its title, three facts, its checks folded to a count, and the talk. */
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
  const fact = "inline-flex min-h-11 items-center gap-2 text-[15px] whitespace-nowrap"
  const review = t.lane === "review"
  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-[768px] flex-col gap-3 pb-6",
        phone ? "px-5 pt-1" : "px-6 pt-4",
      )}
    >
      <div className="-mx-2.5 flex min-h-14 items-center">
        <BackButton to="Gots app" onClick={onClose} />
        <span className="text-[13px] text-muted-foreground tabular-nums">{t.no}</span>
        <button
          type="button"
          aria-label="Task options"
          onClick={() => onSay("Assign, link, copy or delete")}
          className="ml-auto inline-flex size-11 items-center justify-center rounded-full hover:bg-accent"
        >
          <EllipsisIcon aria-hidden className="size-5" />
        </button>
      </div>
      <h1 className="text-2xl leading-tight font-semibold tracking-tight text-balance">
        {t.title}
      </h1>
      <div className="flex flex-wrap gap-x-6">
        <button type="button" onClick={() => onSay("Moves it to another lane")} className={fact}>
          <StateMark lane={t.lane} gate={t.gate} />
          {laneOf(t.lane).name}
        </button>
        <button type="button" onClick={() => onSay("Hands it to someone else")} className={fact}>
          <WhoFace id={t.who} size={20} />
          {whoName(t.who)}
        </button>
        {t.pr && (
          <button type="button" onClick={() => onSay("Opens it on GitHub")} className={fact}>
            <PrIcon pr={t.pr} number />
          </button>
        )}
      </div>
      {t.gate && (
        <QuietChecks
          checks={review ? REVIEW_CHECKS : PROGRESS_CHECKS}
          state={review ? { second: true, comments: true } : { asked: true, tests: true }}
          notes={review ? undefined : { ci: "3 of 8 still running" }}
          open={open}
          onOpen={() => setOpen(!open)}
        />
      )}
      <div className="flex flex-col gap-4 border-t border-border pt-5">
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
        {t.spin && <p className="text-[13px] text-muted-foreground">{t.line}…</p>}
      </div>
    </div>
  )
}

/** How well the bots do here: one grade, what lowers it, and four numbers over time. */
function Health() {
  const phone = useDevice() === "phone"
  return (
    <div className="flex flex-col gap-9 px-1 pt-3">
      <section aria-label="Grade" className="flex flex-col gap-5">
        <div className="flex items-end gap-4">
          <span
            className={cn("text-7xl leading-[0.8] font-semibold", gradeInk(GOTS_PROJECT.grade))}
          >
            {GOTS_PROJECT.grade}
          </span>
          <p className="text-[15px] leading-snug">
            82 of 100
            <span className="block text-muted-foreground">Up 5 since November</span>
          </p>
        </div>
        <button
          type="button"
          className="flex min-h-12 items-center gap-2 rounded-xl bg-muted/60 px-4 text-left text-[15px] hover:bg-muted"
        >
          3 fixes would lift it
          <span className="ml-auto font-semibold">See them</span>
        </button>
        <ul className={cn("grid", phone ? "grid-cols-1" : "grid-cols-2 gap-x-12")}>
          {SCORES.map((s) => (
            <li key={s.id} className="flex min-h-10 items-center text-[15px]">
              {s.name}
              <span
                className={cn(
                  "ml-auto tabular-nums",
                  s.v < 80 ? "font-semibold text-warning-ink" : "text-muted-foreground",
                )}
              >
                {s.v}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <div className={cn("grid gap-x-10 gap-y-8", phone ? "grid-cols-2 gap-x-6" : "grid-cols-4")}>
        <TrendFigure
          name="Cost per merged PR"
          value="$4.20"
          was="was $8.40"
          values={[8.4, 8.3, 6.2, 4.2]}
          labels={MONTHS}
        />
        <TrendFigure
          name="Your replies per PR"
          value="1.4"
          was="was 4.1"
          values={[4.1, 3.2, 2.1, 1.4]}
          labels={MONTHS}
        />
        <TrendFigure
          name="Merged a week"
          value="14"
          was="was 6"
          values={[6, 8, 11, 14]}
          labels={MONTHS}
        />
        <TrendFigure
          name="Reverted"
          value="3%"
          was="was 12%"
          values={[12, 9, 5, 3]}
          labels={MONTHS}
        />
      </div>
    </div>
  )
}
