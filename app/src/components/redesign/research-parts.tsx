/**
 * The pieces of the Research board: the ask box with the kinds as chips, the card for a brief, an
 * outline or a mission that stopped, the card for one being read or written, a library card that
 * previews the answer, the claim number after a sentence, a verdict, a comparison's scores and the
 * stages down a mission's page. Each kind wears its own tone, the same on every piece.
 */
import { ArrowUpIcon, CheckIcon, LoaderCircleIcon, SparklesIcon } from "lucide-react"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"
import { PillButton } from "./backstage"
import type { Device } from "./device-frame"
import { KINDS, KIND_ORDER, SOON, VERDICT_TONE, type Kind, type Verdict } from "./research-data"
import { GREEN_FILL, GREEN_TEXT } from "./work-marks"

export interface ResearchAct {
  t: string
  dark?: boolean
  label?: string
  go?: () => void
}

function Acts({ acts }: { acts: ResearchAct[] }) {
  return (
    <span className="flex flex-wrap gap-2">
      {acts.map((a) => (
        <PillButton key={a.t} size={44} dark={a.dark} label={a.label} onClick={a.go} className="px-5 text-[15px]">
          {a.t}
        </PillButton>
      ))}
    </span>
  )
}

/** A mission's kind, as a small pill in its tone. */
export function KindPill({ kind, big, className }: { kind: Kind; big?: boolean; className?: string }) {
  const K = KINDS[kind]
  const Icon = K.icon
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full font-semibold",
        big ? "h-[26px] px-2.5 text-[13px]" : "h-6 px-2.5 text-xs",
        K.soft,
        K.text,
        className,
      )}
    >
      <Icon aria-hidden className={big ? "size-[13px]" : "size-3"} />
      {K.short}
    </span>
  )
}

/**
 * The ask box on top of the page: what you want to find out, large, the start button, the kinds as
 * chips, and the line that says nothing is read before you check the brief. The three kinds no host
 * runs yet are outlined and say Soon.
 */
export function AskCard({
  device,
  value,
  kind,
  note,
  onChange,
  onKind,
  onStart,
  onSoon,
}: {
  device: Device
  value: string
  kind: Kind
  note: string
  onChange?: (v: string) => void
  onKind?: (k: Kind) => void
  onStart?: () => void
  onSoon?: (name: string) => void
}) {
  const phone = device === "phone"
  const typed = value.trim().length > 0
  return (
    <section
      aria-label="New research"
      className={cn(
        "flex flex-col gap-4 rounded-[28px] bg-foreground text-background",
        phone ? "p-[18px]" : "px-[26px] py-6",
      )}
    >
      <form
        className="flex items-center gap-2.5"
        onSubmit={(e) => {
          e.preventDefault()
          onStart?.()
        }}
      >
        <input
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          placeholder={KINDS[kind].ex}
          aria-label={`What do you want to find out? ${KINDS[kind].name}`}
          className={cn(
            "min-w-0 flex-1 bg-transparent font-medium tracking-tight outline-none placeholder:text-background/50",
            phone ? "text-xl" : "text-2xl",
          )}
        />
        <button
          type="submit"
          aria-label="Start research"
          className={cn(
            "inline-flex size-[52px] shrink-0 items-center justify-center rounded-full text-foreground",
            typed ? "bg-background" : "bg-background/30",
          )}
        >
          <ArrowUpIcon aria-hidden className="size-[22px]" strokeWidth={2.4} />
        </button>
      </form>
      <div role="radiogroup" aria-label="Kind of research" className="-mx-1 flex gap-1.5 overflow-x-auto px-1">
        {KIND_ORDER.map((k) => {
          const on = k === kind
          const Icon = KINDS[k].icon
          return (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={KINDS[k].name}
              onClick={() => onKind?.(k)}
              className={cn(
                "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium",
                on ? "bg-background text-foreground" : "bg-background/10 text-background/85",
              )}
            >
              <Icon aria-hidden className="size-[15px]" />
              {KINDS[k].short}
            </button>
          )
        })}
        {SOON.map((t) => (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={false}
            aria-label={`${t}, coming soon`}
            onClick={() => onSoon?.(t)}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-background/50 ring-[1.5px] ring-background/25 ring-inset"
          >
            <SparklesIcon aria-hidden className="size-[15px]" />
            {t}
            <span className="text-xs opacity-80">· Soon</span>
          </button>
        ))}
      </div>
      <p className="text-sm leading-snug text-background/65">{note}</p>
    </section>
  )
}

export type NeedKind = "brief" | "scope" | "failed"

/**
 * A mission that waits on you, as a card you can act on without opening it: the brief to confirm,
 * the outline and its kinds of source to approve, or the host's own words when it stopped.
 */
export function NeedCard({
  need,
  kind,
  title,
  sub,
  facts,
  outline,
  looks,
  error,
  acts,
  fresh,
  onOpen,
}: {
  need: NeedKind
  kind: Kind
  title: string
  sub: string
  facts?: [string, string][]
  outline?: string[]
  looks?: string[]
  error?: string
  acts: ResearchAct[]
  fresh?: boolean
  onOpen?: () => void
}) {
  const failed = need === "failed"
  const what = need === "brief" ? "Brief to review" : need === "scope" ? "Outline to review" : "It stopped"
  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-[22px] p-[18px]",
        failed ? "bg-destructive/5 ring-[1.5px] ring-destructive/35" : "bg-card ring-[1.5px] ring-info/35",
        fresh && "motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4",
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Open ${title}, ${what}`}
        className="flex flex-col gap-1.5 text-left"
      >
        <span className="flex items-center gap-2">
          <KindPill kind={kind} />
          <span className={cn("text-[13px] font-semibold", failed ? "text-destructive-ink" : "text-info")}>
            {what}
          </span>
        </span>
        <span className="text-lg leading-tight font-semibold tracking-tight">{title}</span>
        <span className="text-[13px] text-muted-foreground">{sub}</span>
      </button>
      {facts && facts.length > 0 && (
        <span className="flex flex-col gap-2 rounded-2xl bg-muted/60 px-3.5 py-3">
          {facts.map(([k, v]) => (
            <span key={k} className="flex flex-col gap-px">
              <span className="text-xs font-semibold text-muted-foreground">{k}</span>
              <span className="text-[15px] leading-snug">{v}</span>
            </span>
          ))}
        </span>
      )}
      {outline && outline.length > 0 && (
        <>
          <ol className="flex flex-col gap-[7px] rounded-2xl bg-muted/60 px-3.5 py-3">
            {outline.map((o, i) => (
              <li key={i} className="flex gap-2.5 text-[15px] leading-snug">
                <span className="w-[18px] shrink-0 pt-px font-mono text-[13px] text-muted-foreground">{i + 1}</span>
                {o}
              </li>
            ))}
          </ol>
          {looks && (
            <span className="flex flex-wrap gap-1.5">
              {looks.map((l) => (
                <span key={l} className="inline-flex h-[26px] items-center rounded-full bg-muted px-2.5 text-[13px] text-foreground/80">
                  {l}
                </span>
              ))}
            </span>
          )}
        </>
      )}
      {error && <p className="font-mono text-[13px] leading-normal text-destructive-ink">{error}</p>}
      <Acts acts={acts} />
    </div>
  )
}

export interface StepBar {
  t: string
  /** How far through this stage, from 0 to 100. */
  fill: number
  now: boolean
  done: boolean
}

/** A mission being read or written: its kind, the stages as bars, and the host's own count. */
export function WorkCard({
  kind,
  title,
  sub,
  meter,
  steps,
  fresh,
  onOpen,
}: {
  kind: Kind
  title: string
  sub: string
  meter: string
  steps: StepBar[]
  fresh?: boolean
  onOpen?: () => void
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Open ${title}, ${meter}`}
      className={cn(
        "flex flex-col gap-3 rounded-[22px] bg-card p-4 text-left ring-1 ring-border hover:bg-accent/40",
        fresh && "motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4",
      )}
    >
      <span className="flex w-full items-start gap-2.5">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate font-semibold">{title}</span>
          <span className="text-[13px] text-muted-foreground">
            {KINDS[kind].short} · {sub}
          </span>
        </span>
        <LoaderCircleIcon aria-hidden className={cn("size-[18px] shrink-0 motion-safe:animate-spin", GREEN_TEXT)} />
      </span>
      <span aria-hidden className="flex w-full gap-1">
        {steps.map((s) => (
          <span key={s.t} className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="h-1.5 overflow-hidden rounded-full bg-muted">
              <span
                className={cn("block h-full motion-safe:transition-[width] motion-safe:duration-500", GREEN_FILL)}
                style={{ width: `${s.done ? 100 : s.now ? s.fill : 0}%` }}
              />
            </span>
            <span
              className={cn(
                "truncate text-xs",
                s.now ? cn("font-semibold", GREEN_TEXT) : s.done ? "text-foreground/75" : "text-muted-foreground",
              )}
            >
              {s.t}
            </span>
          </span>
        ))}
      </span>
      <span className={cn("font-mono text-[13px]", GREEN_TEXT)}>{meter}</span>
    </button>
  )
}

/** A verdict in one word or two, on its own tone. */
export function VerdictPill({ verdict, big }: { verdict: Verdict; big?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center self-start rounded-full font-semibold text-background",
        big ? "h-10 px-4 text-lg font-bold tracking-tight" : "h-6 px-2.5 text-xs",
        VERDICT_TONE[verdict],
      )}
    >
      {verdict}
    </span>
  )
}

/** A finished mission in the library, previewing its answer: the verdict, the pick, the funnel. */
export function LibraryCard({
  kind,
  title,
  sum,
  line,
  meta,
  verdict,
  fresh,
  onOpen,
}: {
  kind: Kind
  title: string
  sum: string
  line: string
  meta: string
  verdict?: Verdict
  fresh?: boolean
  onOpen?: () => void
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Open ${title}`}
      className={cn(
        "flex flex-col gap-2.5 rounded-[22px] bg-muted/40 p-[18px] text-left ring-1 ring-border hover:bg-accent/50",
        fresh && "motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4",
      )}
    >
      <span className="flex w-full items-center gap-2">
        <KindPill kind={kind} />
        <span className="flex-1" />
        {verdict && <VerdictPill verdict={verdict} />}
      </span>
      <span className="text-lg leading-tight font-semibold tracking-tight">{title}</span>
      <span className="line-clamp-3 text-sm leading-normal text-foreground/75">{sum}</span>
      <span className="text-[13px] font-medium text-foreground/85">{line}</span>
      <span className="text-xs text-muted-foreground">{meta}</span>
    </button>
  )
}

/** The number of the claim a sentence came from, right after it. It opens the claim. */
export function ClaimChip({ n, onClick, className }: { n: string; onClick?: () => void; className?: string }) {
  return (
    <button
      type="button"
      aria-label={`Claim ${n}`}
      onClick={onClick}
      className={cn(
        "inline-flex h-[22px] items-center rounded-full bg-muted px-[7px] align-[2px] font-mono text-[11px] text-foreground/75 hover:bg-accent",
        className,
      )}
    >
      {n}
    </button>
  )
}

/** A comparison's options scored against what matters: five dots each, the pick in purple. */
export function ScoreTable({
  opts,
  crit,
  best,
}: {
  opts: string[]
  crit: [string, number[]][]
  best: number
}) {
  const cols = { gridTemplateColumns: `1.2fr repeat(${opts.length}, 1fr)` }
  return (
    <div
      role="table"
      aria-label="Options scored against what matters"
      className="flex flex-col gap-0.5 overflow-x-auto rounded-[18px] bg-card p-3"
    >
      <span role="row" className="grid gap-2 pt-1 pb-2" style={cols}>
        <span role="columnheader" />
        {opts.map((o, i) => (
          <span
            key={o}
            role="columnheader"
            className={cn("text-sm", i === best ? "font-bold text-merged" : "font-medium text-foreground/80")}
          >
            {o}
          </span>
        ))}
      </span>
      {crit.map(([k, scores]) => (
        <span key={k} role="row" className="grid items-center gap-2 border-t border-border py-2" style={cols}>
          <span role="rowheader" className="text-sm text-foreground/75">
            {k}
          </span>
          {scores.map((n, i) => (
            <span key={i} role="cell" aria-label={`${opts[i]}: ${n} of 5`} className="flex gap-[3px]">
              {[1, 2, 3, 4, 5].map((d) => (
                <span
                  key={d}
                  aria-hidden
                  className={cn(
                    "size-2.5 rounded-full",
                    d > n ? "bg-muted" : i === best ? "bg-merged" : "bg-muted-foreground/60",
                  )}
                />
              ))}
            </span>
          ))}
        </span>
      ))}
    </div>
  )
}

export interface StageRow {
  t: string
  sub?: string
  done: boolean
  now: boolean
  /** Who the stage waits on now: you, the host, or nobody because it stopped. */
  tone?: "you" | "stopped"
}

/** A mission's stages down its page: ticked when done, the one it is on in ink, blue or red. */
export function StageList({ steps }: { steps: StageRow[] }) {
  return (
    <ol aria-label="Stages" className="flex flex-col gap-1 rounded-[22px] bg-muted/50 p-[18px]">
      {steps.map((s, i) => (
        <li key={s.t} className="flex gap-3 py-1.5" aria-current={s.now ? "step" : undefined}>
          <span
            aria-hidden
            className={cn(
              "inline-flex size-7 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold",
              s.done
                ? cn(GREEN_FILL, "text-background")
                : s.now
                  ? s.tone === "stopped"
                    ? "bg-destructive text-background"
                    : s.tone === "you"
                      ? "bg-info text-background"
                      : "bg-foreground text-background"
                  : "bg-muted text-muted-foreground",
            )}
          >
            {s.done ? <CheckIcon className="size-3.5" strokeWidth={3} /> : i + 1}
          </span>
          <span className="flex flex-col gap-0.5 pt-1">
            <span
              className={cn(
                "text-[15px]",
                s.now
                  ? cn("font-semibold", s.tone === "stopped" && "text-destructive-ink")
                  : s.done
                    ? "text-foreground/75"
                    : "text-muted-foreground",
              )}
            >
              {s.t}
            </span>
            {s.sub && (
              <span
                className={cn(
                  "text-[13px] leading-snug",
                  s.tone === "stopped" ? "text-destructive-ink" : s.tone === "you" ? "text-info" : "text-muted-foreground",
                )}
              >
                {s.sub}
              </span>
            )}
          </span>
        </li>
      ))}
    </ol>
  )
}

/** A labelled block of a mission's side column. */
export function SideCard({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex flex-col gap-2.5 rounded-[22px] bg-muted/50 p-4", className)}>{children}</div>
}
