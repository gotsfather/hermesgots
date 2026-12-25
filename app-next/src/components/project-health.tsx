/**
 * How well a project's bots work, drawn three ways so one can be picked. Each answers one question
 * first: how good the work is and what would lift it, where a task's time goes, or how each bot
 * does. All three take the page's whole width, so a tablet and a desktop show more at once rather
 * than a phone's column with room beside it.
 */
import { ChevronRightIcon } from "lucide-react"
import { useState, type ReactNode } from "react"

import { cn } from "@/lib/utils"
import { botById } from "./bots"
import { CoinFace } from "./coin-face"
import { SectionHead } from "./page-frame"
import { CHECKUPS, FINDINGS, GOTS_PROJECT, SCORES, TASKS, gradeInk } from "./project-board-data"
import { RowCard, TaskLineRow } from "./project-tasks-parts"
import { useDevice } from "./responsive"
import { GREEN_FILL, GREEN_TEXT } from "./work-marks"

export type HealthLook = "grade" | "time" | "bots"

interface HealthProps {
  look: HealthLook
  onTask: (id: string) => void
  onSay: (words: string) => void
}

export function ProjectHealth({ look, onTask, onSay }: HealthProps) {
  if (look === "time") return <TimeLook onTask={onTask} />
  if (look === "bots") return <BotsLook onSay={onSay} />
  return <GradeLook onSay={onSay} />
}

function Card({
  label,
  className,
  children,
}: {
  label: string
  className?: string
  children: ReactNode
}) {
  return (
    <section
      aria-label={label}
      className={cn("flex min-w-0 flex-col rounded-3xl bg-card p-5 ring-1 ring-border", className)}
    >
      {children}
    </section>
  )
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

/* ---------- One: the grade, and what would lift it ---------- */

const RUNGS = [
  { grade: "A", from: 90 },
  { grade: "B", from: 80 },
  { grade: "C", from: 70 },
  { grade: "D", from: 60 },
]

/** Every checkup so far on the grades it climbed, the latest standing in its own. */
function GradeLadder({ height }: { height: number }) {
  const y = (v: number) => ((100 - v) / 40) * 100
  const x = (i: number) => 10 + (i / (CHECKUPS.length - 1)) * 80
  const last = CHECKUPS.length - 1
  return (
    <div className="flex w-full flex-col gap-2">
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
                {c.v}
              </span>
            </span>
          ))}
        </span>
      </div>
      <div aria-hidden className="relative ml-8 h-4 text-xs text-muted-foreground">
        {CHECKUPS.map((c, i) => (
          <span
            key={c.on}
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

function GradeLook({ onSay }: { onSay: (words: string) => void }) {
  const device = useDevice()
  const phone = device === "phone"
  return (
    <div className={cn("flex flex-col", phone ? "gap-6" : "gap-8")}>
      <section
        aria-label="Grade"
        className={cn("flex", phone ? "flex-col gap-4" : "items-center gap-10")}
      >
        <div
          className={cn(
            "flex shrink-0 items-baseline-last gap-4",
            !phone && "w-60 flex-col items-start",
          )}
        >
          <span
            className={cn(
              "font-bold tracking-tighter",
              // The line height goes last: a text size resets it.
              phone ? "text-[112px]" : "text-[168px]",
              "leading-[0.8]",
              GREEN_TEXT,
            )}
          >
            {GOTS_PROJECT.grade}
          </span>
          <span className={cn(!phone && "mt-3")}>
            <span className="block text-xl font-semibold">82 of 100</span>
            <span className="block text-[15px] text-muted-foreground">8 more is an A</span>
          </span>
        </div>
        <GradeLadder height={phone ? 176 : 232} />
      </section>
      <div className={cn("grid items-start gap-6", !phone && "grid-cols-2")}>
        <Listed name="What would lift it" count={FINDINGS.length}>
          <RowCard>
            {FINDINGS.map((f) => (
              <LineRow
                key={f.id}
                title={f.t}
                sub={`In ${f.sub}`}
                onClick={() => onSay("Opens the fix, one edit to approve")}
              />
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

/* ---------- Two: where a task's time goes ---------- */

/** The average task's hours each week: waiting to start, with the bots, waiting for you. */
const HOURS = [
  [1.4, 1.9, 9.5],
  [1.5, 1.8, 9.8],
  [1.3, 1.9, 8.9],
  [1.4, 1.6, 9.1],
  [1.2, 1.5, 8],
  [1.1, 1.4, 8.2],
  [1, 1.2, 6.9],
  [0.9, 1, 6.1],
  [0.9, 0.9, 5.4],
  [0.8, 0.8, 4.6],
  [0.7, 0.7, 4],
  [40 / 60, 35 / 60, 3.5],
]
const WEEK_OF = ["Oct 5", "Oct 12", "Oct 19", "Oct 26", "Nov 2", "Nov 9"].concat(
  ["Nov 16", "Nov 23", "Nov 30", "Dec 7", "Dec 14"],
  "This week",
)
/** Green is at work and blue is you, as everywhere in the app. */
const PARTS = [
  { name: "Waiting to start", fill: "bg-muted-foreground/45" },
  { name: "Bots at work", fill: GREEN_FILL },
  { name: "Waiting for you", fill: "bg-info" },
]

const span = (hours: number) => {
  const minutes = Math.round((hours * 60) / 5) * 5
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`
}
const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0)

function TimeLook({ onTask }: { onTask: (id: string) => void }) {
  const device = useDevice()
  const phone = device === "phone"
  const now = HOURS.length - 1
  const [week, setWeek] = useState(now)
  const top = Math.max(...HOURS.map(sum))
  const total = sum(HOURS[week])
  return (
    <div className={cn("flex flex-col", phone ? "gap-6" : "gap-8")}>
      <section aria-label="Time a task takes" className="flex flex-col gap-4">
        <div>
          <p
            className={cn(
              "font-bold tracking-tight tabular-nums",
              phone ? "text-5xl" : "text-7xl",
              "leading-none",
            )}
          >
            {span(total)}
          </p>
          <p className="mt-2 text-[15px] text-muted-foreground">
            From ask to merged, on average. {WEEK_OF[week]}
          </p>
        </div>
        <div aria-hidden className={cn("flex gap-0.5", phone ? "h-12" : "h-16")}>
          {PARTS.map((p, i) => (
            <span
              key={p.name}
              className={cn(
                "min-w-2 rounded-md first:rounded-l-2xl last:rounded-r-2xl motion-safe:transition-[flex-grow]",
                p.fill,
              )}
              style={{ flexGrow: HOURS[week][i], flexBasis: 0 }}
            />
          ))}
        </div>
        <ul className={cn("flex", phone ? "flex-col gap-2" : "gap-10")}>
          {PARTS.map((p, i) => (
            <li key={p.name} className="flex items-center gap-2 text-[15px]">
              <span aria-hidden className={cn("size-2.5 rounded-full", p.fill)} />
              <span className={cn(phone && "flex-1")}>{p.name}</span>
              <span className="font-semibold tabular-nums">{span(HOURS[week][i])}</span>
            </li>
          ))}
        </ul>
      </section>
      <div className={cn("grid items-start gap-6", !phone && "grid-cols-2")}>
        <Listed name="Waiting for you now" count={2}>
          <RowCard>
            {TASKS.filter((t) => t.needs).map((t) => (
              <TaskLineRow key={t.id} task={t} onOpen={() => onTask(t.id)} />
            ))}
          </RowCard>
        </Listed>
        <Listed name="Week by week">
          <Card label="Hours a task took, week by week">
            <div className="flex h-36 items-stretch gap-1">
              {HOURS.map((h, i) => (
                <button
                  key={WEEK_OF[i]}
                  type="button"
                  aria-pressed={i === week}
                  aria-label={`${WEEK_OF[i]}: ${span(sum(h))}`}
                  onClick={() => setWeek(i)}
                  className={cn(
                    "flex min-w-0 flex-1 flex-col-reverse items-center gap-0.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    i !== week && "opacity-45 hover:opacity-80",
                  )}
                >
                  {PARTS.map((p, k) => (
                    <span
                      key={p.name}
                      className={cn("w-full max-w-5 rounded-sm last:rounded-t-md", p.fill)}
                      style={{ height: `${(h[k] / top) * 100}%` }}
                    />
                  ))}
                </button>
              ))}
            </div>
            <p aria-hidden className="mt-2 flex justify-between text-xs text-muted-foreground">
              <span>{WEEK_OF[0]}</span>
              <span>{WEEK_OF[now]}</span>
            </p>
          </Card>
        </Listed>
      </div>
    </div>
  )
}

/* ---------- Three: each bot, and how its last tasks went ---------- */

type Outcome = "clean" | "helped" | "undone"
const went = (marks: string): Outcome[] =>
  [...marks].map((m) => (m === "h" ? "helped" : m === "u" ? "undone" : "clean"))

/** Each bot's last 14 tasks, the latest last. */
const CREW = [
  { id: "hermes", grade: "A", went: went("ccchccccchcccc"), note: "Works alone most of the time" },
  { id: "scout", grade: "B", went: went("hcchcchcccchcc"), note: "Asks before it starts" },
  { id: "courier", grade: "C", went: went("chccuhcchcchcc"), note: "Its checks fail often" },
]
const OUTCOMES: Record<Outcome, { name: string; mark: string }> = {
  clean: { name: "Went through alone", mark: cn("h-full", GREEN_FILL) },
  helped: { name: "Needed you", mark: "h-3/5 bg-info" },
  undone: { name: "Undone later", mark: "h-1/4 bg-destructive" },
}
const count = (all: Outcome[], one: Outcome) => all.filter((o) => o === one).length

function BotsLook({ onSay }: { onSay: (words: string) => void }) {
  const phone = useDevice() === "phone"
  const all = CREW.flatMap((c) => c.went)
  const alone = count(all, "clean")
  return (
    <div className={cn("flex flex-col", phone ? "gap-6" : "gap-8")}>
      <section
        aria-label="Went through alone"
        className={cn("flex gap-4", phone ? "flex-col" : "items-end justify-between gap-10")}
      >
        <div>
          <p
            className={cn(
              "font-bold tracking-tight tabular-nums",
              phone ? "text-7xl" : "text-[112px]",
              "leading-none",
            )}
          >
            {Math.round((alone / all.length) * 100)}%
          </p>
          <p className="mt-2 text-[15px] text-muted-foreground">
            {alone} of the last {all.length} tasks went through without you
          </p>
        </div>
        <ul className={cn("flex flex-wrap gap-x-5 gap-y-2 text-[13px]", !phone && "pb-0.5")}>
          {(Object.keys(OUTCOMES) as Outcome[]).map((o) => (
            <li key={o} className="flex items-center gap-2 whitespace-nowrap">
              <span aria-hidden className="flex h-4 items-end">
                <span className={cn("w-1.5 rounded-full", OUTCOMES[o].mark)} />
              </span>
              {OUTCOMES[o].name}
              <span className="text-muted-foreground tabular-nums">{count(all, o)}</span>
            </li>
          ))}
        </ul>
      </section>
      <div className={cn("grid gap-3", !phone && "grid-cols-3")}>
        {CREW.map((c) => {
          const bot = botById(c.id)
          return (
            <Card key={c.id} label={bot.name} className={cn("gap-4", phone && "p-4")}>
              <div className="flex items-center gap-3">
                <CoinFace coin={bot} size={phone ? 48 : 56} cue={false} />
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-base font-semibold">{bot.name}</h2>
                  <p className="text-[13px] leading-snug text-muted-foreground">{c.note}</p>
                </div>
                <span className={cn("text-4xl font-bold tracking-tight", gradeInk(c.grade))}>
                  {c.grade}
                </span>
              </div>
              <span
                role="img"
                aria-label={(Object.keys(OUTCOMES) as Outcome[])
                  .map((o) => `${OUTCOMES[o].name} ${count(c.went, o)}`)
                  .join(", ")}
                className={cn("flex items-end justify-between", phone ? "h-10" : "h-16")}
              >
                {c.went.map((o, i) => (
                  <span
                    key={i}
                    className={cn("w-[4.5%] max-w-2.5 rounded-full", OUTCOMES[o].mark)}
                  />
                ))}
              </span>
            </Card>
          )
        })}
      </div>
      <Listed name="What needed you most">
        <RowCard>
          <div className={cn("grid", !phone && "grid-cols-3")}>
            {FINDINGS.map((f) => (
              <LineRow
                key={f.id}
                title={f.t}
                sub={`In ${f.sub}`}
                onClick={() => onSay("Opens the fix, one edit to approve")}
              />
            ))}
          </div>
        </RowCard>
      </Listed>
    </div>
  )
}
