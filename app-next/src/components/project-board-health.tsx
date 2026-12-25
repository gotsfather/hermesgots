/**
 * How well a project's bots work: a grade from its last checkup, what a merged pull request costs,
 * how good and how quick the work is, and where cards wait. The checkup's own report proposes one
 * edit for each thing it found.
 */
import { ChevronRightIcon, Share2Icon, StethoscopeIcon } from "lucide-react"
import { useState } from "react"

import { cn } from "@/lib/utils"
import { BackButton, HeadAction, PillButton } from "./page-frame"
import { Panel } from "./project-board-parts"
import {
  CHECKUPS,
  COSTLY,
  COST_SERIES,
  FINDINGS,
  FIX_DIFF,
  LANE_WAITS,
  MONTHS,
  SCORES,
  TRENDS,
  laneOf,
  LANE_LOOK,
  gradeInk,
} from "./project-board-data"
import { useDevice } from "./responsive"
import { FilterChips, GREEN_FILL, StageList } from "./work-marks"

export type HealthPage = "health" | "early" | "running" | "report" | "fix"

const money = (n: number) => `$${n.toFixed(2)}`

/* ---------- Charts ---------- */

interface Series {
  name: string
  color: string
  values: number[]
}

/**
 * Lines over months, or areas stacked on each other. The picture stretches to its box and its words
 * are HTML over it, so they never stretch. Pointing at or focusing a month reads it out.
 */
export function TrendChart({
  label,
  series,
  labels,
  max,
  ticks,
  format,
  stacked,
  height = 180,
}: {
  label: string
  series: Series[]
  labels: string[]
  max: number
  ticks: number[]
  format: (n: number) => string
  stacked?: boolean
  height?: number
}) {
  const [at, setAt] = useState<number | null>(null)
  const x = (i: number) => (i / (labels.length - 1)) * 100
  const y = (v: number) => 100 - (v / max) * 100
  const tops = series.map((s, k) =>
    s.values.map((v, i) =>
      stacked ? series.slice(0, k + 1).reduce((n, one) => n + one.values[i], 0) : v,
    ),
  )
  const line = (vs: number[]) => vs.map((v, i) => `${i ? "L" : "M"}${x(i)} ${y(v)}`).join(" ")
  const back = (vs: number[]) =>
    vs.map((_, i) => `L${x(vs.length - 1 - i)} ${y(vs[vs.length - 1 - i])}`).join(" ")
  const floor = labels.map(() => 0)
  return (
    <div className="flex flex-col gap-2">
      <div className="relative mr-2 ml-9" style={{ height }}>
        {ticks.map((t) => (
          <span
            key={t}
            aria-hidden
            className="absolute inset-x-0 border-t border-border"
            style={{ top: `${y(t)}%` }}
          >
            <span className="absolute -top-2 right-full pr-2 text-[11px] text-muted-foreground tabular-nums">
              {format(t).replace(".00", "")}
            </span>
          </span>
        ))}
        <svg
          role="img"
          aria-label={`${label}: ${labels
            .map((m, i) => `${m} ${format(tops[tops.length - 1][i])}`)
            .join(", ")}`}
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 size-full overflow-visible"
        >
          {tops.map((vs, k) => (
            <g key={series[k].name}>
              {stacked && (
                <path
                  d={`${line(vs)} ${back(k ? tops[k - 1] : floor)} Z`}
                  fill={series[k].color}
                  opacity={0.22}
                />
              )}
              <path
                d={line(vs)}
                fill="none"
                stroke={series[k].color}
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          ))}
        </svg>
        {tops.map((vs, k) =>
          vs.map((v, i) =>
            i === at || (at === null && i === vs.length - 1) ? (
              <span
                key={`${series[k].name}-${i}`}
                aria-hidden
                className="absolute size-2.5 -translate-1/2 rounded-full ring-2 ring-card"
                style={{ left: `${x(i)}%`, top: `${y(v)}%`, background: series[k].color }}
              />
            ) : null,
          ),
        )}
        {labels.map((m, i) => {
          const tip = `${m}: ${series.map((s) => (series.length > 1 ? `${s.name} ${format(s.values[i])}` : format(s.values[i]))).join(", ")}`
          return (
            <button
              key={m}
              type="button"
              aria-label={tip}
              onMouseEnter={() => setAt(i)}
              onMouseLeave={() => setAt(null)}
              onFocus={() => setAt(i)}
              onBlur={() => setAt(null)}
              className="absolute inset-y-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
              // Each month's half-way marks to its neighbours, held inside the chart.
              style={{
                left: `${Math.max(0, x(i) - 50 / (labels.length - 1))}%`,
                right: `${Math.max(0, 100 - x(i) - 50 / (labels.length - 1))}%`,
              }}
            />
          )
        })}
        {at !== null && (
          <span
            aria-hidden
            className={cn(
              "pointer-events-none absolute top-0 z-10 flex flex-col gap-0.5 rounded-xl bg-foreground px-2.5 py-1.5 text-xs whitespace-nowrap text-background",
              at > (labels.length - 1) / 2 ? "-translate-x-full" : "",
            )}
            style={{ left: `${x(at)}%` }}
          >
            <span className="font-semibold">{labels[at]}</span>
            {series.map((s) => (
              <span key={s.name} className="tabular-nums">
                {series.length > 1 && `${s.name} `}
                {format(s.values[at])}
              </span>
            ))}
          </span>
        )}
      </div>
      <div aria-hidden className="relative mr-2 ml-9 h-4 text-[11px] text-muted-foreground">
        {labels.map((m, i) => (
          <span
            key={m}
            className={cn(
              "absolute",
              i === labels.length - 1 ? "-translate-x-full" : i ? "-translate-x-1/2" : "",
            )}
            style={{ left: `${x(i)}%` }}
          >
            {m}
          </span>
        ))}
      </div>
    </div>
  )
}

function CostPanel({ className }: { className?: string }) {
  const last = COST_SERIES.reduce((n, s) => n + (s.values.at(-1) ?? 0), 0)
  const desktop = useDevice() === "desktop"
  return (
    <Panel className={className}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div>
          <h2 className="text-[15px] font-semibold">Cost per merged PR</h2>
          <p className="text-4xl font-bold tracking-tight tabular-nums">{money(last)}</p>
          <p className="text-[13px] text-muted-foreground">Estimated · 14 merged</p>
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
          {COST_SERIES.map((s) => (
            <li key={s.name} className="flex items-center gap-1.5">
              <span aria-hidden className="size-2.5 rounded-full" style={{ background: s.color }} />
              {s.name}
              <span className="text-muted-foreground tabular-nums">
                {money(s.values.at(-1) ?? 0)}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <TrendChart
        label="Cost per merged pull request"
        series={COST_SERIES}
        labels={MONTHS}
        max={9}
        ticks={[0, 3, 6, 9]}
        format={money}
        stacked
        height={desktop ? 190 : 150}
      />
    </Panel>
  )
}

function ScoreBars() {
  return (
    <ul className="flex min-w-0 flex-1 flex-col gap-3">
      {SCORES.map((s) => (
        <li key={s.id} className="flex flex-col gap-1">
          <span className="flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate">{s.name}</span>
            <span className="font-semibold tabular-nums">{s.v}</span>
          </span>
          <span aria-hidden className="h-2 overflow-hidden rounded-full bg-muted-foreground/15">
            <span
              className={cn("block h-full rounded-full", s.v >= 80 ? GREEN_FILL : "bg-(--chart-2)")}
              style={{ width: `${s.v}%` }}
            />
          </span>
        </li>
      ))}
    </ul>
  )
}

function GradePanel({
  onReport,
  onRun,
  className,
}: {
  onReport: () => void
  onRun: () => void
  className?: string
}) {
  return (
    <Panel className={className}>
      <div className="flex flex-1 items-center gap-6">
        <button
          type="button"
          onClick={onReport}
          aria-label="Grade B, 82 of 100. Open the checkup"
          className="-m-2 flex shrink-0 flex-col items-center rounded-3xl p-2 hover:bg-accent"
        >
          <span
            className={cn("text-[104px] leading-[0.95] font-bold tracking-tighter", gradeInk("B"))}
          >
            B
          </span>
          <span className="text-[15px] font-semibold tabular-nums">82</span>
          <span className="text-xs text-success-ink">Up 5</span>
        </button>
        <ScoreBars />
      </div>
      <div className="flex gap-2">
        <PillButton size={44} dark className="flex-1" onClick={onReport}>
          3 fixes ready
        </PillButton>
        <PillButton size={44} className="flex-1" onClick={onRun}>
          Run a checkup
        </PillButton>
      </div>
    </Panel>
  )
}

/** Where a card spends its day, and whose move it is. */
function WaitPanel({ className }: { className?: string }) {
  const top = Math.max(...LANE_WAITS.map((l) => l.min))
  return (
    <Panel title="Time in each lane" className={className}>
      <p className="text-2xl leading-tight font-semibold tracking-tight text-balance">
        Cards wait longest on you
      </p>
      <ul className="flex flex-col gap-3">
        {LANE_WAITS.map((l) => (
          <li key={l.id} className="flex flex-col gap-1">
            <span className="flex items-baseline justify-between text-sm">
              <span>{laneOf(l.id).name}</span>
              <span className="font-semibold tabular-nums">{l.t}</span>
            </span>
            <span
              aria-hidden
              className={cn("h-3 rounded-full", LANE_LOOK[l.id].dot)}
              style={{ width: `${(l.min / top) * 100}%` }}
            />
          </li>
        ))}
      </ul>
      <p className="text-[13px] text-muted-foreground">Half of all cards take less</p>
    </Panel>
  )
}

function CostlyPanel({ onOpen, className }: { onOpen: () => void; className?: string }) {
  return (
    <Panel title="Costliest this month" className={className}>
      <ul className="-mx-2 flex flex-col">
        {COSTLY.map((c) => (
          <li key={c.no}>
            <button
              type="button"
              onClick={onOpen}
              className="flex min-h-14 w-full items-center gap-3 rounded-2xl px-2 text-left hover:bg-accent"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium">{c.t}</span>
                <span className="block text-[13px] text-muted-foreground">
                  {c.no} · {c.why}
                </span>
              </span>
              <span className="text-[17px] font-semibold tabular-nums">{c.cost}</span>
              <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

/** The whole dashboard. */
function HealthHome({
  onGo,
  onSay,
}: {
  onGo: (p: HealthPage) => void
  onSay: (t: string) => void
}) {
  const device = useDevice()
  const [days, setDays] = useState<"30" | "90" | "120">("120")
  const cols = device === "phone" ? "grid-cols-1" : "grid-cols-12"
  const span = (n: string) => (device === "phone" ? undefined : n)
  return (
    <div className="flex flex-col gap-4">
      <FilterChips
        label="How far back"
        value={days}
        onChange={setDays}
        items={[
          { key: "30", name: "30 days" },
          { key: "90", name: "90 days" },
          { key: "120", name: "4 months" },
        ]}
      />
      <div className={cn("grid gap-3", cols)}>
        <GradePanel
          onReport={() => onGo("report")}
          onRun={() => onGo("running")}
          className={span("col-span-5")}
        />
        <CostPanel className={span("col-span-7")} />
        <div
          className={cn(
            "grid gap-3",
            device === "desktop" ? "col-span-12 grid-cols-4" : "grid-cols-2",
            device === "tablet" && "col-span-12",
          )}
        >
          {TRENDS.map((t) => (
            <Panel key={t.id} className="p-4">
              <div>
                <h2 className="truncate text-[13px] font-medium text-foreground/70">{t.name}</h2>
                <p className="text-[28px] leading-tight font-bold tracking-tight tabular-nums">
                  {t.value}
                </p>
              </div>
              <TrendChart
                label={t.name}
                series={[{ name: t.name, color: "var(--chart-4)", values: t.values }]}
                labels={MONTHS}
                max={t.max}
                ticks={[0, t.max]}
                format={(n) => `${n}${t.unit}`}
                height={84}
              />
            </Panel>
          ))}
        </div>
        <WaitPanel className={span("col-span-6")} />
        <CostlyPanel onOpen={() => onSay("Opens the task")} className={span("col-span-6")} />
      </div>
    </div>
  )
}

/* ---------- The checkup ---------- */

function ReportCard({ onFix }: { onFix: () => void }) {
  const phone = useDevice() === "phone"
  return (
    <div className="flex flex-col gap-4">
      <section
        aria-label="Grade"
        className="flex flex-col gap-5 rounded-[32px] bg-foreground p-6 text-background"
      >
        <div className={cn("flex gap-6", phone ? "flex-col" : "items-center gap-10")}>
          <div className="flex shrink-0 items-end gap-4">
            <span className="text-[150px] leading-[0.8] font-bold tracking-tighter">B</span>
            <span className="pb-1">
              <span className="block text-3xl font-bold tabular-nums">82</span>
              <span className="block text-sm whitespace-nowrap text-background/70">
                Up 5 in 4 weeks
              </span>
            </span>
          </div>
          <ul className="flex min-w-0 flex-1 flex-col gap-2.5">
            {SCORES.map((s) => (
              <li
                key={s.id}
                className="grid grid-cols-[minmax(0,1fr)_36px] items-center gap-x-3 gap-y-1"
              >
                <span className="truncate text-sm">{s.name}</span>
                <span className="text-right text-sm font-semibold tabular-nums">{s.v}</span>
                <span
                  aria-hidden
                  className="col-span-2 h-2 overflow-hidden rounded-full bg-background/20"
                >
                  <span
                    className="block h-full rounded-full bg-background"
                    style={{ width: `${s.v}%` }}
                  />
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-[17px] leading-snug font-medium text-balance">
          Good code that keeps to your rules, but it rebuilds too much to check a screen.
        </p>
        <p className="text-[13px] text-background/70">
          48 sessions, Nov 26 to Dec 24, judged by Scout
        </p>
      </section>
      <section aria-label="Fixes" className="flex flex-col gap-2.5">
        <h2 className="text-[17px] font-semibold">3 fixes</h2>
        <ol className={cn("grid gap-2.5", phone ? "grid-cols-1" : "grid-cols-3")}>
          {FINDINGS.map((f, i) => (
            <li key={f.id} className="flex">
              <button
                type="button"
                onClick={onFix}
                className="flex w-full flex-col gap-3 rounded-3xl bg-card p-4 text-left ring-1 ring-border hover:bg-accent"
              >
                <span
                  aria-hidden
                  className="inline-flex size-8 items-center justify-center rounded-full bg-foreground text-sm font-semibold text-background"
                >
                  {i + 1}
                </span>
                <span className="flex-1 text-[17px] leading-snug font-semibold text-balance">
                  {f.t}
                </span>
                <span className="text-[13px] text-muted-foreground">
                  {f.sub}
                  <br />
                  {f.cost}
                </span>
                <span className="text-[13px] font-semibold text-success-ink">{f.gain}</span>
              </button>
            </li>
          ))}
        </ol>
      </section>
      <Panel title="Every checkup">
        <TrendChart
          label="Grade at each checkup"
          series={[{ name: "Grade", color: "var(--chart-1)", values: CHECKUPS.map((c) => c.v) }]}
          labels={CHECKUPS.map((c) => c.on)}
          max={100}
          ticks={[0, 50, 100]}
          format={(n) => `${n}`}
          height={130}
        />
      </Panel>
    </div>
  )
}

function FixPage({ onSay }: { onSay: (t: string) => void }) {
  const f = FINDINGS[0]
  return (
    <div className="flex max-w-[760px] flex-col gap-5">
      <div>
        <h2 className="text-[26px] leading-tight font-semibold tracking-tight text-balance">
          {f.t}
        </h2>
        <p className="mt-1 text-[15px] text-muted-foreground">
          {f.sub}. {f.cost}.
        </p>
      </div>
      <section
        aria-label="The edit"
        className="overflow-hidden rounded-3xl bg-card ring-1 ring-border"
      >
        <h3 className="border-b border-border px-4 py-3 font-mono text-[13px] text-muted-foreground">
          {f.file}
        </h3>
        <ul className="py-2 font-mono text-[13px] leading-relaxed">
          {FIX_DIFF.map((l, i) => (
            <li
              key={i}
              className={cn(
                "grid grid-cols-[20px_1fr] px-4 py-0.5",
                l.k === "+" && "bg-success/12 text-success-ink",
                l.k === "-" && "bg-destructive/10 text-destructive-ink",
              )}
            >
              <span aria-hidden>{l.k}</span>
              <span className="[overflow-wrap:anywhere]">
                {l.k !== " " && (
                  <span className="sr-only">{l.k === "+" ? "Added: " : "Removed: "}</span>
                )}
                {l.t}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <div className="flex gap-2">
        <PillButton
          size={48}
          dark
          className="flex-1 text-base"
          onClick={() => onSay("Adds a task and opens its pull request")}
        >
          Open a pull request
        </PillButton>
        <PillButton size={48} className="px-6 text-base" onClick={() => onSay("Skipped")}>
          Skip
        </PillButton>
      </div>
      <p className="text-sm text-muted-foreground">
        The next checkup says whether it helped. If it didn’t, it proposes taking it out.
      </p>
    </div>
  )
}

function RunningPage({ onStop }: { onStop: () => void }) {
  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-5 pt-4">
      <div className="flex items-center gap-4">
        <span className="inline-flex size-14 items-center justify-center rounded-full bg-foreground text-background">
          <StethoscopeIcon aria-hidden className="size-7" />
        </span>
        <span>
          <span className="block text-[26px] leading-tight font-semibold tracking-tight">
            Checking 48 sessions
          </span>
          <span className="block text-[15px] text-muted-foreground">It stays on your server</span>
        </span>
      </div>
      <StageList
        steps={[
          { t: "Collect the sessions", done: true, now: false },
          { t: "Score each one", sub: "31 of 48, judged by Scout", done: false, now: true },
          { t: "Find what fails most", done: false, now: false },
          { t: "Write the fixes", done: false, now: false },
        ]}
      />
      <PillButton size={48} className="self-start px-6 text-base" onClick={onStop}>
        Stop
      </PillButton>
    </div>
  )
}

/** Too little work to judge yet: what it will say, and how far off it is. */
function EarlyPage() {
  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col items-center gap-4 pt-10 text-center">
      <span
        aria-hidden
        className="text-[120px] leading-none font-bold tracking-tighter text-muted-foreground/30"
      >
        ?
      </span>
      <p className="text-[26px] leading-tight font-semibold tracking-tight text-balance">
        A grade after 10 finished tasks
      </p>
      <span
        role="meter"
        aria-label="Finished tasks"
        aria-valuemin={0}
        aria-valuemax={10}
        aria-valuenow={4}
        className="grid w-full max-w-[320px] grid-cols-10 gap-1.5"
      >
        {Array.from({ length: 10 }, (_, i) => (
          <span
            key={i}
            className={cn("h-3 rounded-full", i < 4 ? GREEN_FILL : "bg-muted-foreground/20")}
          />
        ))}
      </span>
      <p className="text-[15px] text-muted-foreground">4 so far, $3.90 each</p>
    </div>
  )
}

const SUB_TITLE: Partial<Record<HealthPage, string>> = {
  report: "Checkup, Dec 24",
  fix: "Fix 1 of 3",
  running: "Checkup",
}

/** The Health view: the dashboard, or a page under it with its own way back. */
export function HealthView({ start, onSay }: { start: HealthPage; onSay: (t: string) => void }) {
  const [page, setPage] = useState(start)
  const title = SUB_TITLE[page]
  return (
    <div className="flex flex-col gap-4 pb-8">
      {title && (
        <div className="-ml-2 flex min-h-11 items-center gap-1">
          <BackButton
            to={page === "fix" ? "Checkup" : "Health"}
            onClick={() => setPage(page === "fix" ? "report" : "health")}
          />
          <h2 className="min-w-0 flex-1 truncate text-lg font-semibold">{title}</h2>
          {page === "report" && (
            <HeadAction icon={Share2Icon} onClick={() => onSay("Saves a picture of the grade")}>
              Share
            </HeadAction>
          )}
        </div>
      )}
      {page === "health" && <HealthHome onGo={setPage} onSay={onSay} />}
      {page === "early" && <EarlyPage />}
      {page === "report" && <ReportCard onFix={() => setPage("fix")} />}
      {page === "fix" && <FixPage onSay={onSay} />}
      {page === "running" && <RunningPage onStop={() => setPage("health")} />}
    </div>
  )
}
