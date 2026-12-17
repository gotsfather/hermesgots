/**
 * The pieces of the Meetings board: the dark Record card, a meeting on its way with its steps, a
 * to-do from a meeting, a meeting's card with its topic strip and tally, and the strip of how a
 * meeting went with each moment pinned where it was said.
 */
import { CheckIcon, ChevronDownIcon, LoaderCircleIcon, UploadIcon } from "lucide-react"
import type { ReactNode } from "react"

import { morphOnClick } from "@/lib/motion"
import { cn } from "@/lib/utils"
import { useDevice, type Device } from "./responsive"
import { PillButton } from "./page-frame"
import {
  KIND,
  KIND_ORDER,
  ownerOf,
  stamp,
  topicTint,
  type Moment,
  type MomentKind,
  type Topic,
} from "./meetings-data"
import { GREEN_FILL, GREEN_TEXT } from "./work-marks"

/** The size of the record button: largest where a thumb presses it, smallest under a mouse. */
export const RECORD_SIZE: Record<Device, number> = { phone: 72, tablet: 64, desktop: 56 }

/**
 * Record across the top of the page, on the inverse surface so it reads as the one thing to do here.
 * The bot and the project it files into sit beside it; Upload is the second way in.
 */
export function RecordCard({
  bot,
  line,
  project,
  onRecord,
  onUpload,
  onBot,
  onProject,
  off,
}: {
  bot: string
  line: string
  project: string
  /** The host can't transcribe: Record is shown off, and pressing it says why. */
  off?: boolean
  onRecord?: () => void
  onUpload?: () => void
  onBot?: () => void
  onProject?: () => void
}) {
  const device = useDevice()
  const phone = device === "phone"
  const size = RECORD_SIZE[device]
  const chip =
    "inline-flex h-11 items-center gap-1 rounded-full bg-background/12 px-3 text-sm font-medium hover:bg-background/20 whitespace-nowrap"
  return (
    <section
      aria-label="Record a meeting"
      className={cn(
        "ink-card flex gap-4 rounded-[28px] bg-foreground text-background",
        phone ? "flex-col p-5" : "items-center px-[22px] py-[18px]",
      )}
    >
      <div className={cn("flex items-center gap-4", !phone && "min-w-0 flex-1")}>
        <button
          type="button"
          aria-label="Start recording"
          aria-disabled={off || undefined}
          onClick={onRecord}
          className={cn(
            "relative inline-flex shrink-0 items-center justify-center rounded-full bg-destructive ring-4 ring-background/15 hover:bg-destructive/90",
            off && "opacity-50 hover:bg-destructive",
          )}
          style={{ width: size, height: size }}
        >
          <span aria-hidden className="size-[38%] rounded-full bg-background" />
        </button>
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className={cn("font-semibold", phone ? "text-2xl" : "text-[22px]")}>
            Record a meeting
          </h2>
          <p className="text-sm text-pretty text-background/70">{line}</p>
        </div>
      </div>
      <div className={cn("flex flex-wrap items-center gap-2", phone && "flex-col items-stretch")}>
        <span className="flex gap-2">
          {onBot && (
            <button
              type="button"
              className={chip}
              onClick={onBot}
              aria-label={`Written up by ${bot}`}
            >
              {bot}
              <ChevronDownIcon aria-hidden className="size-4" />
            </button>
          )}
          <button
            type="button"
            className={chip}
            onClick={onProject}
            aria-label={`Project: ${project}`}
          >
            {project}
            <ChevronDownIcon aria-hidden className="size-4" />
          </button>
        </span>
        <button
          type="button"
          onClick={onUpload}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-background px-4 text-sm font-semibold whitespace-nowrap text-foreground hover:bg-background/90"
        >
          <UploadIcon aria-hidden className="size-4" />
          Upload
        </button>
      </div>
    </section>
  )
}

export interface Step {
  t: string
  /** How far along it is, 0 to 1. */
  fill: number
  now?: boolean
  done?: boolean
}

/**
 * A meeting still on its way: its steps as bars, what it is doing now in words, and the one thing to
 * press when it stopped or never left this device.
 */
export function WorkCard({
  title,
  sub,
  state,
  steps,
  failed,
  local,
  spin,
  act,
  onAct,
  onOpen,
}: {
  title: string
  sub: string
  state: string
  steps: Step[]
  failed?: boolean
  /** Recorded here and not sent yet. */
  local?: boolean
  spin?: boolean
  act?: string
  onAct?: () => void
  onOpen?: () => void
}) {
  return (
    <article
      className={cn(
        "flex flex-col gap-3 rounded-3xl p-4",
        failed ? "bg-destructive/5 ring-[1.5px] ring-destructive/35" : "bg-card ring-1 ring-border",
      )}
    >
      <button
        type="button"
        onClick={morphOnClick(onOpen)}
        className="m-morph flex flex-col gap-0.5 text-left"
      >
        <span className="font-semibold">{title}</span>
        <span className="text-sm text-muted-foreground">{sub}</span>
      </button>
      {steps.length > 0 && (
        <div className="flex gap-2">
          {steps.map((s) => (
            <span key={s.t} className="flex flex-1 flex-col gap-1">
              <span className="h-1.5 overflow-hidden rounded-full bg-muted">
                <span
                  className={cn(
                    "block h-full rounded-full motion-safe:transition-[width] motion-safe:duration-500",
                    s.now && failed ? "bg-destructive" : GREEN_FILL,
                  )}
                  style={{ width: `${Math.round(s.fill * 100)}%` }}
                />
              </span>
              <span
                className={cn(
                  "text-xs",
                  s.now ? "font-semibold" : "text-muted-foreground",
                  s.now && (failed ? "text-destructive-ink" : GREEN_TEXT),
                  s.done && "text-foreground/75",
                )}
              >
                {s.t}
              </span>
            </span>
          ))}
        </div>
      )}
      <span className="flex items-center justify-between gap-2">
        <span
          className={cn(
            "flex items-center gap-1.5 text-sm font-medium",
            failed ? "text-destructive-ink" : local ? "text-foreground/75" : GREEN_TEXT,
          )}
        >
          {spin && <LoaderCircleIcon aria-hidden className="size-4 motion-safe:animate-spin" />}
          {state}
        </span>
        {act && (
          <PillButton dark size={38} onClick={onAct} label={`${act}: ${title}`}>
            {act}
          </PillButton>
        )}
      </span>
    </article>
  )
}

/** One to-do from a meeting: a tick, who it's for, and the meeting and moment it came from. */
export function TodoRow({
  todo,
  from,
  canStart,
  onTick,
  onOpen,
  onStart,
}: {
  todo: Moment
  from: string
  canStart?: boolean
  onTick?: () => void
  onOpen?: () => void
  onStart?: () => void
}) {
  return (
    <div className={cn("flex items-center gap-2 py-1.5", !onTick && "pl-2")}>
      {onTick && (
        <button
          type="button"
          aria-label={`Mark done: ${todo.t}`}
          onClick={onTick}
          className="group inline-flex size-11 shrink-0 items-center justify-center rounded-full"
        >
          <span className="inline-flex size-6 items-center justify-center rounded-full ring-[1.5px] ring-info group-hover:bg-info/10">
            <CheckIcon
              aria-hidden
              className="size-3.5 text-info opacity-0 group-hover:opacity-100"
            />
          </span>
        </button>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="font-medium">{todo.t}</span>
        <span className="flex flex-wrap items-center gap-2 text-sm">
          <span className={todo.owner ? "text-foreground/80" : "text-muted-foreground"}>
            {ownerOf(todo)}
          </span>
          <button
            type="button"
            onClick={morphOnClick(onOpen)}
            className="m-morph group/chip -my-2 inline-flex h-11 max-w-full items-center"
          >
            <span className="inline-flex h-7 max-w-full items-center gap-1.5 rounded-full bg-muted px-2.5 text-[13px] group-hover/chip:bg-accent">
              <span className="truncate">{from}</span>
              {todo.at >= 0 && (
                <span className="font-mono text-xs text-muted-foreground">{stamp(todo.at)}</span>
              )}
            </span>
          </button>
        </span>
      </div>
      {canStart && (
        <PillButton onClick={onStart} label={`Start a Code session: ${todo.t}`}>
          Start
        </PillButton>
      )}
    </div>
  )
}

/** How many decisions, to-dos and open questions a meeting left, each in its own colour. */
export function Tally({ moments, className }: { moments: Moment[]; className?: string }) {
  return (
    <span className={cn("flex flex-wrap gap-1.5", className)}>
      {KIND_ORDER.map((k) => {
        const n = moments.filter((m) => m.k === k).length
        if (!n) return null
        const look = KIND[k]
        const Icon = look.icon
        return (
          <span
            key={k}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium",
              look.soft,
              look.text,
            )}
          >
            <Icon aria-hidden className="size-3.5" />
            {n} {n === 1 ? look.one : look.many}
          </span>
        )
      })}
    </span>
  )
}

/** A meeting's topics as one thin bar, each as wide as the time it took. */
export function TopicBar({ topics, className }: { topics: Topic[]; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("flex h-1.5 gap-[3px] overflow-hidden rounded-full", className)}
    >
      {topics.map((tp, i) => (
        <span
          key={tp.t}
          className={cn("h-full rounded-full", topicTint(i))}
          style={{ flex: tp.e - tp.s }}
        />
      ))}
    </span>
  )
}

/** A meeting on the home: when and how long, its title, two lines of summary, its strip and tally. */
export function MeetingCard({
  meta,
  title,
  summary,
  topics,
  moments,
  fresh,
  onOpen,
}: {
  meta: string
  title: string
  summary: string
  topics: Topic[]
  moments: Moment[]
  fresh?: boolean
  onOpen?: () => void
}) {
  return (
    <button
      type="button"
      onClick={morphOnClick(onOpen)}
      className={cn(
        "m-morph flex flex-col gap-2.5 rounded-3xl bg-card p-4 text-left ring-1 ring-border hover:bg-accent/40",
        fresh && "motion-safe:animate-in motion-safe:fade-in",
      )}
    >
      <span className="text-sm text-muted-foreground">{meta}</span>
      <span className="text-[17px] font-semibold">{title}</span>
      <span className="line-clamp-2 text-sm text-foreground/75">{summary}</span>
      <TopicBar topics={topics} />
      <Tally moments={moments} />
    </button>
  )
}

/**
 * How a meeting went: its topics as blocks along the bottom, and each moment pinned above the second
 * it was said. A block opens its topic, a pin opens the transcript at its moment.
 */
export function HowItWent({
  len,
  topics,
  moments,
  wide,
  onTopic,
  onMoment,
}: {
  len: number
  topics: Topic[]
  moments: Moment[]
  wide: boolean
  onTopic?: (i: number) => void
  onMoment?: (m: Moment) => void
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="relative h-[30px]">
        {moments
          .filter((m) => m.at >= 0)
          .map((m) => {
            const look = KIND[m.k]
            const Icon = look.icon
            const left = Math.min(97, Math.max(3, (m.at / len) * 100))
            return (
              <button
                key={`${m.k}${m.at}${m.t}`}
                type="button"
                aria-label={`${look.name} at ${stamp(m.at)}: ${m.t}`}
                onClick={() => onMoment?.(m)}
                className={cn(
                  "absolute top-0 inline-flex size-[26px] -translate-x-1/2 items-center justify-center rounded-full text-background ring-2 ring-background",
                  look.fill,
                )}
                style={{ left: `${left}%` }}
              >
                <Icon aria-hidden className="size-3.5" />
              </button>
            )
          })}
      </div>
      <div className="flex h-10 gap-[3px]">
        {topics.map((tp, i) => (
          <button
            key={tp.t}
            type="button"
            aria-label={`${tp.t}, ${stamp(tp.s)} to ${stamp(tp.e)}`}
            onClick={() => onTopic?.(i)}
            className={cn(
              "min-w-0 truncate rounded-xl px-2 text-left text-xs font-medium",
              topicTint(i, "block"),
              i % 2 ? GREEN_TEXT : "text-foreground",
            )}
            style={{ flex: tp.e - tp.s }}
          >
            {wide ? tp.t : ""}
          </button>
        ))}
      </div>
      <span className="flex justify-between font-mono text-xs text-muted-foreground">
        <span>00:00</span>
        <span>{stamp(len)}</span>
      </span>
    </div>
  )
}

/** One of Decided, To do and Left open on a meeting's page: its moments, each with its time. */
export function MomentSection({
  kind,
  items,
  children,
}: {
  kind: MomentKind
  items: { m: Moment; extra?: ReactNode; onOpen?: () => void }[]
  children?: ReactNode
}) {
  const look = KIND[kind]
  const Icon = look.icon
  if (!items.length) return null
  return (
    <section aria-label={look.name} className="flex flex-col gap-1">
      <h2 className={cn("flex items-center gap-2 text-[15px] font-semibold", look.text)}>
        <span
          aria-hidden
          className={cn(
            "inline-flex size-5 items-center justify-center rounded-full text-background",
            look.fill,
          )}
        >
          <Icon className="size-3" />
        </span>
        {look.name}
        <span className="font-medium text-muted-foreground tabular-nums">{items.length}</span>
      </h2>
      <div className="flex flex-col divide-y divide-border">
        {items.map(({ m, extra, onOpen }) => (
          <div key={m.t + m.at} className="flex items-center gap-3 py-2">
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span>{m.t}</span>
              <span className="flex items-center gap-2 text-sm">
                {m.at >= 0 ? (
                  <button
                    type="button"
                    onClick={onOpen}
                    aria-label={`Go to ${stamp(m.at)} in the meeting`}
                    className="-my-2 -ml-1 inline-flex h-11 items-center rounded-lg px-1 font-mono text-[13px] text-muted-foreground hover:bg-accent"
                  >
                    {stamp(m.at)}
                  </button>
                ) : (
                  <span className="text-[13px] text-muted-foreground">No source</span>
                )}
                {kind === "todo" && (
                  <span className={m.owner ? "text-foreground/75" : "text-muted-foreground"}>
                    {ownerOf(m)}
                  </span>
                )}
              </span>
            </span>
            {extra}
          </div>
        ))}
      </div>
      {children}
    </section>
  )
}
