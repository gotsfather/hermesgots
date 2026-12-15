/**
 * The pieces of the Routines board: the card for a routine that keeps failing, the hero for what runs
 * next, a row in one of the home's lists, and a fact about one routine. A failing card is red at the
 * edge and quotes the server's own error; the hero leads with the time it runs.
 */
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"
import { botById } from "./bots"
import { CoinFace } from "./coin-face"
import { PillButton } from "./backstage"
import { GREEN_TEXT, RunStrip, type Run } from "./work-marks"

export interface RoutineAct {
  t: string
  dark?: boolean
  label?: string
  go?: () => void
}

function Acts({ acts, size = 34 }: { acts: RoutineAct[]; size?: 34 | 38 | 44 }) {
  return (
    <span className="flex flex-wrap gap-2">
      {acts.map((a) => (
        <PillButton key={a.t} size={size} dark={a.dark} label={a.label} onClick={a.go}>
          {a.t}
        </PillButton>
      ))}
    </span>
  )
}

/** A routine that keeps failing: why, the server's own words, its last runs, and the ways out. */
export function FailCard({
  name,
  sched,
  why,
  error,
  strip,
  stripLabel,
  acts,
  onOpen,
}: {
  name: string
  sched: string
  why: string
  error?: string
  strip: Run[]
  stripLabel: string
  acts: RoutineAct[]
  onOpen?: () => void
}) {
  return (
    <div className="flex flex-col gap-3 rounded-3xl bg-card p-4 ring-[1.5px] ring-destructive/40">
      <button type="button" onClick={onOpen} className="flex flex-col gap-0.5 text-left">
        <span className="text-[13px] font-semibold text-destructive-ink">{why}</span>
        <span className="font-semibold">{name}</span>
        <span className="text-sm text-muted-foreground">{sched}</span>
      </button>
      {error && (
        <p className="rounded-2xl bg-destructive/8 px-3 py-2.5 font-mono text-[13px] text-destructive-ink">
          {error}
        </p>
      )}
      <RunStrip runs={strip} label={stripLabel} height={18} />
      <Acts acts={acts} size={38} />
    </div>
  )
}

/** What runs next: the day and time large, how soon, what it said last time and its last runs. */
export function NextHero({
  device,
  name,
  day,
  clock,
  soon,
  sched,
  saidWhen,
  said,
  line,
  strip,
  onPick,
  acts,
  onOpen,
}: {
  device: "phone" | "tablet" | "desktop"
  name: string
  day: string
  clock: string
  soon: string
  sched: string
  saidWhen: string
  said: string
  line: string
  strip: Run[]
  onPick?: (i: number) => void
  acts: RoutineAct[]
  onOpen?: () => void
}) {
  const phone = device === "phone"
  return (
    <section
      aria-label={`Next up: ${name}`}
      className={cn(
        "flex gap-5 rounded-3xl bg-primary/6 p-5 ring-1 ring-primary/20 dark:bg-success/8 dark:ring-success/25",
        phone ? "flex-col" : "flex-row",
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        className="flex shrink-0 flex-col items-start gap-1 text-left"
        style={{ width: phone ? undefined : device === "tablet" ? 230 : 260 }}
      >
        <span className={cn("text-sm font-semibold", GREEN_TEXT)}>Next up · {day}</span>
        <span
          className="leading-none font-semibold tracking-tight tabular-nums"
          style={{ fontSize: phone ? 56 : 64 }}
        >
          {clock}
        </span>
        <span className="text-sm text-muted-foreground">{soon}</span>
        <span className="mt-2 text-lg font-semibold">{name}</span>
        <span className="text-sm text-muted-foreground">{sched}</span>
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <span className="text-xs font-medium text-muted-foreground">{saidWhen}</span>
        <p className="text-[17px] leading-relaxed">{said}</p>
        <span className="mt-auto flex flex-col gap-2">
          <span className="text-xs text-muted-foreground">{line}</span>
          <RunStrip runs={strip} label={line} height={22} onPick={onPick} />
        </span>
        <Acts acts={acts} size={38} />
      </div>
    </section>
  )
}

/** A row in one of the home's lists: when, the name and its schedule, its last runs and a button. */
export function RoutineRow({
  clock,
  day,
  spin,
  name,
  sub,
  strip,
  faded,
  fresh,
  who,
  acts,
  onOpen,
}: {
  /** The time it runs next, or nothing while it runs, is set up or is paused. */
  clock?: string
  day: string
  spin?: boolean
  name: string
  sub: string
  strip?: Run[]
  faded?: boolean
  fresh?: boolean
  /** A super agent's row wears the bot's face. */
  who?: string
  acts?: RoutineAct[]
  onOpen?: () => void
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 py-2.5",
        faded && "opacity-80",
        fresh && "motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2",
      )}
    >
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <span className="flex w-[76px] shrink-0 flex-col">
          {spin ? (
            <span
              aria-hidden
              className={cn(
                "size-5 rounded-full border-2 border-current/30 border-t-current motion-safe:animate-spin",
                day === "Setting up" ? "text-info" : GREEN_TEXT,
              )}
            />
          ) : (
            clock && <span className="text-lg font-semibold tabular-nums">{clock}</span>
          )}
          <span className="text-xs text-muted-foreground">{day}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            {who && <CoinFace coin={botById(who)} size={20} />}
            <span className="truncate font-semibold">{name}</span>
          </span>
          <span className="block truncate text-sm text-muted-foreground">{sub}</span>
        </span>
      </button>
      {strip && <RunStrip runs={strip} label="Last 8 runs" height={16} />}
      {acts && <Acts acts={acts} />}
    </div>
  )
}

/** One fact about a routine on its page: what it is, its value and a line under it. */
export function RoutineFact({ name, value, note }: { name: string; value: ReactNode; note?: string }) {
  return (
    <div className="flex flex-col gap-0.5 py-2.5">
      <span className="text-xs font-medium text-muted-foreground">{name}</span>
      <span className="font-semibold">{value}</span>
      {note && <span className="text-sm text-muted-foreground">{note}</span>}
    </div>
  )
}
