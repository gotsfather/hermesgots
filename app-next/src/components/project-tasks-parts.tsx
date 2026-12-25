/**
 * What a project's tasks are drawn with, in the app's own pieces. A task is one line that starts with
 * the face of the bot on it; the ring round the face fills as the task meets its lane's checks, as a
 * coding session's does with its steps, and turns blue when it waits on you.
 */
import {
  ChevronRightIcon,
  GitMergeIcon,
  GitPullRequestDraftIcon,
  GitPullRequestIcon,
  UserIcon,
} from "lucide-react"
import { useState, type ReactNode } from "react"

import { cn } from "@/lib/utils"
import { botById } from "./bots"
import { CoinFace } from "./coin-face"
import { AskBox, SectionHead } from "./page-frame"
import {
  LANE_MARK,
  whoName,
  type LaneId,
  type Task,
  type TaskPr,
  type WhoId,
} from "./project-tasks-data"

/** Who has a task: a bot's face, a plain mark for you, or an empty ring. */
export function WhoFace({ id, size = 24 }: { id?: WhoId; size?: number }) {
  if (id && id !== "you") return <CoinFace coin={botById(id)} size={size} label={whoName(id)} />
  return (
    <span
      role="img"
      aria-label={whoName(id)}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full",
        id
          ? "bg-foreground text-background"
          : "border-[1.5px] border-dashed border-muted-foreground/60",
      )}
      style={{ width: size, height: size }}
    >
      {id && <UserIcon aria-hidden style={{ width: size * 0.55, height: size * 0.55 }} />}
    </span>
  )
}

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
        {t.needs && (
          <span className="block truncate text-[13px] leading-snug text-info-ink">{t.line}</span>
        )}
      </span>
      {fresh && <span className="shrink-0 text-[13px] text-muted-foreground">New</span>}
      {t.pr && (
        <span className="flex shrink-0 pr-1">
          <PrIcon pr={t.pr} />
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
        <span className="flex min-h-5 w-full flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
          {t.pr && <PrIcon pr={t.pr} number />}
          {fresh && <span className="text-muted-foreground">New</span>}
          {t.needs && <span className="whitespace-nowrap text-info-ink">{t.line}</span>}
        </span>
      )}
    </button>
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

/** A line in a task's story: something that happened, not something said. */
export function EventLine({
  t,
  tone,
  at,
}: {
  t: string
  tone?: "green" | "danger" | "merged"
  at: string
}) {
  return (
    <p className="flex items-center gap-2.5 text-[13px] text-muted-foreground">
      <span
        aria-hidden
        className={cn(
          "size-2 shrink-0 rounded-full",
          tone === "green"
            ? "bg-success"
            : tone === "danger"
              ? "bg-destructive"
              : tone === "merged"
                ? "bg-merged"
                : "bg-muted-foreground/50",
        )}
      />
      <span className="min-w-0 flex-1">{t}</span>
      <span className="shrink-0 tabular-nums">{at}</span>
    </p>
  )
}

/** The box every project page ends on. */
export function ProjectBox({
  label = "Tell Hermes what you need",
  onSend,
  className,
}: {
  label?: string
  onSend?: (text: string) => void
  className?: string
}) {
  const [text, setText] = useState("")
  return (
    <AskBox
      label={label}
      value={text}
      onChange={setText}
      onSend={() => {
        if (!text.trim()) return
        onSend?.(text.trim())
        setText("")
      }}
      className={className}
    />
  )
}
