/**
 * One stretch of a reply's work: the thinking and calls between the bot's words, as one block. It
 * stays open while the bot works and folds to one line once words come, unless you opened or closed
 * it yourself. Open, every step shows what it did in one tap: a thought in its own words, a command
 * with what ran and what came back, an edit as its diff.
 */
import {
  CheckIcon,
  ChevronRightIcon,
  FilePenLineIcon,
  FileTextIcon,
  GlobeIcon,
  LightbulbIcon,
  SearchIcon,
  SquareIcon,
  SquareTerminalIcon,
  WrenchIcon,
  XIcon,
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
  title: string
  /** The folded line under the title: how long it thought, the lines it changed, what failed. */
  sub?: string
  steps: Step[]
  done?: boolean
  stopped?: boolean
  /** Open when it first draws, as a story shows it. Work under way always opens. */
  defaultOpen?: boolean
}

export function WorkRow({ title, sub, steps: all, done, stopped, defaultOpen }: WorkRowProps) {
  // Your own tap wins; until then it is open while at work and folds once the work is over.
  const [chosen, setChosen] = useState<boolean>()
  const open = chosen ?? (!!defaultOpen || !done)
  const [earlier, setEarlier] = useState(false)
  const n = all.length
  const failed = all.some((step) => step.failed)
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
    <div className="rounded-2xl ring-1 ring-border">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setChosen(!open)}
        className="flex min-h-12 w-full items-center gap-3 px-3 py-1.5 text-left"
      >
        {stopped ? (
          <SquareIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        ) : !done ? (
          <Spinner aria-hidden className="shrink-0 text-(--hub)" />
        ) : failed ? (
          <XIcon aria-hidden className="size-4 shrink-0 text-destructive-ink" />
        ) : (
          <CheckIcon aria-hidden className="size-4 shrink-0 text-(--hub-fg)" />
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{title}</span>
          {line && <span className="block truncate text-xs text-muted-foreground">{line}</span>}
        </span>
        <ChevronRightIcon
          aria-hidden
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none",
            open && "rotate-90",
          )}
        />
      </button>
      {open && n > 0 && (
        <div className="flex flex-col gap-3.5 px-3 pb-3">
          {hidden > 0 && (
            <button
              type="button"
              onClick={() => setEarlier(true)}
              className="-my-2 h-11 self-start rounded-full px-2 text-xs font-medium whitespace-nowrap text-muted-foreground hover:bg-accent"
            >
              Show {steps(hidden).replace("step", "earlier step")}
            </button>
          )}
          <ol className="m-0 flex list-none flex-col gap-3.5 p-0">
            {all.slice(hidden).map((step, i) => (
              <StepItem key={hidden + i} step={step} />
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}

function StepItem({ step }: { step: Step }) {
  const Icon = ICON[step.kind]
  return (
    <li className="flex min-w-0 gap-2.5">
      <span aria-hidden className="flex size-5 shrink-0 items-center justify-center">
        {step.running ? (
          <Spinner className="size-3.5 text-(--hub)" />
        ) : (
          <Icon
            className={cn(
              "size-3.5",
              step.failed ? "text-destructive-ink" : "text-muted-foreground",
            )}
          />
        )}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <StepBody step={step} />
      </div>
    </li>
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
          <span className="text-sm break-words">{step.t}</span>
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

/** A thought, quiet and unboxed: three lines, then the rest a tap away. */
function Thought({ text }: { text: string }) {
  const [all, setAll] = useState(false)
  const long = text.length > 240 || text.split("\n").length > 3
  return (
    <>
      <p
        className={cn(
          "m-0 text-sm break-words whitespace-pre-wrap text-muted-foreground",
          long && !all && "line-clamp-3",
        )}
      >
        {text}
      </p>
      {long && <MoreButton onClick={() => setAll(!all)}>{all ? "Less" : "More"}</MoreButton>}
    </>
  )
}

/** What ran, its exit code when it failed, and the end of what it printed. */
function Command({ step }: { step: Step }) {
  const [all, setAll] = useState(false)
  const out = step.output ?? []
  const bad = step.exit !== undefined && step.exit !== 0
  const shown = all ? out : out.slice(-WIDE_LINES)
  // The lines a phone leaves out of the wide view's twelve: the first ones of the tail.
  const phoneHides = all ? 0 : Math.max(0, shown.length - PHONE_LINES)
  return (
    <>
      <span className="flex min-w-0 items-baseline gap-2">
        <Mono className="min-w-0 flex-1">{step.input ? `$ ${step.input}` : step.t}</Mono>
        {bad && (
          <span className="shrink-0 rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-destructive-ink">
            Exit {step.exit}
          </span>
        )}
      </span>
      {shown.length > 0 && (
        <pre className="m-0 rounded-lg bg-terminal px-3 py-2 font-mono text-xs leading-5 break-words whitespace-pre-wrap text-terminal-foreground">
          {shown.map((text, i) => (
            <span key={i} className={cn("block", i < phoneHides && "max-md:hidden")}>
              {text || " "}
            </span>
          ))}
        </pre>
      )}
      <ShowAll count={out.length} all={all} onClick={() => setAll(!all)} />
      <Notes step={step} />
    </>
  )
}

const LINE: Record<DiffLine["k"], string> = {
  add: "bg-success/12 text-foreground",
  del: "bg-destructive/10 text-foreground",
  ctx: "text-muted-foreground",
  gap: "text-muted-foreground",
}
const SIGN: Record<DiffLine["k"], string> = { add: "+", del: "−", ctx: " ", gap: "⋯" }

/** The file, the lines it changed, and the start of its diff. */
function Edit({ step }: { step: Step }) {
  const [all, setAll] = useState(false)
  const diff = step.diff ?? []
  const shown = all ? diff : diff.slice(0, WIDE_LINES)
  return (
    <>
      <span className="flex min-w-0 items-baseline gap-2">
        <Mono className="min-w-0 flex-1">{step.input ? fileNameOf(step.input) : step.t}</Mono>
        {step.added !== undefined && (
          <LineDiff add={step.added} rem={step.removed ?? 0} className="shrink-0" />
        )}
      </span>
      {shown.length > 0 && (
        <div
          role="group"
          aria-label="Changes"
          className="overflow-hidden rounded-lg font-mono text-xs leading-5 ring-1 ring-border"
        >
          {shown.map((line, i) => (
            <span
              key={i}
              className={cn(
                "flex gap-2 px-2",
                LINE[line.k],
                !all && i >= PHONE_LINES && "max-md:hidden",
              )}
            >
              <span aria-hidden className="w-3 shrink-0 select-none">
                {SIGN[line.k]}
              </span>
              <span className="min-w-0 flex-1 break-words whitespace-pre-wrap">
                {line.k === "gap" ? "" : line.t || " "}
              </span>
            </span>
          ))}
        </div>
      )}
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
