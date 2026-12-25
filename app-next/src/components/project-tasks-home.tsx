/**
 * Every project on one page: first what waits on you, wherever it is, then the projects, each with
 * who is at work in it and how good that work is.
 */
import { PlusIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { botById } from "./bots"
import { CoinFace } from "./coin-face"
import { HeadAction, PageTitle } from "./page-frame"
import {
  BOARD_PROJECTS,
  OTHER_TASKS,
  TASKS,
  gradeInk,
  type BoardProject,
} from "./project-tasks-data"
import { RowCard, TaskLineRow } from "./project-tasks-parts"
import { useDevice } from "./responsive"
import { LeadParts, LetterCoin } from "./work-marks"

/** How a project stands, in one line: what waits on you, then what is at work. */
function standing(p: BoardProject) {
  const needs = p.needs > 0 && {
    t: `${p.needs} ${p.needs === 1 ? "needs" : "need"} you`,
    tone: "info" as const,
  }
  const working = p.working > 0 && { t: `${p.working} working`, tone: "green" as const }
  if (needs && working) return [needs, { t: ", " }, working]
  return needs ? [needs] : working ? [working] : [{ t: "Nothing running" }]
}

function ProjectTile({ project: p, onOpen }: { project: BoardProject; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "flex w-full items-center gap-3 rounded-3xl bg-card p-4 text-left hover:bg-accent",
        p.needs ? "ring-[1.5px] ring-info/40" : "ring-1 ring-border",
      )}
    >
      <LetterCoin hue={p.hue} lobes={p.lobes} phase={p.phase} letter={p.name[0]} size={48} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-lg leading-tight font-semibold">{p.name}</span>
        <span className="truncate text-[13px] text-muted-foreground">
          <LeadParts parts={standing(p)} />
        </span>
      </span>
      <span className="flex shrink-0 -space-x-1.5">
        {p.who.map((id) => (
          <CoinFace key={id} coin={botById(id)} size={26} cue={false} />
        ))}
      </span>
      <span
        role="img"
        aria-label={`Graded ${p.grade}`}
        className={cn("w-7 shrink-0 text-center text-[26px] font-semibold", gradeInk(p.grade))}
      >
        {p.grade}
      </span>
    </button>
  )
}

export function ProjectTasksHome({
  onOpen,
  onTask,
  onSay,
}: {
  /** Opens the project whose tasks are drawn. */
  onOpen: () => void
  onTask: (id: string) => void
  onSay: (words: string) => void
}) {
  const phone = useDevice() === "phone"
  const waiting = BOARD_PROJECTS.flatMap((p) =>
    (p.id === "gots" ? TASKS : (OTHER_TASKS[p.id] ?? []))
      .filter((t) => t.needs)
      .map((t) => ({ mine: p.id === "gots", task: { ...t, line: `${p.name} · ${t.line}` } })),
  )
  return (
    <div className={cn("flex flex-col gap-6", phone ? "px-4 pt-1 pb-6" : "px-7 pt-4 pb-8")}>
      <header className={cn("flex min-h-14 items-center gap-3", phone && "pt-1")}>
        <PageTitle title="Projects" className="flex-1" />
        <HeadAction icon={PlusIcon} onClick={() => onSay("Starts a project")}>
          New project
        </HeadAction>
      </header>
      <section aria-label="Needs you" className="flex flex-col gap-2.5">
        <h2 className="px-4 font-semibold text-info-ink">Needs you</h2>
        <RowCard>
          {waiting.map(({ mine, task }) => (
            <TaskLineRow
              key={task.id}
              task={task}
              onOpen={() => (mine ? onTask(task.id) : onSay("Opens the task"))}
            />
          ))}
        </RowCard>
      </section>
      <section aria-label="All projects" className="flex flex-col gap-2.5">
        <h2 className="px-4 font-semibold">All projects</h2>
        <div className="grid gap-2.5 @xl:grid-cols-2 @5xl:grid-cols-3">
          {BOARD_PROJECTS.map((p) => (
            <ProjectTile
              key={p.id}
              project={p}
              onOpen={p.id === "gots" ? onOpen : () => onSay(`Opens ${p.name}`)}
            />
          ))}
        </div>
      </section>
    </div>
  )
}
