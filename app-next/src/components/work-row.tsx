/**
 * One stretch of a reply's work: the thinking and calls between the bot's words, as one block. It
 * stays open while the bot works and folds to one line once words come, unless you opened or closed
 * it yourself. Open, every step shows what it did in one tap: a thought in its own words, a command
 * with what ran and what came back, an edit as its diff.
 */
import {
  ChevronRightIcon,
  FilePenLineIcon,
  FileTextIcon,
  GlobeIcon,
  LightbulbIcon,
  SearchIcon,
  SquareIcon,
  SquareTerminalIcon,
  WrenchIcon,
  type LucideIcon,
} from "lucide-react"
import { useState } from "react"

import { Spinner } from "@/components/ui/spinner"
import type { DiffLine, Step, StepKind } from "@/chat-next/rows"
import { fileNameOf } from "@/lib/media-kind"
import { cn } from "@/lib/utils"
import { LineDiff } from "./work-marks"

/** While it works, the block shows this many of its latest steps, with the rest a tap above. */
const LATEST = 4
/** Lines of output or diff a step shows before "Show all": 8 on a phone, 12 from `md` up. */
const PHONE_LINES = 8
const WIDE_LINES = 12
/** A folded run lists this many files and searches before "and N more". */
const ITEMS = 8

const ICON: Record<StepKind, LucideIcon> = {
  thought: LightbulbIcon,
  command: SquareTerminalIcon,
  edit: FilePenLineIcon,
  read: FileTextIcon,
  search: SearchIcon,
  web: GlobeIcon,
  other: WrenchIcon,
}

const steps = (n: number) => `${n} ${n === 1 ? "step" : "steps"}`

interface WorkRowProps {
  /** Done, how long it worked ("Worked for 48s") or what it did; at work, what it is doing. */
  title: string
  /** The folded line under the title: how many steps it took and how many failed. */
  sub?: string
  /** The lines its edits added and removed, beside the title once it is done. */
  added?: number
  removed?: number
  steps: Step[]
  done?: boolean
  stopped?: boolean
  /** Open when it first draws, as a story shows it. Work under way always opens. */
  defaultOpen?: boolean
}

export function WorkRow({
  title,
  sub,
  added,
  removed,
  steps: all,
  done,
  stopped,
  defaultOpen,
}: WorkRowProps) {
  // Your own tap wins; until then it is open while at work and folds once the work is over.
  const [chosen, setChosen] = useState<boolean>()
  const open = chosen ?? (!!defaultOpen || !done)
  const [earlier, setEarlier] = useState(false)
  const n = all.length
  const latest = all.at(-1)
  const line = stopped
    ? `You stopped it after ${steps(n)}`
    : !done
      ? latest?.kind === "thought"
        ? "Thinking…"
        : (latest?.t ?? "Starting")
      : sub
  const hidden = !done && !earlier && n > LATEST ? n - LATEST : 0
  return (
    <div className="flex flex-col gap-2.5">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setChosen(!open)}
        className="-mx-2 flex min-h-12 items-center gap-3 rounded-xl px-2 text-left hover:bg-accent/60"
      >
        <span aria-hidden className="flex w-10 shrink-0 justify-center">
          <HeadMark done={!!done} stopped={!!stopped} last={latest} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] leading-snug font-semibold">{title}</span>
          {line && (
            <span className="block truncate text-[13px] leading-snug text-muted-foreground">
              {line}
            </span>
          )}
        </span>
        {done && (added || removed) ? (
          <LineDiff add={added ?? 0} rem={removed ?? 0} className="shrink-0" />
        ) : null}
        <ChevronRightIcon
          aria-hidden
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none",
            open && "rotate-90",
          )}
        />
      </button>
      {open && n > 0 && (
        <div className="flex flex-col gap-3.5 pl-2">
          {hidden > 0 && (
            <button
              type="button"
              onClick={() => setEarlier(true)}
              className="-my-2 ml-7 h-11 self-start rounded-full px-2 text-[13px] font-medium whitespace-nowrap text-muted-foreground hover:bg-accent"
            >
              Show {steps(hidden).replace("step", "earlier step")}
            </button>
          )}
          <ol className="m-0 flex list-none flex-col gap-3.5 p-0">
            {all.slice(hidden).map((step, i) => (
              <StepItem key={hidden + i} step={step} last={hidden + i === n - 1} />
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}

/** The mark beside the block's title: a spinner at work, a square once stopped, else the mark of
 * its last step, so the folded block ends the way the open rail does. */
function HeadMark({ done, stopped, last }: { done: boolean; stopped: boolean; last?: Step }) {
  if (stopped) return <SquareIcon className="size-4 text-muted-foreground" />
  if (!done) return <Spinner className="text-(--hub)" />
  return last ? <Mark step={{ ...last, running: false }} /> : null
}

/** Where a step sits on the rail: its mark, and the line down to the next step unless it is the last. */
function StepItem({ step, last }: { step: Step; last: boolean }) {
  return (
    <li className="relative flex min-w-0 gap-3">
      {!last && (
        <span aria-hidden className="absolute top-[22px] -bottom-3.5 left-[11px] w-0.5 bg-border" />
      )}
      <span aria-hidden className="relative flex h-[22px] w-6 shrink-0 items-center justify-center">
        <Mark step={step} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <StepBody step={step} />
      </div>
    </li>
  )
}

/** Each kind of step has its own mark: a hollow violet ring for a thought, a dot for a look, a dark
 * square for a command (red once it fails), a green one for an edit, a pulse for the step at work. */
function Mark({ step }: { step: Step }) {
  if (step.running)
    return (
      <span className="size-[18px] animate-pulse rounded-full bg-(--hub) ring-4 ring-(--hub)/20 motion-reduce:animate-none" />
    )
  if (step.kind === "thought")
    return <span className="size-2.5 rounded-full border-2 border-thought bg-background" />
  if (step.kind === "command" || step.kind === "edit" || step.kind === "other") {
    const Icon = ICON[step.kind]
    return (
      <span
        className={cn(
          "flex size-[18px] items-center justify-center rounded-md text-white",
          step.failed
            ? "bg-destructive-ink"
            : step.kind === "edit"
              ? "bg-success-ink"
              : step.kind === "command"
                ? "bg-terminal ring-1 ring-border"
                : "bg-muted-foreground",
        )}
      >
        <Icon className="size-[11px]" strokeWidth={2.5} />
      </span>
    )
  }
  return (
    <span
      className={cn(
        "size-2 rounded-full",
        step.failed ? "bg-destructive-ink" : "bg-muted-foreground/60",
      )}
    />
  )
}

function StepBody({ step }: { step: Step }) {
  switch (step.kind) {
    case "thought":
      return <Thought text={step.t} />
    case "command":
      return <Command step={step} />
    case "edit":
      return <Edit step={step} />
    default:
      return (
        <>
          <span className="text-sm leading-[22px] break-words text-muted-foreground">{step.t}</span>
          {step.items?.length ? (
            <Items items={step.items} />
          ) : (
            step.input && <Mono className="line-clamp-3 text-muted-foreground">{step.input}</Mono>
          )}
          <Notes step={step} />
        </>
      )
  }
}

/** A thought, in the bot's own words: violet italics, three lines, then the rest a tap away. */
function Thought({ text }: { text: string }) {
  const [all, setAll] = useState(false)
  const long = text.length > 240 || text.split("\n").length > 3
  return (
    <>
      <p
        className={cn(
          "m-0 text-[15px] leading-normal break-words whitespace-pre-wrap text-thought italic",
          long && !all && "line-clamp-3",
        )}
      >
        {text}
      </p>
      {long && <MoreButton onClick={() => setAll(!all)}>{all ? "Less" : "More"}</MoreButton>}
    </>
  )
}

/** A dark card: what ran, its exit code when it failed, and the end of what it printed. */
function Command({ step }: { step: Step }) {
  const [all, setAll] = useState(false)
  const out = step.output ?? []
  const bad = step.exit !== undefined && step.exit !== 0
  const shown = all ? out : out.slice(-WIDE_LINES)
  // The lines a phone leaves out of the wide view's twelve: the first ones of the tail.
  const phoneHides = all ? 0 : Math.max(0, shown.length - PHONE_LINES)
  return (
    <>
      <div className="overflow-hidden rounded-xl bg-terminal text-terminal-foreground">
        <div
          className={cn(
            "flex min-w-0 items-center gap-2 px-3 pt-2.5",
            shown.length > 0 ? "pb-0" : "pb-2.5",
          )}
        >
          <span className="min-w-0 flex-1 font-mono text-[13px] leading-5 break-words">
            {step.input ? (
              <>
                <span aria-hidden className="text-terminal-prompt">
                  ${" "}
                </span>
                {step.input}
              </>
            ) : (
              step.t
            )}
          </span>
          {bad && (
            <span className="shrink-0 rounded-full bg-destructive/30 px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-terminal-foreground">
              Exit {step.exit}
            </span>
          )}
          {step.running && <Spinner aria-hidden className="size-3.5 shrink-0 text-terminal-prompt" />}
        </div>
        {shown.length > 0 && (
          <pre className="m-0 px-3 pt-2 pb-3 font-mono text-xs leading-5 break-words whitespace-pre-wrap">
            {shown.map((text, i) => (
              <span key={i} className={cn("block", i < phoneHides && "max-md:hidden")}>
                {text || " "}
              </span>
            ))}
          </pre>
        )}
      </div>
      <ShowAll count={out.length} all={all} onClick={() => setAll(!all)} />
      <Notes step={step} />
    </>
  )
}

const LINE: Record<DiffLine["k"], string> = {
  add: "bg-success/12 text-success-ink",
  del: "bg-destructive/10 text-destructive-ink",
  ctx: "text-muted-foreground",
  gap: "text-muted-foreground",
}
const SIGN: Record<DiffLine["k"], string> = { add: "+", del: "−", ctx: " ", gap: "⋯" }

/** A card: the file and the lines it changed, then its diff with each line's number in the file. */
function Edit({ step }: { step: Step }) {
  const [all, setAll] = useState(false)
  const diff = step.diff ?? []
  const shown = all ? diff : diff.slice(0, WIDE_LINES)
  const numbered = diff.some((line) => line.n !== undefined)
  return (
    <>
      <div className="overflow-hidden rounded-xl ring-1 ring-border">
        <div
          className={cn(
            "flex min-w-0 items-center gap-2 px-3 py-2",
            shown.length > 0 && "border-b border-border",
          )}
        >
          <Mono className="min-w-0 flex-1">{step.input ? fileNameOf(step.input) : step.t}</Mono>
          {step.added !== undefined && (
            <LineDiff add={step.added} rem={step.removed ?? 0} className="shrink-0" />
          )}
          {step.running && <Spinner aria-hidden className="size-3.5 shrink-0 text-(--hub)" />}
        </div>
        {shown.length > 0 && (
          <div role="group" aria-label="Changes" className="py-2 font-mono text-xs leading-5">
            {shown.map((line, i) => (
              <span
                key={i}
                className={cn(
                  "flex gap-2.5 px-2.5",
                  LINE[line.k],
                  !all && i >= PHONE_LINES && "max-md:hidden",
                )}
              >
                {numbered && (
                  <span aria-hidden className="w-7 shrink-0 text-right text-muted-foreground/70 select-none">
                    {line.n ?? ""}
                  </span>
                )}
                <span aria-hidden className="w-2 shrink-0 select-none">
                  {SIGN[line.k]}
                </span>
                <span className="min-w-0 flex-1 break-words whitespace-pre-wrap">
                  {line.k === "gap" ? "" : line.t || " "}
                </span>
              </span>
            ))}
          </div>
        )}
      </div>
      <ShowAll count={diff.length} all={all} onClick={() => setAll(!all)} />
      <Notes step={step} />
    </>
  )
}

/** A folded run's files and searches, wrapped, the rest counted. */
function Items({ items }: { items: string[] }) {
  const more = items.length - ITEMS
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-xs text-muted-foreground">
      {items.slice(0, ITEMS).map((item, i) => (
        <span key={i} className="break-all">
          {item}
        </span>
      ))}
      {more > 0 && <span>and {more} more</span>}
    </span>
  )
}

/** What a step can't show: why it failed, an output Hermes trimmed, a result still to come. */
function Notes({ step }: { step: Step }) {
  return (
    <>
      {step.failed && step.error && !step.output?.length && (
        <span className="text-xs break-words text-destructive-ink">{step.error}</span>
      )}
      {step.trimmed && (
        <span className="text-xs text-muted-foreground">
          Hermes kept only a summary of this output.
        </span>
      )}
      {step.partial && (
        <span className="text-xs text-muted-foreground">The rest shows when the reply ends.</span>
      )}
    </>
  )
}

/** "Show all 48 lines", on a phone past 8 lines and on a wide screen past 12. */
function ShowAll({ count, all, onClick }: { count: number; all: boolean; onClick: () => void }) {
  if (count <= PHONE_LINES) return null
  return (
    <MoreButton onClick={onClick} className={cn(!all && count <= WIDE_LINES && "md:hidden")}>
      {all ? "Show fewer lines" : `Show all ${count} lines`}
    </MoreButton>
  )
}

function MoreButton({
  onClick,
  className,
  children,
}: {
  onClick: () => void
  className?: string
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "-my-2 -ml-2 h-11 self-start rounded-full px-2 text-xs font-medium whitespace-nowrap text-muted-foreground hover:bg-accent",
        className,
      )}
    >
      {children}
    </button>
  )
}

function Mono({ className, children }: { className?: string; children: React.ReactNode }) {
  return <span className={cn("font-mono text-[13px] break-words", className)}>{children}</span>
}
