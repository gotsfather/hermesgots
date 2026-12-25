/**
 * The few marks a project's tasks are drawn with. A task is one line: a mark that says its state,
 * its title, and who has it. Colour is kept for the state mark and for what waits on you.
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
import { WhoFace } from "./project-board-parts"
import type { LaneCheck, LaneId, Task, TaskPr } from "./project-board-data"
import { useDevice } from "./responsive"

/** A state as a circle that fills: dashed, empty, part full by the checks it has met, then ticked. */
export function StateMark({
  lane,
  gate,
  size = 18,
}: {
  lane: LaneId
  gate?: [number, number]
  size?: number
}) {
  if (lane === "done")
    return (
      <span
        aria-hidden
        className="inline-flex shrink-0 items-center justify-center rounded-full bg-muted-foreground/60 text-background"
        style={{ width: size, height: size }}
      >
        <CheckIcon strokeWidth={3.5} style={{ width: size * 0.62, height: size * 0.62 }} />
      </span>
    )
  const full = lane === "review" ? 0.75 : lane === "progress" ? (gate ? gate[0] / gate[1] : 0.5) : 0
  const round = 2 * Math.PI * 2.5
  return (
    <svg
      aria-hidden
      viewBox="0 0 18 18"
      width={size}
      height={size}
      className={cn(
        "shrink-0",
        lane === "review"
          ? "text-success"
          : lane === "progress"
            ? "text-warning"
            : "text-muted-foreground/70",
      )}
    >
      <circle
        cx={9}
        cy={9}
        r={7.5}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeDasharray={lane === "backlog" ? "2.4 2.31" : undefined}
      />
      {full > 0 && (
        <circle
          cx={9}
          cy={9}
          r={2.5}
          fill="none"
          stroke="currentColor"
          strokeWidth={5}
          strokeDasharray={`${full * round} ${round}`}
          transform="rotate(-90 9 9)"
        />
      )}
    </svg>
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

/** One task, one line. Only what waits on you gets a second one. */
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
        "flex w-full items-center gap-3 rounded-xl px-3 text-left hover:bg-muted/60",
        wide ? "min-h-11" : cn("min-h-12", t.needs && "py-2"),
      )}
    >
      <StateMark lane={t.lane} gate={t.gate} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px]">{t.title}</span>
        {!wide && t.needs && <span className="block text-[13px] text-info-ink">{t.line}</span>}
      </span>
      {wide && (t.needs || t.spin) && (
        <span
          className={cn(
            "shrink-0 text-[13px]",
            t.needs ? "text-info-ink" : "text-muted-foreground",
          )}
        >
          {t.line}
        </span>
      )}
      {fresh && <span className="shrink-0 text-[13px] text-muted-foreground">New</span>}
      {t.pr && (
        <span className={cn("flex", wide && "w-16")}>
          <PrIcon pr={t.pr} number={wide} />
        </span>
      )}
      {wide && !t.pr && <span className="w-16" />}
      <WhoFace id={t.who} size={20} />
    </button>
  )
}

/** The name over some rows, or the whole of a group that is folded away. */
export function GroupLabel({
  lane,
  name,
  count,
  folded,
  onFold,
}: {
  /** Draws the state's own mark, where the name stands without rows under it. */
  lane?: LaneId
  name: string
  count: number
  folded?: boolean
  onFold?: () => void
}) {
  const words = (
    <>
      {folded && lane && <StateMark lane={lane} />}
      <span>{name}</span>
      <span className="tabular-nums opacity-70">{count}</span>
      {folded !== undefined && (
        <ChevronRightIcon
          aria-hidden
          className={cn("ml-auto size-4 transition-transform", !folded && "rotate-90")}
        />
      )}
    </>
  )
  const look = "flex w-full items-center gap-2 px-3 text-[13px] text-muted-foreground"
  return onFold ? (
    <h2>
      <button
        type="button"
        aria-expanded={!folded}
        onClick={onFold}
        className={cn(look, "min-h-11 rounded-xl hover:bg-muted/60", folded && "gap-3 text-[15px]")}
      >
        {words}
      </button>
    </h2>
  ) : (
    <h2 className={cn(look, "h-9")}>{words}</h2>
  )
}

/** A task on the board: its title and its owner, and a second line only if it needs one. */
export function QuietCard({ task: t, onOpen }: { task: Task; onOpen?: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full flex-col gap-2.5 rounded-xl bg-muted/50 p-3.5 text-left hover:bg-muted"
    >
      <span className="flex w-full items-start gap-3">
        <span className="min-w-0 flex-1 text-[15px] leading-snug text-pretty">{t.title}</span>
        <WhoFace id={t.who} size={20} />
      </span>
      {(t.needs || t.pr) && (
        <span className="flex w-full items-center gap-3 text-[13px]">
          {t.pr && <PrIcon pr={t.pr} number />}
          {t.needs && <span className={cn("text-info-ink", t.pr && "ml-auto")}>{t.line}</span>}
        </span>
      )}
    </button>
  )
}

/** Words for tabs: the one you're on is dark, the rest are not. */
export function WordTabs<T extends string>({
  label,
  value,
  items,
  onChange,
}: {
  label: string
  value: T
  items: { id: T; name: string }[]
  onChange: (id: T) => void
}) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-5">
      {items.map((i) => (
        <button
          key={i.id}
          type="button"
          role="tab"
          aria-selected={i.id === value}
          onClick={() => onChange(i.id)}
          className={cn(
            "h-11 text-[15px] whitespace-nowrap",
            i.id === value
              ? "font-semibold"
              : "font-medium text-muted-foreground hover:text-foreground",
          )}
        >
          {i.name}
        </button>
      ))}
    </div>
  )
}

/** What a task has to pass, folded to its count until you ask. */
export function QuietChecks({
  checks,
  state,
  notes = {},
  open,
  onOpen,
}: {
  checks: LaneCheck[]
  state: Record<string, boolean | undefined>
  notes?: Record<string, string>
  open: boolean
  onOpen: () => void
}) {
  const met = checks.filter((c) => state[c.id]).length
  return (
    <section aria-label="Checks" className="flex flex-col">
      <button
        type="button"
        aria-expanded={open}
        onClick={onOpen}
        className="flex min-h-11 items-center gap-2 text-left text-[15px]"
      >
        {met} of {checks.length} checks met
        <ChevronRightIcon
          aria-hidden
          className={cn("size-4 text-muted-foreground transition-transform", open && "rotate-90")}
        />
      </button>
      {open && (
        <ul className="flex flex-col gap-3 pt-1 pb-2">
          {checks.map((c) => (
            <li key={c.id} className="flex items-start gap-3 text-[15px]">
              <span className="inline-flex h-[1.5em] w-4 shrink-0 items-center">
                {state[c.id] ? (
                  <CheckIcon aria-label="Met" className="size-4 text-success-ink" />
                ) : state[c.id] === false ? (
                  <XIcon aria-label="Not met" className="size-4 text-destructive-ink" />
                ) : (
                  <span
                    aria-label="Not yet"
                    role="img"
                    className="mx-auto size-1.5 rounded-full bg-muted-foreground/60"
                  />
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

/** A number and where it came from, over one thin line. */
export function TrendFigure({
  name,
  value,
  was,
  values,
  labels,
}: {
  name: string
  value: string
  was: string
  values: number[]
  labels: string[]
}) {
  const top = Math.max(...values) * 1.15
  const points = values.map((v, i) => [(i / (values.length - 1)) * 100, 100 - (v / top) * 100])
  const line = points.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ")
  const [endX, endY] = points[points.length - 1]
  return (
    <section aria-label={name} className="flex min-w-0 flex-col gap-1">
      <h3 className="text-[13px] text-muted-foreground">{name}</h3>
      <p className="flex items-baseline gap-2">
        <span className="text-2xl font-semibold tracking-tight tabular-nums">{value}</span>
        <span className="text-[13px] text-muted-foreground">{was}</span>
      </p>
      <div className="relative mt-2 mr-1 h-16">
        <svg
          role="img"
          aria-label={labels.map((l, i) => `${l} ${values[i]}`).join(", ")}
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 size-full overflow-visible"
        >
          <path d={`${line} L100 100 L0 100 Z`} className="fill-foreground/5" />
          <path
            d={line}
            fill="none"
            className="stroke-foreground/70"
            strokeWidth={1.75}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <span
          aria-hidden
          className="absolute size-2 -translate-1/2 rounded-full bg-foreground ring-2 ring-background"
          style={{ left: `${endX}%`, top: `${endY}%` }}
        />
      </div>
      <p aria-hidden className="flex justify-between text-[11px] text-muted-foreground">
        <span>{labels[0]}</span>
        <span>{labels[labels.length - 1]}</span>
      </p>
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
