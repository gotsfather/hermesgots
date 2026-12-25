/**
 * What a project's tasks are drawn with, in the app's own pieces. A task is one line that starts with
 * the face of the bot on it; the ring round the face fills as the task meets its lane's checks, as a
 * coding session's does with its steps, and turns blue when it waits on you.
 */
import {
  CheckIcon,
  ChevronRightIcon,
  GitMergeIcon,
  GitPullRequestDraftIcon,
  GitPullRequestIcon,
  XIcon,
} from "lucide-react"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"
import { botById } from "./bots"
import { CoinFace } from "./coin-face"
import { SectionHead } from "./page-frame"
import { WhoFace } from "./project-board-parts"
import {
  LANE_MARK,
  whoName,
  type LaneCheck,
  type LaneId,
  type Task,
  type TaskPr,
} from "./project-board-data"
import { useDevice } from "./responsive"
import { GREEN_FILL, StepRing } from "./work-marks"

/** Who has a task and how far it is: the bot's face in a ring its met checks fill. */
export function TaskCoin({ task: t }: { task: Task }) {
  const r = 16.5
  const round = 2 * Math.PI * r
  const part = t.needs ? 1 : t.gate ? t.gate[0] / t.gate[1] : 0
  return (
    <span className="relative inline-flex size-9 shrink-0 items-center justify-center">
      {(t.needs || t.gate) && (
        <svg
          aria-hidden
          viewBox="0 0 36 36"
          fill="none"
          strokeWidth={1.75}
          className="absolute inset-0 size-full -rotate-90"
        >
          <circle cx={18} cy={18} r={r} className="stroke-muted" />
          <circle
            cx={18}
            cy={18}
            r={r}
            strokeLinecap="round"
            strokeDasharray={`${part * round} ${round}`}
            className={t.needs ? "stroke-info" : "stroke-primary dark:stroke-success"}
          />
        </svg>
      )}
      {t.who && t.who !== "you" ? (
        <CoinFace
          coin={botById(t.who)}
          state={t.spin ? "busy" : "idle"}
          size={28}
          cue={false}
          label={whoName(t.who)}
        />
      ) : (
        <WhoFace id={t.who} size={26} />
      )}
    </span>
  )
}

/** A task's pull request: a small mark in its state's colour, with its number where there is room. */
export function PrIcon({ pr, number }: { pr: TaskPr; number?: boolean }) {
  const failed = pr.checks === "fail" && pr.state !== "merged"
  const Icon =
    pr.state === "merged"
      ? GitMergeIcon
      : pr.state === "draft"
        ? GitPullRequestDraftIcon
        : GitPullRequestIcon
  return (
    <span
      role="img"
      aria-label={`Pull request ${pr.n}, ${pr.state}${failed ? ", a check failed" : ""}`}
      className="inline-flex shrink-0 items-center gap-1.5 text-[13px] text-muted-foreground tabular-nums"
    >
      <Icon
        aria-hidden
        className={cn("size-4", failed && "text-destructive-ink")}
        strokeWidth={1.75}
      />
      {number && `#${pr.n}`}
    </span>
  )
}

/** One task, one line. Only what waits on you gets a second one on a phone. */
export function TaskLineRow({
  task: t,
  fresh,
  onOpen,
}: {
  task: Task
  /** Just made. */
  fresh?: boolean
  onOpen?: () => void
}) {
  const wide = useDevice() !== "phone"
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "flex min-h-14 w-full items-center gap-3 rounded-[18px] px-2.5 text-left hover:bg-accent",
        t.lane === "done" && "opacity-70",
      )}
    >
      <TaskCoin task={t} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base leading-snug">{t.title}</span>
        {!wide && t.needs && (
          <span className="block text-[13px] leading-snug text-info-ink">{t.line}</span>
        )}
      </span>
      {wide && (t.needs || t.spin) && (
        <span
          className={cn("shrink-0 text-sm", t.needs ? "text-info-ink" : "text-muted-foreground")}
        >
          {t.line}
        </span>
      )}
      {fresh && <span className="shrink-0 text-[13px] text-muted-foreground">New</span>}
      {(t.pr || wide) && (
        <span className={cn("flex shrink-0 pr-1", wide && "w-16")}>
          {t.pr && <PrIcon pr={t.pr} number={wide} />}
        </span>
      )}
    </button>
  )
}

/** Some tasks under their lane's name, in one card. */
export function TaskGroup({
  name,
  lane,
  count,
  children,
}: {
  name: string
  lane: LaneId
  count: number
  children: ReactNode
}) {
  const { dot, tone } = LANE_MARK[lane]
  return (
    <section aria-label={name} className="flex flex-col gap-2.5">
      <SectionHead name={name} count={count} dot={dot} tone={tone} className="px-4" />
      <RowCard>{children}</RowCard>
    </section>
  )
}

/** The card rows stand in. */
export function RowCard({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col rounded-3xl bg-card p-1.5 ring-1 ring-border">{children}</div>
  )
}

/** A group put away: its name and count, and its tasks under it once you open it. */
export function FoldRow({
  name,
  lane,
  count,
  open,
  onOpen,
  children,
}: {
  name: string
  lane: LaneId
  count: number
  open: boolean
  onOpen: () => void
  children: ReactNode
}) {
  return (
    <section aria-label={name}>
      <button
        type="button"
        aria-expanded={open}
        onClick={onOpen}
        className="flex min-h-12 w-full items-center gap-2 rounded-[18px] px-2.5 text-left hover:bg-accent"
      >
        <SectionHead name={name} count={count} dot={LANE_MARK[lane].dot} />
        <ChevronRightIcon
          aria-hidden
          className={cn(
            "mr-1 ml-auto size-4 text-muted-foreground transition-transform motion-reduce:transition-none",
            open && "rotate-90",
          )}
        />
      </button>
      {open && children}
    </section>
  )
}

/** A task on the board: its title and who has it, and a second line only if it needs one. */
export function QuietCard({
  task: t,
  fresh,
  onOpen,
}: {
  task: Task
  /** Just made. */
  fresh?: boolean
  onOpen?: () => void
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "flex w-full flex-col gap-2 rounded-[18px] bg-card p-3 text-left hover:bg-accent",
        t.needs ? "ring-[1.5px] ring-info/40" : "ring-1 ring-border",
      )}
    >
      <span className="flex w-full items-start gap-2.5">
        <span className="min-w-0 flex-1 py-1.5 text-base leading-snug font-medium text-pretty">
          {t.title}
        </span>
        <TaskCoin task={t} />
      </span>
      {(t.needs || t.pr || fresh) && (
        <span className="flex min-h-5 w-full items-center gap-3 text-[13px]">
          {t.pr && <PrIcon pr={t.pr} number />}
          {fresh && <span className="text-muted-foreground">New</span>}
          {t.needs && <span className={cn("text-info-ink", t.pr && "ml-auto")}>{t.line}</span>}
        </span>
      )}
    </button>
  )
}

/** What a task has to pass before it moves on by itself, folded to its ring until you ask. */
export function ChecksCard({
  checks,
  state,
  notes = {},
  next,
  open,
  onOpen,
}: {
  checks: LaneCheck[]
  state: Record<string, boolean | undefined>
  notes?: Record<string, string>
  /** What happens once they are all met. */
  next: string
  open: boolean
  onOpen: () => void
}) {
  const met = checks.filter((c) => state[c.id]).length
  return (
    <section aria-label="Checks" className="rounded-3xl bg-card p-1.5 ring-1 ring-border">
      <button
        type="button"
        aria-expanded={open}
        onClick={onOpen}
        className="flex min-h-14 w-full items-center gap-3 rounded-[18px] px-2.5 py-1.5 text-left hover:bg-accent"
      >
        <StepRing done={met} total={checks.length} size={44} />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Checks</span>
          <span className="block text-sm leading-snug text-muted-foreground">{next}</span>
        </span>
        <ChevronRightIcon
          aria-hidden
          className={cn(
            "mr-1 size-4 text-muted-foreground transition-transform motion-reduce:transition-none",
            open && "rotate-90",
          )}
        />
      </button>
      {open && (
        <ul className="flex flex-col gap-1 px-2.5 pt-1.5 pb-2.5">
          {checks.map((c) => (
            <li key={c.id} className="flex min-h-10 items-center gap-3 text-[15px]">
              <span className="inline-flex w-11 shrink-0 justify-center">
                {state[c.id] ? (
                  <span
                    role="img"
                    aria-label="Met"
                    className={cn(
                      GREEN_FILL,
                      "inline-flex size-6 items-center justify-center rounded-full text-background",
                    )}
                  >
                    <CheckIcon aria-hidden className="size-3.5" strokeWidth={3} />
                  </span>
                ) : state[c.id] === false ? (
                  <span
                    role="img"
                    aria-label="Not met"
                    className="inline-flex size-6 items-center justify-center rounded-full bg-destructive text-background"
                  >
                    <XIcon aria-hidden className="size-3.5" strokeWidth={3} />
                  </span>
                ) : (
                  <span role="img" aria-label="Not yet" className="size-6 rounded-full bg-muted" />
                )}
              </span>
              <span className={cn("min-w-0 flex-1", state[c.id] && "text-muted-foreground")}>
                {c.t}
                {notes[c.id] && (
                  <span className="block text-[13px] text-muted-foreground">{notes[c.id]}</span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** A number and where it came from, over its weeks as the app draws runs: one bar each. */
export function WeekFigure({
  name,
  value,
  was,
  weeks,
}: {
  name: string
  value: string
  was: string
  /** The latest last. */
  weeks: number[]
}) {
  const top = Math.max(...weeks)
  return (
    <section
      aria-label={name}
      className="flex min-w-0 flex-col gap-1 rounded-3xl bg-card p-4 ring-1 ring-border"
    >
      <h3 className="truncate text-[13px] text-muted-foreground">{name}</h3>
      <p className="flex items-baseline gap-2">
        <span className="text-[26px] leading-tight font-semibold tracking-tight tabular-nums">
          {value}
        </span>
        <span className="text-[13px] whitespace-nowrap text-muted-foreground">{was}</span>
      </p>
      <span
        role="img"
        aria-label={`Over ${weeks.length} weeks, from ${weeks[0]} to ${weeks[weeks.length - 1]}`}
        className="mt-2 flex h-12 items-end justify-between gap-[3px]"
      >
        {weeks.map((v, i) => (
          <span
            key={i}
            className={cn(
              "min-h-2 max-w-3 flex-1 rounded-full",
              i === weeks.length - 1 ? GREEN_FILL : "bg-primary/30 dark:bg-success/30",
            )}
            style={{ height: `${(v / top) * 100}%` }}
          />
        ))}
      </span>
    </section>
  )
}

/** A plain setting: its name, then what it is set to. */
export function PlainRow({
  name,
  children,
  onClick,
}: {
  name: string
  children?: ReactNode
  onClick?: () => void
}) {
  const look = "flex min-h-12 w-full items-center gap-3 text-left text-[15px]"
  const end = (
    <span className="ml-auto flex shrink-0 items-center gap-1.5 text-muted-foreground">
      {children}
      {onClick && <ChevronRightIcon aria-hidden className="size-4" />}
    </span>
  )
  return onClick ? (
    <button type="button" onClick={onClick} className={look}>
      <span className="min-w-0">{name}</span>
      {end}
    </button>
  ) : (
    <div className={look}>
      <span className="min-w-0">{name}</span>
      {end}
    </div>
  )
}
