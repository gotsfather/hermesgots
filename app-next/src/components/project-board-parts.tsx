/**
 * The pieces of a project's board: a task's card and row, a lane, who has a task, what a lane checks,
 * and the marks a health page is drawn with.
 */
import {
  AudioLinesIcon,
  CheckIcon,
  CircleDotIcon,
  GitMergeIcon,
  GitPullRequestDraftIcon,
  GitPullRequestIcon,
  HandIcon,
  KanbanIcon,
  MessageCircleIcon,
  SlidersHorizontalIcon,
  SquareStackIcon,
  UserIcon,
  XIcon,
  ZapIcon,
  type LucideIcon,
} from "lucide-react"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"
import { botById } from "./bots"
import { CoinFace } from "./coin-face"
import {
  BOARD_LANES,
  type BoardTone,
  type LaneCheck,
  type LaneId,
  type LaneInfo,
  type Task,
  type TaskPr,
  type TaskSource,
  type WhoId,
  LANE_LOOK,
  whoName,
  gradeInk,
} from "./project-board-data"
import { useDevice } from "./responsive"
import { GREEN_FILL, GREEN_SOFT, WorkSpinner, toneText } from "./work-marks"

/* ---------- Colour ---------- */

const PILL_TONE: Record<BoardTone, string> = {
  muted: "bg-muted text-foreground/80",
  info: "bg-info/12 text-info-ink",
  green: cn(GREEN_SOFT, "text-success-ink"),
  danger: "bg-destructive/12 text-destructive-ink",
  merged: "bg-merged/12 text-merged",
}

export function TonePill({ tone = "muted", children }: { tone?: BoardTone; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-semibold whitespace-nowrap",
        PILL_TONE[tone],
      )}
    >
      {children}
    </span>
  )
}

/* ---------- Who, where from ---------- */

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

const SOURCE: Record<TaskSource, [LucideIcon, string]> = {
  chat: [MessageCircleIcon, "Made in a chat"],
  github: [CircleDotIcon, "GitHub"],
  linear: [SquareStackIcon, "Linear"],
  jira: [KanbanIcon, "Jira"],
  meeting: [AudioLinesIcon, "Meeting"],
}

export function SourceMark({ source, children }: { source: TaskSource; children?: string }) {
  const [Icon, name] = SOURCE[source]
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-muted-foreground">
      <Icon aria-label={name} className="size-3.5 shrink-0" />
      {children && <span className="truncate tabular-nums">{children}</span>}
    </span>
  )
}

/** A pull request in one mark: its state, its number, and how its checks stand. */
export function PrMark({ pr }: { pr: TaskPr }) {
  const Icon =
    pr.state === "merged"
      ? GitMergeIcon
      : pr.state === "draft"
        ? GitPullRequestDraftIcon
        : GitPullRequestIcon
  const checks =
    pr.checks === "pass"
      ? "checks passed"
      : pr.checks === "fail"
        ? "a check failed"
        : "checks running"
  return (
    <span
      role="img"
      aria-label={`Pull request ${pr.n}, ${pr.state}, ${checks}`}
      className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full bg-muted px-2 text-xs font-medium tabular-nums"
    >
      <Icon
        aria-hidden
        className={cn("size-3.5", pr.state === "merged" ? "text-merged" : "text-muted-foreground")}
      />
      {pr.n}
      {pr.state !== "merged" && (
        <span
          aria-hidden
          className={cn(
            "size-2 rounded-full",
            pr.checks === "pass"
              ? GREEN_FILL
              : pr.checks === "fail"
                ? "bg-destructive"
                : "border-[1.5px] border-muted-foreground",
          )}
        />
      )}
    </span>
  )
}

/** How many of a lane's checks a task has met, one short bar each. */
export function GateBars({ met, total }: { met: number; total: number }) {
  return (
    <span
      role="img"
      aria-label={`${met} of ${total} checks met`}
      className="inline-flex shrink-0 items-center gap-[3px]"
    >
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={cn("h-3 w-1.5 rounded-full", i < met ? GREEN_FILL : "bg-muted-foreground/25")}
        />
      ))}
    </span>
  )
}

/** What a task is doing, in its own tone. */
function TaskLine({ task: t, className }: { task: Task; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex min-w-0 items-center gap-1.5 text-[13px]",
        t.tone ? cn("font-medium", toneText(t.tone)) : "text-muted-foreground",
        className,
      )}
    >
      {t.spin && <WorkSpinner tone={t.tone} className="size-3.5 shrink-0" />}
      {t.needs && t.tone !== "danger" && <HandIcon aria-hidden className="size-3.5 shrink-0" />}
      <span className="truncate">{t.line}</span>
    </span>
  )
}

/* ---------- Card and row ---------- */

/** A task on the board. Done ones fold to a line. */
export function TaskCard({
  task: t,
  on,
  fresh,
  onOpen,
}: {
  task: Task
  /** The one that is open beside the board. */
  on?: boolean
  /** Just made, so it rises in. */
  fresh?: boolean
  onOpen?: () => void
}) {
  if (t.lane === "done")
    return (
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-12 w-full items-center gap-2.5 rounded-2xl bg-card/70 px-3 py-2 text-left hover:bg-card"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{t.title}</span>
          <span className="block text-xs text-muted-foreground">
            {t.line}
            {t.pr && ` · #${t.pr.n}`}
          </span>
        </span>
        <WhoFace id={t.who} size={22} />
      </button>
    )
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-current={on || undefined}
      className={cn(
        "flex w-full flex-col gap-2 rounded-[18px] bg-card p-3.5 text-left shadow-xs hover:bg-accent",
        on
          ? "ring-2 ring-foreground"
          : t.needs
            ? t.tone === "danger"
              ? "ring-[1.5px] ring-destructive/50"
              : "ring-[1.5px] ring-info/50"
            : "ring-1 ring-border",
        fresh && "motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2",
      )}
    >
      <span className="flex min-h-6 items-center justify-between gap-2">
        <SourceMark source={t.source}>{t.no}</SourceMark>
        <WhoFace id={t.who} />
      </span>
      <span className="text-[15px] leading-snug font-semibold text-pretty">{t.title}</span>
      <TaskLine task={t} />
      {(t.pr || t.gate) && (
        <span className="flex items-center justify-between gap-2">
          {t.pr ? <PrMark pr={t.pr} /> : <span />}
          {t.gate && <GateBars met={t.gate[0]} total={t.gate[1]} />}
        </span>
      )}
    </button>
  )
}

/** The same task as a line in a list: columns on a wide screen, two lines on a phone. */
export function TaskRow({
  task: t,
  on,
  tight,
  onOpen,
}: {
  task: Task
  on?: boolean
  /** Two lines whatever the width, as a list beside something is. */
  tight?: boolean
  onOpen?: () => void
}) {
  const device = useDevice()
  const desktop = device === "desktop"
  const wide = device !== "phone" && !tight
  const base = cn(
    "flex w-full items-center gap-3 rounded-2xl px-3 text-left hover:bg-accent",
    on && "bg-accent ring-2 ring-foreground",
  )
  if (!wide)
    return (
      <button
        type="button"
        onClick={onOpen}
        aria-current={on || undefined}
        className={cn(base, "min-h-[60px] py-2")}
      >
        <WhoFace id={t.who} size={28} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium">{t.title}</span>
          <span className="flex min-w-0 items-center gap-2">
            <SourceMark source={t.source}>{t.no}</SourceMark>
            <TaskLine task={t} />
          </span>
        </span>
        {t.pr && <PrMark pr={t.pr} />}
      </button>
    )
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-current={on || undefined}
      className={cn(base, "min-h-12")}
    >
      <span className="w-[84px] shrink-0">
        <SourceMark source={t.source}>{t.no}</SourceMark>
      </span>
      <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{t.title}</span>
      {desktop && (
        <span className="w-36 shrink-0 truncate text-[13px] text-muted-foreground">
          {t.request}
        </span>
      )}
      <TaskLine task={t} className="w-[188px] shrink-0" />
      <span className="flex w-16 shrink-0 justify-end">{t.pr && <PrMark pr={t.pr} />}</span>
      <span className="flex w-9 shrink-0 justify-end">
        {t.gate && <GateBars met={t.gate[0]} total={t.gate[1]} />}
      </span>
      <WhoFace id={t.who} size={26} />
    </button>
  )
}

/** A group of rows under its own tinted bar. */
export function TaskGroup({
  name,
  count,
  look,
  lead,
  children,
}: {
  name: string
  count: number
  look?: LaneId
  lead?: ReactNode
  children: ReactNode
}) {
  const tone = look ? LANE_LOOK[look] : undefined
  return (
    <section aria-label={name} className="flex flex-col gap-1">
      <h2
        className={cn(
          "flex h-10 items-center gap-2 rounded-xl px-3 text-[15px] font-semibold",
          tone?.tint ?? "bg-muted/60",
        )}
      >
        {lead ?? <span aria-hidden className={cn("size-2.5 rounded-full", tone?.dot)} />}
        {name}
        <span className="font-medium text-muted-foreground tabular-nums">{count}</span>
      </h2>
      {children}
    </section>
  )
}

/* ---------- Lanes ---------- */

/** What moves a card out of its lane, under the lane's name: by itself, or by your hand. */
function LaneRule({
  words,
  self,
  onClick,
}: {
  words: string
  self: boolean
  onClick?: () => void
}) {
  const Icon = self ? ZapIcon : HandIcon
  const body = (
    <>
      <Icon aria-hidden className="size-3.5 shrink-0" />
      <span className="truncate">{words}</span>
    </>
  )
  const look = "flex min-w-0 items-center gap-1.5 text-[13px] text-foreground/70"
  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      className={cn(look, "-mx-1.5 h-9 rounded-xl px-1.5 text-left hover:bg-background/60")}
    >
      {body}
      <SlidersHorizontalIcon aria-hidden className="ml-auto size-3.5 shrink-0" />
    </button>
  ) : (
    <span className={cn(look, "h-6")}>{body}</span>
  )
}

const SELF_MOVING: LaneId[] = ["todo", "progress"]

/** One lane: its name and count, what moves a card on, and its cards. */
export function BoardLane({
  lane: l,
  count,
  checks,
  hand,
  scroll,
  bare,
  onRule,
  children,
}: {
  lane: LaneInfo
  count: number
  /** The lane checks its cards and moves them on by itself. */
  checks?: boolean
  /** Everything moves by hand, as before the first run. */
  hand?: boolean
  scroll?: boolean
  /** A phone names the lane in its lane bar, so only the rule is left to say. */
  bare?: boolean
  onRule?: () => void
  children?: ReactNode
}) {
  const look = LANE_LOOK[l.id]
  const self = !hand && SELF_MOVING.includes(l.id)
  return (
    <section
      aria-label={l.name}
      className={cn(
        "flex min-w-0 flex-col gap-2.5 rounded-[22px] p-3",
        look.tint,
        scroll && "min-h-0 overflow-y-auto overscroll-contain",
      )}
    >
      <div className="flex flex-col gap-0.5 px-1">
        {!bare && (
          <h2 className="flex h-7 items-center gap-2 text-[15px] font-semibold">
            <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full", look.dot)} />
            <span className="truncate">{l.name}</span>
            <span className="font-medium text-muted-foreground tabular-nums">{count}</span>
          </h2>
        )}
        {l.id !== "done" && (
          <LaneRule
            words={checks ? l.auto : l.hand}
            self={self}
            onClick={checks ? onRule : undefined}
          />
        )}
      </div>
      {children}
      {!count && <p className="px-1 pb-1 text-sm text-muted-foreground">{l.empty}</p>}
    </section>
  )
}

/** A lane put away: its colour, its count and its name up the side. */
export function LaneStrip({
  lane: l,
  count,
  onOpen,
}: {
  lane: LaneInfo
  count: number
  onOpen?: () => void
}) {
  const look = LANE_LOOK[l.id]
  return (
    <button
      type="button"
      aria-label={`Open ${l.name}, ${count}`}
      onClick={onOpen}
      className={cn(
        "flex w-12 shrink-0 flex-col items-center gap-3 rounded-[22px] py-4 hover:bg-accent",
        look.tint,
      )}
    >
      <span className="text-[15px] font-semibold tabular-nums">{count}</span>
      <span className="text-[15px] font-semibold [writing-mode:vertical-rl]">{l.name}</span>
    </button>
  )
}

/** A phone's five lanes in one bar: how much is in each, and the one you're reading. */
export function LaneBar({
  counts,
  needs,
  value,
  onChange,
}: {
  counts: Record<LaneId, number>
  /** Lanes holding something that waits on you. */
  needs: LaneId[]
  value: LaneId
  onChange: (id: LaneId) => void
}) {
  return (
    <div role="tablist" aria-label="Lanes" className="grid grid-cols-5 gap-1.5">
      {BOARD_LANES.map((l) => {
        const on = l.id === value
        const look = LANE_LOOK[l.id]
        return (
          <button
            key={l.id}
            type="button"
            role="tab"
            aria-selected={on}
            aria-label={`${l.name}, ${counts[l.id]}${needs.includes(l.id) ? ", needs you" : ""}`}
            onClick={() => onChange(l.id)}
            className={cn(
              "relative flex h-[62px] min-w-0 flex-col items-center justify-center rounded-2xl",
              on ? "bg-foreground text-background" : look.tint,
            )}
          >
            <span className="text-xl leading-6 font-semibold tabular-nums">{counts[l.id]}</span>
            <span
              className={cn(
                "max-w-full truncate px-0.5 text-[11px] font-medium",
                !on && "text-foreground/70",
              )}
            >
              {l.name}
            </span>
            {needs.includes(l.id) && (
              <span
                aria-hidden
                className="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-info ring-2 ring-background"
              />
            )}
          </button>
        )
      })}
    </div>
  )
}

/* ---------- Checks ---------- */

const BY_ICON = { github: CircleDotIcon, you: UserIcon } as const

/** What a task has to pass before it moves on, each met, missed or still open. */
export function CheckList({
  checks,
  state,
  notes,
}: {
  checks: LaneCheck[]
  /** Met, failed, or not known yet, by the check's id. */
  state: Record<string, boolean | undefined>
  notes?: Record<string, string>
}) {
  return (
    <ul className="flex flex-col">
      {checks.map((c) => {
        const ok = state[c.id]
        return (
          <li key={c.id} className="flex min-h-11 items-center gap-3 py-1">
            <span
              className={cn(
                "inline-flex size-6 shrink-0 items-center justify-center rounded-full",
                ok
                  ? cn(GREEN_FILL, "text-background")
                  : ok === false
                    ? "bg-destructive text-background"
                    : "border-2 border-muted-foreground/40",
              )}
            >
              {ok ? (
                <CheckIcon aria-label="Met" className="size-3.5" strokeWidth={3} />
              ) : ok === false ? (
                <XIcon aria-label="Not met" className="size-3.5" strokeWidth={3} />
              ) : (
                <span className="sr-only">Not yet</span>
              )}
            </span>
            <span className="min-w-0 flex-1 text-[15px]">
              {c.t}
              {notes?.[c.id] && (
                <span className="block text-[13px] text-muted-foreground">{notes[c.id]}</span>
              )}
            </span>
            <ByMark check={c} />
          </li>
        )
      })}
    </ul>
  )
}

/** Who says a check is met. */
export function ByMark({ check: c }: { check: LaneCheck }) {
  if (c.by === "bot") return <CoinFace coin={botById("scout")} size={22} label={c.sub} />
  const Icon = BY_ICON[c.by]
  return (
    <Icon role="img" aria-label={c.sub} className="size-[18px] shrink-0 text-muted-foreground" />
  )
}

/* ---------- Pages ---------- */

export function Panel({
  title,
  end,
  className,
  children,
}: {
  title?: string
  end?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <section
      aria-label={title}
      className={cn(
        "flex min-w-0 flex-col gap-3 rounded-3xl bg-card p-5 ring-1 ring-border",
        className,
      )}
    >
      {title && (
        <div className="flex min-h-6 items-center justify-between gap-3">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          {end}
        </div>
      )}
      {children}
    </section>
  )
}

/** A project's grade, small enough for a header or a card. */
export function GradeMark({ grade, score }: { grade: string; score: number }) {
  return (
    <span
      role="img"
      aria-label={`Grade ${grade}, ${score} of 100`}
      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-muted px-2.5"
    >
      <span className={cn("text-lg leading-none font-bold", gradeInk(grade))}>{grade}</span>
      <span className="text-[13px] font-medium text-muted-foreground tabular-nums">{score}</span>
    </span>
  )
}

/** Faces of the ones at work, overlapped. */
export function Faces({ ids, size = 26 }: { ids: WhoId[]; size?: number }) {
  return (
    <span className="inline-flex shrink-0 -space-x-1.5">
      {ids.map((id) => (
        <span key={id} className="rounded-full ring-2 ring-card">
          <WhoFace id={id} size={size} />
        </span>
      ))}
    </span>
  )
}

/** Every card of a project as one bar, a piece a lane. */
export function LaneSpread({ lanes }: { lanes: readonly number[] }) {
  return (
    <span
      role="img"
      aria-label={BOARD_LANES.map((l, i) => `${l.name} ${lanes[i]}`).join(", ")}
      className="flex h-2.5 gap-0.5"
    >
      {BOARD_LANES.map((l, i) => (
        <span
          key={l.id}
          className={cn("rounded-full", LANE_LOOK[l.id].dot)}
          style={{ flexGrow: lanes[i], flexBasis: lanes[i] ? 6 : 0 }}
        />
      ))}
    </span>
  )
}
