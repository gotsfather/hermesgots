/**
 * How well a project's bots work: a grade, the checkups that led to it, three edits that would lift
 * it, and the scores it is made of. A checkup is a run that reads finished sessions. The page takes
 * its whole width, so a tablet and a desktop show more at once than a phone's column.
 */
import { ChevronRightIcon } from "lucide-react"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"
import { PillButton, SectionHead } from "./page-frame"
import { CHECKUPS, FINDINGS, FIX_DIFF, GOTS_PROJECT, SCORES } from "./project-board-data"
import { RowCard } from "./project-tasks-parts"
import { useDevice } from "./responsive"
import { GREEN_FILL, GREEN_TEXT, StageList } from "./work-marks"

/** The page as it opens, with a checkup running, or before there is enough work to grade. */
export type HealthPage = "grade" | "running" | "early"

export function ProjectHealth({
  page,
  onFix,
  onStop,
}: {
  page: HealthPage
  onFix: (id: string) => void
  onStop: () => void
}) {
  if (page === "early") return <TooEarly />
  if (page === "running") return <Running onStop={onStop} />
  return <Grade onFix={onFix} />
}

/** A list under its name, as the project's lanes are on a phone. */
function Listed({
  name,
  count,
  className,
  children,
}: {
  name: string
  count?: number
  className?: string
  children: ReactNode
}) {
  return (
    <section aria-label={name} className={cn("flex min-w-0 flex-col gap-2.5", className)}>
      <SectionHead name={name} count={count} dot="bg-muted-foreground/60" className="px-4" />
      {children}
    </section>
  )
}

function LineRow({ title, sub, onClick }: { title: string; sub: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-16 w-full items-center gap-3 rounded-[18px] px-3 py-2 text-left hover:bg-accent"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-base leading-snug text-pretty">{title}</span>
        <span className="block text-[13px] leading-snug text-muted-foreground">{sub}</span>
      </span>
      <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
    </button>
  )
}

/* ---------- The grade, and what would lift it ---------- */

const RUNGS = [
  { grade: "A", from: 90 },
  { grade: "B", from: 80 },
  { grade: "C", from: 70 },
  { grade: "D", from: 60 },
]

/** Every checkup so far on the grades it climbed, the latest standing in its own. */
function GradeLadder({
  height,
  narrow,
}: {
  height: number
  /** Beside the letter on a phone: only the first and last checkups are named. */
  narrow?: boolean
}) {
  const y = (v: number) => ((100 - v) / 40) * 100
  const x = (i: number) => 10 + (i / (CHECKUPS.length - 1)) * 80
  const last = CHECKUPS.length - 1
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <div
        role="img"
        aria-label={`Checkups: ${CHECKUPS.map((c) => `${c.on} ${c.v}`).join(", ")}`}
        className="relative"
        style={{ height }}
      >
        {RUNGS.map((r) => (
          <span
            key={r.grade}
            className={cn(
              "absolute inset-x-0 flex h-1/4 items-center border-t border-border pl-3 text-sm font-semibold text-muted-foreground",
              r.grade === GOTS_PROJECT.grade &&
                cn("rounded-2xl border-transparent bg-primary/8 dark:bg-success/12", GREEN_TEXT),
            )}
            style={{ top: `${y(r.from + 10)}%` }}
          >
            {r.grade}
          </span>
        ))}
        <span className="absolute inset-y-0 right-0 left-8">
          <svg
            aria-hidden
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
          >
            <path
              d={CHECKUPS.map((c, i) => `${i ? "L" : "M"}${x(i)} ${y(c.v)}`).join(" ")}
              fill="none"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              className="stroke-primary dark:stroke-success"
            />
          </svg>
          {CHECKUPS.map((c, i) => (
            <span key={c.on} className="absolute" style={{ left: `${x(i)}%`, top: `${y(c.v)}%` }}>
              <span
                className={cn(
                  "absolute -translate-1/2 rounded-full ring-4 ring-background",
                  GREEN_FILL,
                  i === last ? "size-4" : "size-2.5",
                )}
              />
              <span
                className={cn(
                  "absolute bottom-3 -translate-x-1/2 text-[13px] tabular-nums",
                  i === last ? "font-semibold" : "text-muted-foreground",
                )}
              >
                {(!narrow || i === last) && c.v}
              </span>
            </span>
          ))}
        </span>
      </div>
      <div aria-hidden className="relative ml-8 h-4 text-xs text-muted-foreground">
        {CHECKUPS.map((c, i) => (
          <span
            key={c.on}
            hidden={narrow && i > 0 && i < last}
            className="absolute -translate-x-1/2 whitespace-nowrap"
            style={{ left: `${x(i)}%` }}
          >
            {c.on}
          </span>
        ))}
      </div>
    </div>
  )
}

/** The grade itself. Its line height goes last, since a text size resets it. */
function Letter({ className }: { className: string }) {
  return (
    <span
      className={cn("shrink-0 font-bold tracking-tighter", GREEN_TEXT, className, "leading-[0.8]")}
    >
      {GOTS_PROJECT.grade}
    </span>
  )
}

function Grade({ onFix }: { onFix: (id: string) => void }) {
  const device = useDevice()
  const phone = device === "phone"
  return (
    <div className={cn("flex flex-col", phone ? "gap-6" : "gap-8")}>
      {phone ? (
        <section aria-label="Grade" className="flex flex-col gap-3">
          {/* The letter and its climb share the row, so neither leaves half of it empty. */}
          <div className="flex items-start gap-5">
            <Letter className="mt-2.5 text-[136px]" />
            <GradeLadder height={132} narrow />
          </div>
          <p className="flex items-baseline justify-between gap-3">
            <span className="text-xl font-semibold">82 of 100</span>
            <span className="text-[15px] text-muted-foreground">8 more is an A</span>
          </p>
        </section>
      ) : (
        <section aria-label="Grade" className="flex items-center gap-10">
          <div className="flex w-60 shrink-0 flex-col items-start gap-7">
            <Letter className="text-[168px]" />
            <p>
              <span className="block text-xl font-semibold">82 of 100</span>
              <span className="block text-[15px] text-muted-foreground">8 more is an A</span>
            </p>
          </div>
          <GradeLadder height={232} />
        </section>
      )}
      <div className={cn("grid items-start gap-6", !phone && "grid-cols-2")}>
        <Listed name="What would lift it" count={FINDINGS.length}>
          <RowCard>
            {FINDINGS.map((f) => (
              <LineRow key={f.id} title={f.t} sub={`In ${f.sub}`} onClick={() => onFix(f.id)} />
            ))}
          </RowCard>
        </Listed>
        <Listed name="What it’s made of">
          <RowCard>
            <ul className="flex flex-col">
              {[...SCORES]
                .sort((a, b) => a.v - b.v)
                .map((s) => (
                  <li key={s.id} className="flex min-h-11 items-center gap-3 px-3 text-[15px]">
                    <span className="min-w-0 flex-1 truncate">{s.name}</span>
                    <span
                      aria-hidden
                      className="h-1.5 w-[34%] overflow-hidden rounded-full bg-foreground/10"
                    >
                      <span
                        className={cn(
                          "block h-full rounded-full",
                          s.v < 80 ? "bg-warning" : GREEN_FILL,
                        )}
                        style={{ width: `${s.v}%` }}
                      />
                    </span>
                    <span className="w-6 text-right font-medium tabular-nums">{s.v}</span>
                  </li>
                ))}
            </ul>
          </RowCard>
        </Listed>
      </div>
    </div>
  )
}

/* ---------- One fix ---------- */

/** One edit to a skill or a rules file, and what it is for. Its two answers stand in the sheet's foot. */
export function FixBody({ id }: { id: string }) {
  const f = FINDINGS.find((one) => one.id === id) ?? FINDINGS[0]
  return (
    <>
      <p className="text-[15px] text-muted-foreground">{f.cost}</p>
      <section aria-label="The edit" className="overflow-hidden rounded-2xl ring-1 ring-border">
        <h3 className="truncate border-b border-border px-4 py-2.5 font-mono text-[13px] text-muted-foreground">
          {f.file}
        </h3>
        <ul className="py-2 font-mono text-[13px] leading-relaxed">
          {FIX_DIFFS[f.id].map((l) => (
            <li
              key={l.k + l.t}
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
    </>
  )
}

/** What each fix changes. */
const FIX_DIFFS: Record<string, { k: " " | "+" | "-"; t: string }[]> = {
  build: FIX_DIFF,
  template: [
    { k: " ", t: "## Pull requests" },
    { k: "+", t: "Fill in .github/pull_request_template.md, every heading." },
  ],
  touch: [
    { k: "-", t: "description: Touch targets" },
    { k: "+", t: "description: Use for every screen change. Checks button sizes." },
  ],
}

/* ---------- A checkup running, and too early for one ---------- */

function Running({ onStop }: { onStop: () => void }) {
  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-5 pt-2">
      <div>
        <h2 className="text-[26px] leading-tight font-semibold tracking-tight">
          Checking 48 sessions
        </h2>
        <p className="mt-1 text-[15px] text-muted-foreground">
          Your last grade stays until it’s done
        </p>
      </div>
      <StageList
        steps={[
          { t: "Collect the sessions", done: true, now: false },
          { t: "Score each one", sub: "31 of 48", done: false, now: true },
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

/** Too little work to judge yet, and how far off a grade is. */
function TooEarly() {
  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col items-center gap-5 pt-16 text-center">
      <h2 className="text-[26px] leading-tight font-semibold tracking-tight text-balance">
        A grade after 10 finished tasks
      </h2>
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
      <p className="text-[15px] text-muted-foreground">4 so far</p>
    </div>
  )
}
