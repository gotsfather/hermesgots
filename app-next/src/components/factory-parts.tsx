/**
 * The pieces of the Factory: the line and its stops, a card for one item, the card that needs you,
 * an item's own line, its steps and its proof, and the small charts the scorecard draws.
 */
import {
  CheckIcon,
  ChevronRightIcon,
  CircleDotIcon,
  GitMergeIcon,
  KanbanIcon,
  MinusIcon,
  PlusIcon,
  SquareStackIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"
import {
  STOP_NAME,
  projectOf,
  type FactoryTone,
  type Source,
  type Step,
  type StopId,
  type Work,
} from "./factory-data"
import { Acts, type Act } from "./page-frame"
import { useDevice } from "./responsive"
import { GREEN_FILL, GREEN_SOFT, LetterCoin, LineDiff, WorkSpinner, toneText } from "./work-marks"

const FILL: Record<FactoryTone, string> = {
  muted: "bg-muted text-foreground",
  info: "bg-info text-background",
  green: cn(GREEN_FILL, "text-background"),
  danger: "bg-destructive text-background",
  merged: "bg-merged text-background",
}

const SOFT: Record<FactoryTone, string> = {
  muted: "bg-muted",
  info: "bg-info/10",
  green: GREEN_SOFT,
  danger: "bg-destructive/10",
  merged: "bg-merged/10",
}

const SOURCE_ICON: Record<Source, LucideIcon> = {
  github: CircleDotIcon,
  jira: KanbanIcon,
  linear: SquareStackIcon,
}
const SOURCE_NAME: Record<Source, string> = { github: "GitHub", jira: "Jira", linear: "Linear" }

/** Where an item came from: its source's icon and the number it has there. */
export function Ref({ source, children }: { source: Source; children: string }) {
  const Icon = SOURCE_ICON[source]
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-muted-foreground">
      <Icon aria-label={SOURCE_NAME[source]} className="size-3.5 shrink-0" />
      <span className="truncate">{children}</span>
    </span>
  )
}

/** A project's coin at a card's corner. */
export function ProjectCoin({ id, size = 22 }: { id: string; size?: number }) {
  const p = projectOf(id)
  return (
    <span className="inline-flex shrink-0" title={p.name}>
      <LetterCoin hue={p.hue} lobes={p.lobes} phase={p.phase} letter={p.name[0]} size={size} />
      <span className="sr-only">{p.name}</span>
    </span>
  )
}

/** An item's steps, one bar each. */
function StepBars({ done, total }: { done: number; total: number }) {
  return (
    <span role="img" aria-label={`${done} of ${total} steps done`} className="flex gap-1">
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={cn(
            "h-1 flex-1 rounded-full",
            i < done ? GREEN_FILL : "bg-muted-foreground/20",
          )}
        />
      ))}
    </span>
  )
}

/** One item on the line. */
export function WorkCard({ work: w, onOpen }: { work: Work; onOpen?: () => void }) {
  if (w.stop === "merged")
    return (
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-11 w-full items-center gap-2.5 rounded-2xl px-2 py-1.5 text-left hover:bg-accent"
      >
        <GitMergeIcon aria-hidden className="size-4 shrink-0 text-merged" />
        <span className="min-w-0 flex-1 truncate text-sm">{w.title}</span>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{w.line}</span>
      </button>
    )
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "flex w-full flex-col gap-2 rounded-[18px] bg-card p-3.5 text-left hover:bg-accent",
        w.tone === "info" ? "ring-[1.5px] ring-info/35" : "ring-1 ring-border",
      )}
    >
      <span className="flex items-center justify-between gap-2">
        <Ref source={w.source}>{w.ref}</Ref>
        <ProjectCoin id={w.project} />
      </span>
      <span className="text-[15px] leading-snug font-semibold text-pretty">{w.title}</span>
      {w.steps && <StepBars {...w.steps} />}
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
        <span className={cn("inline-flex items-center gap-1.5 font-medium", toneText(w.tone))}>
          {w.spin && <WorkSpinner tone={w.tone} className="size-3.5" />}
          {w.line}
        </span>
        {w.diff && <LineDiff {...w.diff} className="ml-auto" />}
      </span>
    </button>
  )
}

interface LineStop {
  id: StopId
  items: Work[]
}

/** A stop's tone comes from its items: yours first, then trouble, then work going on. */
function stopTone(stop: LineStop, held?: boolean): FactoryTone {
  if (!stop.items.length) return "muted"
  if (stop.id === "merged") return "merged"
  if (stop.id === "ready") return "muted"
  if (stop.id === "review") return "info"
  return held ? "muted" : "green"
}

function StopNode({ count, tone, size = 44 }: { count: number; tone: FactoryTone; size?: number }) {
  return (
    <span
      className={cn(
        "relative z-10 inline-flex shrink-0 items-center justify-center rounded-full text-lg font-semibold tabular-nums ring-4 ring-background",
        FILL[tone],
        !count && "text-muted-foreground",
      )}
      style={{ width: size, height: size }}
    >
      {count}
    </span>
  )
}

/**
 * The line: every item from Ready to Merged. A desktop lays the stops side by side on one rail; a
 * phone and a tablet run the same rail down the page, so nothing scrolls sideways.
 */
export function FactoryLine({
  stops,
  work,
  held,
  onOpen,
  empty,
}: {
  stops: readonly StopId[]
  work: Work[]
  /** Paused: the rail breaks into dashes and nothing new starts. */
  held?: boolean
  onOpen?: (w: Work) => void
  /** What stands under a stop with nothing in it. */
  empty?: Partial<Record<StopId, ReactNode>>
}) {
  const device = useDevice()
  const wide = device === "desktop"
  const tablet = device === "tablet"
  const line: LineStop[] = stops.map((id) => ({ id, items: work.filter((w) => w.stop === id) }))
  const rail = held ? "border-dashed border-muted-foreground/40" : "border-solid border-border"
  const cards = (s: LineStop) => (
    <>
      {s.items.map((w) => (
        <WorkCard key={w.id} work={w} onOpen={() => onOpen?.(w)} />
      ))}
      {!s.items.length && empty?.[s.id]}
    </>
  )
  if (wide)
    return (
      <ol
        aria-label="The line"
        className="grid gap-x-3"
        style={{ gridTemplateColumns: `repeat(${line.length}, minmax(0, 1fr))` }}
      >
        {line.map((s, i) => (
          <li key={s.id} aria-label={STOP_NAME[s.id]} className="flex min-w-0 flex-col gap-3">
            <div className="relative flex items-center gap-2.5">
              {i < line.length - 1 && (
                <span
                  aria-hidden
                  className={cn(
                    "absolute top-1/2 left-0 -mr-3 w-[calc(100%+12px)] border-t-[3px]",
                    rail,
                  )}
                />
              )}
              <StopNode count={s.items.length} tone={stopTone(s, held)} />
              <h2 className="relative z-10 -ml-2.5 truncate bg-background px-2.5 text-[15px] font-semibold">
                {STOP_NAME[s.id]}
              </h2>
            </div>
            <div className="flex flex-col gap-2.5">{cards(s)}</div>
          </li>
        ))}
      </ol>
    )
  return (
    <ol aria-label="The line" className="flex flex-col">
      {line.map((s, i) => (
        <li
          key={s.id}
          aria-label={STOP_NAME[s.id]}
          className="relative grid grid-cols-[40px_minmax(0,1fr)] gap-x-3 pb-6 last:pb-0"
        >
          {i < line.length - 1 && (
            <span
              aria-hidden
              className={cn("absolute top-2 -bottom-2 left-[18.5px] border-l-[3px]", rail)}
            />
          )}
          <StopNode count={s.items.length} tone={stopTone(s, held)} size={40} />
          <div className="flex min-w-0 flex-col gap-2.5">
            <h2 className="flex min-h-10 items-center text-[17px] font-semibold">
              {STOP_NAME[s.id]}
            </h2>
            <div className={cn("grid gap-2.5", tablet && s.id !== "merged" && "grid-cols-2")}>
              {cards(s)}
            </div>
          </div>
        </li>
      ))}
    </ol>
  )
}

/** Something that waits on you, with the moves that settle it. */
export function NeedsCard({
  icon: Icon,
  tone = "info",
  title,
  line,
  acts,
  onOpen,
}: {
  icon: LucideIcon
  tone?: "info" | "danger"
  title: string
  line: string
  acts: Act[]
  onOpen?: () => void
}) {
  const desktop = useDevice() === "desktop"
  const words = (
    <>
      <span className="block text-[17px] leading-snug font-semibold text-pretty">{title}</span>
      <span className="block text-sm text-muted-foreground">{line}</span>
    </>
  )
  return (
    <section
      className={cn(
        "flex flex-col gap-3.5 rounded-3xl bg-card p-4 ring-[1.5px]",
        tone === "danger" ? "ring-destructive/35" : "ring-info/35",
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "inline-flex size-10 shrink-0 items-center justify-center rounded-full",
            FILL[tone],
          )}
        >
          <Icon aria-hidden className="size-5" />
        </span>
        {onOpen ? (
          <button
            type="button"
            onClick={onOpen}
            className="min-w-0 flex-1 rounded-xl text-left hover:underline"
          >
            {words}
          </button>
        ) : (
          <div className="min-w-0 flex-1">{words}</div>
        )}
      </div>
      <Acts size={desktop ? 38 : 44} acts={acts} />
    </section>
  )
}

/** One item's own line: the stops it passed, where it is, and what is left. */
export function ItemLine({
  stops,
  at,
  tone,
}: {
  stops: readonly StopId[]
  at: StopId
  tone: FactoryTone
}) {
  const now = stops.indexOf(at)
  return (
    <ol
      aria-label="Where it is"
      className="grid"
      style={{ gridTemplateColumns: `repeat(${stops.length}, minmax(0, 1fr))` }}
    >
      {stops.map((s, i) => {
        const past = i < now
        const here = i === now
        return (
          <li
            key={s}
            aria-current={here ? "step" : undefined}
            className="relative flex flex-col items-center gap-1.5"
          >
            {i > 0 && (
              <span
                aria-hidden
                className={cn(
                  "absolute top-3 right-1/2 h-[3px] w-full -translate-y-1/2",
                  i <= now ? GREEN_FILL : "bg-border",
                )}
              />
            )}
            <span
              aria-hidden
              className={cn(
                "relative z-10 inline-flex size-6 items-center justify-center rounded-full ring-4 ring-background",
                past ? FILL.green : here ? FILL[tone] : "border-[3px] border-border bg-background",
              )}
            >
              {past && <CheckIcon className="size-3.5" strokeWidth={3} />}
              {here && <span className="size-2 rounded-full bg-background" />}
            </span>
            <span
              className={cn(
                "max-w-full truncate text-xs",
                here ? "font-semibold text-foreground" : "text-muted-foreground",
              )}
            >
              {s === "review" ? "Review" : STOP_NAME[s]}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/** What an item needs or did, said large on its own tint, with its moves. */
export function Verdict({
  tone,
  headline,
  line,
  acts,
}: {
  tone: FactoryTone
  headline: string
  line?: string
  acts: Act[]
}) {
  const desktop = useDevice() === "desktop"
  return (
    <section className={cn("flex flex-col gap-4 rounded-3xl p-5", SOFT[tone])}>
      <div>
        <h2 className="text-[22px] leading-tight font-semibold tracking-tight text-balance">
          {headline}
        </h2>
        {line && <p className="mt-1 text-[15px] text-foreground/80">{line}</p>}
      </div>
      <Acts size={desktop ? 38 : 44} acts={acts} className="not-first:bg-background/70" />
    </section>
  )
}

const DOT: Record<FactoryTone, string> = {
  muted: "bg-muted-foreground",
  info: "bg-info",
  green: "bg-success",
  danger: "bg-destructive",
  merged: "bg-merged",
}

/** What happened to an item, oldest first, with what was said quoted under it. */
export function Steps({ steps }: { steps: Step[] }) {
  return (
    <ol className="flex flex-col">
      {steps.map((s, i) => (
        <li key={i} className="relative flex gap-3 pb-4 last:pb-0">
          {i < steps.length - 1 && (
            <span aria-hidden className="absolute top-3 -bottom-1 left-[5px] w-0.5 bg-border" />
          )}
          <span
            aria-hidden
            className={cn(
              "relative mt-1.5 size-3 shrink-0 rounded-full",
              DOT[s.tone ?? s.mark?.tone ?? "muted"],
            )}
          />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="flex items-baseline gap-2 text-[15px]">
              <span className="min-w-0 flex-1">{s.text}</span>
              {s.mark && (
                <span className={cn("shrink-0 text-[13px] font-semibold", toneText(s.mark.tone))}>
                  {s.mark.t}
                </span>
              )}
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{s.at}</span>
            </div>
            {s.quote &&
              (s.mono ? (
                <pre className="rounded-xl bg-muted px-3 py-2 font-mono text-[13px] leading-relaxed [overflow-wrap:anywhere] whitespace-pre-wrap">
                  {s.quote}
                </pre>
              ) : (
                <p className="rounded-xl bg-muted px-3 py-2 text-sm">{s.quote}</p>
              ))}
          </div>
        </li>
      ))}
    </ol>
  )
}

/** What a merge rests on: each rule, met or not. */
export function Proof({ rows }: { rows: { t: string; ok: boolean; sub?: string }[] }) {
  return (
    <ul className="divide-y divide-border rounded-3xl bg-card ring-1 ring-border">
      {rows.map((r) => (
        <li key={r.t} className="flex min-h-14 items-center gap-3 px-4 py-2.5">
          <span
            className={cn(
              "inline-flex size-6 shrink-0 items-center justify-center rounded-full",
              r.ok ? FILL.green : FILL.info,
            )}
          >
            {r.ok ? (
              <CheckIcon aria-label="Met" className="size-3.5" strokeWidth={3} />
            ) : (
              <XIcon aria-label="Not met" className="size-3.5" strokeWidth={3} />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px]">{r.t}</span>
            {r.sub && <span className="block text-[13px] text-muted-foreground">{r.sub}</span>}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** A titled block of a page. */
export function Block({
  title,
  end,
  className,
  children,
}: {
  title: string
  end?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <section aria-label={title} className={cn("flex min-w-0 flex-col gap-3", className)}>
      <div className="flex min-h-6 items-center justify-between gap-3">
        <h2 className="text-[17px] font-semibold">{title}</h2>
        {end}
      </div>
      {children}
    </section>
  )
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("rounded-3xl bg-card p-4 ring-1 ring-border", className)}>{children}</div>
  )
}

/** A row that opens something: a lead, words, a value, and a chevron. */
export function OpenRow({
  lead,
  title,
  sub,
  subTone,
  end,
  onClick,
}: {
  lead?: ReactNode
  title: string
  sub?: string
  subTone?: FactoryTone
  end?: ReactNode
  onClick?: () => void
}) {
  const body = (
    <>
      {lead}
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium text-pretty">{title}</span>
        {sub && <span className={cn("block text-[13px]", toneText(subTone))}>{sub}</span>}
      </span>
      {end}
    </>
  )
  const row = "flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-left"
  return onClick ? (
    <button type="button" onClick={onClick} className={cn(row, "hover:bg-accent")}>
      {body}
      <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
    </button>
  ) : (
    <div className={row}>{body}</div>
  )
}

export function Rows({ children }: { children: ReactNode }) {
  return (
    <div className="divide-y divide-border overflow-hidden rounded-3xl bg-card ring-1 ring-border">
      {children}
    </div>
  )
}

/** A small number you step up and down. */
export function Stepper({
  label,
  value,
  min,
  max,
  step = 1,
  unit = "",
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  unit?: string
  onChange: (v: number) => void
}) {
  const button =
    "inline-flex size-11 items-center justify-center rounded-full hover:bg-accent disabled:opacity-35"
  return (
    <span
      role="group"
      aria-label={label}
      className="inline-flex shrink-0 items-center rounded-full bg-muted"
    >
      <button
        type="button"
        aria-label={`${label}: less`}
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - step))}
        className={button}
      >
        <MinusIcon aria-hidden className="size-4" />
      </button>
      <span
        aria-live="polite"
        className="min-w-9 text-center text-[15px] font-semibold tabular-nums"
      >
        {value}
        {unit}
      </span>
      <button
        type="button"
        aria-label={`${label}: more`}
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + step))}
        className={button}
      >
        <PlusIcon aria-hidden className="size-4" />
      </button>
    </span>
  )
}

/* ---------- Charts ---------- */

/** One bar a week, the newest in full green, each with its count. */
export function WeekBars({ weeks }: { weeks: { w: string; merged: number }[] }) {
  const top = Math.max(...weeks.map((w) => w.merged))
  return (
    <ol
      aria-label="Merged each week"
      className="grid h-40 auto-cols-fr grid-flow-col items-end gap-1.5"
    >
      {weeks.map((w, i) => {
        const last = i === weeks.length - 1
        return (
          <li
            key={w.w}
            title={`Week of ${w.w}: ${w.merged} merged`}
            className="flex h-full min-w-0 flex-col items-center justify-end gap-1"
          >
            <span
              className={cn(
                "text-xs tabular-nums",
                last ? "font-semibold" : "text-muted-foreground",
              )}
            >
              {w.merged}
            </span>
            <span
              aria-hidden
              className={cn("w-full max-w-10 rounded-t-[4px]", GREEN_FILL, !last && "opacity-45")}
              style={{ height: `${(w.merged / top) * 72}%` }}
            />
            <span className="h-4 max-w-full truncate text-[11px] text-muted-foreground">
              {(i % 2 === 1 || last) && w.w}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/** Counts as bars across, longest first, each opening what it counts. */
export function CountBars({
  rows,
  onOpen,
}: {
  rows: { id: string; t: string; n: number }[]
  onOpen?: (id: string) => void
}) {
  const top = Math.max(...rows.map((r) => r.n))
  return (
    <ul className="flex flex-col">
      {rows.map((r) => (
        <li key={r.id}>
          <button
            type="button"
            onClick={() => onOpen?.(r.id)}
            className="-mx-2 flex min-h-12 w-[calc(100%+16px)] flex-col justify-center gap-1.5 rounded-xl px-2 text-left hover:bg-accent"
          >
            <span className="flex items-baseline justify-between gap-3 text-sm">
              <span>{r.t}</span>
              <span className="font-semibold tabular-nums">{r.n}</span>
            </span>
            <span
              aria-hidden
              className="h-2 rounded-full bg-(--chart-2)"
              style={{ width: `${(r.n / top) * 100}%` }}
            />
          </button>
        </li>
      ))}
    </ul>
  )
}

/** How much of a limit is used. */
export function Meter({
  label,
  value,
  max,
  tone = "green",
}: {
  label: string
  value: number
  max: number
  tone?: FactoryTone
}) {
  return (
    <span
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className="block h-2.5 overflow-hidden rounded-full bg-muted-foreground/20"
    >
      <span
        className={cn("block h-full rounded-full", tone === "green" ? GREEN_FILL : DOT[tone])}
        style={{ width: `${Math.min(100, (value / max) * 100)}%` }}
      />
    </span>
  )
}

/** Practice calls, one mark each: a tick where it agreed with you, a cross where it didn't. */
export function AgreeStrip({ calls }: { calls: boolean[] }) {
  const yes = calls.filter(Boolean).length
  return (
    <span
      role="img"
      aria-label={`${yes} of ${calls.length} calls agreed with yours`}
      className="grid grid-cols-10 gap-1.5 sm:grid-cols-20"
    >
      {calls.map((ok, i) => (
        <span
          key={i}
          className={cn(
            "inline-flex aspect-square max-h-8 items-center justify-center rounded-lg",
            ok ? FILL.green : FILL.danger,
          )}
        >
          {ok ? (
            <CheckIcon className="size-3.5" strokeWidth={3} />
          ) : (
            <XIcon className="size-3.5" strokeWidth={3} />
          )}
        </span>
      ))}
    </span>
  )
}
