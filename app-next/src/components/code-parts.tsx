/**
 * The pieces of the Code board: the card for a session that needs you, a working session's card with
 * its step ring, a row for one ready to merge or resting, an item of a session's thread, the card that
 * waits in the box's place, and a section of the work panel beside the thread.
 */
import {
  CheckIcon,
  ChevronRightIcon,
  CircleIcon,
  CodeXmlIcon,
  ExternalLinkIcon,
  FileTextIcon,
  GitMergeIcon,
  GitPullRequestClosedIcon,
  GitPullRequestIcon,
  ListChecksIcon,
  MapIcon,
  MessageCircleQuestionIcon,
  PencilIcon,
  ShieldAlertIcon,
  SquareTerminalIcon,
  UsersIcon,
  XIcon,
  ZapIcon,
  type LucideIcon,
} from "lucide-react"
import { useState, type ReactNode } from "react"

import { openLink } from "@/lib/open-link"
import type { PullRequest } from "@/lib/project-board"
import { changeFolders, prHeading, prLine, prRows, shortPath } from "@/lib/session-work"
import { cn } from "@/lib/utils"
import { botById, type Bot } from "./bots"
import { CoinFace } from "./coin-face"
import type { Device } from "./responsive"
import { Acts, type Act } from "./page-frame"
import {
  MODE_NAME,
  doneOf,
  stepOf,
  sumOf,
  type Mode,
  type Session,
  type StepKind,
  type ToolRow,
} from "./code-data"
import {
  GREEN_FILL,
  GREEN_SOFT,
  GREEN_TEXT,
  LineDiff,
  StepRing,
  WorkSpinner,
  toneText,
  type Tone,
} from "./work-marks"

export type { Act }

const WHY: Record<"approval" | "plan" | "question", [string, LucideIcon]> = {
  approval: ["Wants to run a command", ShieldAlertIcon],
  plan: ["Plan ready to read", MapIcon],
  question: ["Asks you a question", MessageCircleQuestionIcon],
}

type Need = keyof typeof WHY

const needOf = (s: Session): Need =>
  s.state === "plan" || s.state === "question" ? s.state : "approval"

/** What each kind of wait shows in its grey box: the command, the plan's first steps, or the question. */
const BOX: Record<Need, (s: Session) => string | undefined> = {
  approval: (s) => s.cmd,
  plan: (s) => {
    const steps = s.plan ?? []
    const first = steps.slice(0, 2).map((p, i) => `${i + 1}. ${p}`)
    return steps.length > 2
      ? [...first, `+ ${steps.length - 2} more steps`].join("\n")
      : first.join("\n")
  },
  question: (s) => s.question,
}

/** A session that waits on you, with what it wants in a grey box and the moves that answer it. */
export function NeedCard({
  session,
  face,
  acts,
  onOpen,
}: {
  session: Session
  face?: boolean
  acts: Act[]
  onOpen?: () => void
}) {
  const s = session
  const kind = needOf(s)
  const [why, icon] = WHY[kind]
  return (
    <NeedView
      why={why}
      icon={icon}
      title={s.title}
      where={`${s.project} · ${s.branch}`}
      box={BOX[kind](s)}
      mono={kind === "approval"}
      face={face ? botById(s.who) : undefined}
      acts={acts}
      onOpen={onOpen}
    />
  )
}

/** The Needs you card itself: why it waits, the session and where it runs, the grey box, its moves. */
export function NeedView({
  why,
  icon: Icon,
  title,
  where,
  box,
  mono,
  face,
  acts,
  onOpen,
}: {
  why: string
  icon: LucideIcon
  title: string
  /** The project and branch, in the code face. */
  where: string
  box?: string
  /** Draw the box in the code face, as a command is. */
  mono?: boolean
  face?: Bot
  acts: Act[]
  onOpen?: () => void
}) {
  return (
    <div className="flex flex-col gap-3 rounded-3xl bg-card p-4 ring-[1.5px] ring-info/40">
      <button type="button" onClick={onOpen} className="flex items-start gap-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-[13px] font-semibold text-info">
            <Icon aria-hidden className="size-4" />
            {why}
          </span>
          <span className="mt-1 block font-semibold">{title}</span>
          <span className="block truncate font-mono text-xs text-muted-foreground">{where}</span>
        </span>
        {face && <CoinFace coin={face} size={28} label={face.name} />}
      </button>
      {box && (
        <p
          className={cn(
            "rounded-2xl bg-muted px-3 py-2.5 text-sm whitespace-pre-line",
            mono && "font-mono text-[13px]",
          )}
        >
          {box}
        </p>
      )}
      <Acts acts={acts} />
    </div>
  )
}

/** A working session: its step ring, where it runs, the step it is on, its helpers and changes. */
export function WorkingCard({
  session,
  face,
  fresh,
  onOpen,
}: {
  session: Session
  face?: boolean
  fresh?: boolean
  onOpen?: () => void
}) {
  const s = session
  const [add, rem] = sumOf(s)
  return (
    <WorkingView
      title={s.title}
      where={`${s.project} · ${s.branch}`}
      step={stepOf(s)}
      steps={{ done: doneOf(s), total: s.todos.length }}
      helpers={s.helpers.length}
      add={add}
      rem={rem}
      face={face ? botById(s.who) : undefined}
      fresh={fresh}
      onOpen={onOpen}
    />
  )
}

/** The Working card itself; with no to-do list read, the spinner takes the ring's place. */
export function WorkingView({
  title,
  where,
  step,
  steps,
  helpers = 0,
  add = 0,
  rem = 0,
  face,
  fresh,
  onOpen,
}: {
  title: string
  where: string
  step: string
  steps?: { done: number; total: number }
  helpers?: number
  add?: number
  rem?: number
  face?: Bot
  fresh?: boolean
  onOpen?: () => void
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "flex items-center gap-3.5 rounded-3xl bg-card p-4 text-left ring-1 ring-border hover:bg-accent/40",
        fresh && "motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2",
      )}
    >
      {steps?.total ? (
        <StepRing done={steps.done} total={steps.total} />
      ) : (
        <span
          aria-hidden
          className={cn(
            "inline-flex size-[52px] shrink-0 items-center justify-center rounded-full",
            GREEN_SOFT,
          )}
        >
          <WorkSpinner className="size-5" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-semibold">{title}</span>
          {face && <CoinFace coin={face} size={22} />}
        </span>
        <span className="block truncate font-mono text-xs text-muted-foreground">{where}</span>
        <span className={cn("mt-1 flex items-center gap-1.5 text-sm", GREEN_TEXT)}>
          <WorkSpinner className="size-3.5 shrink-0" />
          <span className="truncate">{step}</span>
        </span>
        {(helpers > 0 || add + rem > 0) && (
          <span className="mt-1 flex items-center gap-3 text-xs">
            {helpers > 0 && (
              <span className="font-medium text-info">
                {helpers} {helpers === 1 ? "sub-agent" : "sub-agents"}
              </span>
            )}
            {add + rem > 0 && <LineDiff add={add} rem={rem} />}
          </span>
        )}
      </span>
    </button>
  )
}

/** A row in Ready to merge or Resting: an icon, the title and one line, and its buttons if any. */
export function SessionRow({
  title,
  sub,
  ready,
  acts,
  onOpen,
}: {
  title: string
  sub: string
  ready?: boolean
  acts?: Act[]
  onOpen?: () => void
}) {
  const Icon = ready ? GitPullRequestIcon : CodeXmlIcon
  return (
    <div className={cn("flex items-center gap-3 py-2.5", !ready && "opacity-85")}>
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
      >
        <span
          aria-hidden
          className={cn(
            "inline-flex size-10 shrink-0 items-center justify-center rounded-xl",
            ready ? cn(GREEN_SOFT, GREEN_TEXT) : "bg-muted text-muted-foreground",
          )}
        >
          <Icon className="size-[18px]" />
        </span>
        <span className="min-w-0">
          <span className="block truncate font-semibold">{title}</span>
          <span className="block truncate text-sm text-muted-foreground">{sub}</span>
        </span>
      </button>
      {acts && <Acts acts={acts} />}
    </div>
  )
}

/** A tool call's mark: a terminal for a command, a pencil for an edit, a page for a read, red when it failed. */
function ToolIcon({ tool, failed }: { tool: ToolRow; failed?: boolean }) {
  const cls = cn("size-4 shrink-0", failed ? "text-destructive-ink" : "text-muted-foreground")
  if (failed) return <XIcon aria-hidden className={cls} />
  if (tool.term) return <SquareTerminalIcon aria-hidden className={cls} />
  if (tool.add !== undefined) return <PencilIcon aria-hidden className={cls} />
  return <FileTextIcon aria-hidden className={cls} />
}

/** A tool call in a session's or a run's thread: what it did and to what, with the lines it changed. */
export function ToolLine({
  tool,
  spin,
  failed,
}: {
  tool: ToolRow
  spin?: boolean
  failed?: boolean
}) {
  return (
    <div className="flex min-h-10 items-center gap-2.5 rounded-xl px-2 text-sm">
      {spin ? <WorkSpinner className="shrink-0" /> : <ToolIcon tool={tool} failed={failed} />}
      <span className={cn("font-medium", spin && GREEN_TEXT, failed && "text-destructive-ink")}>
        {tool.verb}
      </span>
      {tool.what && (
        <span className="truncate font-mono text-xs text-muted-foreground">{tool.what}</span>
      )}
      {tool.add !== undefined && (
        <LineDiff add={tool.add} rem={tool.rem ?? 0} className="ml-auto" />
      )}
    </div>
  )
}

/** The plan as the thread shows it, numbered, before you say go. */
export function PlanCard({ steps }: { steps: string[] }) {
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-card p-4 ring-1 ring-border">
      <span className="flex items-center gap-1.5 text-sm font-semibold">
        <MapIcon aria-hidden className="size-4 text-info" />
        Plan
      </span>
      <ol className="flex flex-col gap-1.5 text-sm">
        {steps.map((p, i) => (
          <li key={p} className="flex gap-2">
            <span className="text-muted-foreground tabular-nums">{i + 1}.</span>
            {p}
          </li>
        ))}
      </ol>
    </div>
  )
}

/** The card that takes the box's place while a session waits: a command, a plan or a question. */
export function SlotCard({
  title,
  icon: Icon,
  box,
  note,
  aside,
  acts,
  children,
}: {
  title: string
  icon: LucideIcon
  box?: string
  note?: string
  /** Beside the title, such as the session's pull request pill. */
  aside?: ReactNode
  acts: Act[]
  /** Under the buttons, such as the field for an answer of your own. */
  children?: ReactNode
}) {
  return (
    <section
      aria-label={title}
      className="flex flex-col gap-3 rounded-3xl bg-popover p-4 shadow-lg ring-[1.5px] ring-info/40"
    >
      <span className="flex items-center gap-2">
        <h3 className="flex flex-1 items-center gap-2 font-semibold">
          <Icon aria-hidden className="size-[18px] text-info" />
          {title}
        </h3>
        {aside}
      </span>
      {box && <p className="rounded-2xl bg-muted px-3 py-2.5 font-mono text-[13px]">{box}</p>}
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
      <Acts acts={acts} />
      {children}
    </section>
  )
}

/** A session's mode, as the pill in its box: tap to move on to the next. */
export function ModePill({
  mode,
  onClick,
  inBox,
}: {
  mode: Mode
  onClick?: () => void
  /** Drawn inside the box, beside +: smaller, so the words keep their room. */
  inBox?: boolean
}) {
  const Icon = mode === "plan" ? MapIcon : mode === "auto" ? ZapIcon : PencilIcon
  // In the box the pill is drawn 36px tall inside a 44px tap area.
  const look = cn(
    "rounded-full",
    mode === "auto" ? "bg-info/12 text-info-ink" : "bg-background ring-1 ring-border",
  )
  return (
    <button
      type="button"
      aria-label={`Change mode: ${MODE_NAME[mode]}`}
      onClick={onClick}
      className={cn(
        "inline-flex h-11 shrink-0 items-center rounded-full font-medium whitespace-nowrap",
        !inBox && look,
        !inBox && "gap-1.5 px-3 text-sm",
      )}
    >
      {inBox ? (
        <span className={cn("inline-flex h-9 items-center gap-1.5 px-2.5 text-xs", look)}>
          <Icon aria-hidden className="size-4" />
          {MODE_NAME[mode]}
        </span>
      ) : (
        <>
          <Icon aria-hidden className="size-4" />
          {MODE_NAME[mode]}
        </>
      )}
    </button>
  )
}

/** A session's pull request, as the pill in its box: red with a failed check, green once all pass. */
export function PrPill({
  n,
  passed,
  words,
  tone,
  more,
  onClick,
}: {
  n: number
  passed: boolean
  /** What its checks say, where the host said more than passed or failed. */
  words?: string
  tone?: "green" | "danger" | "muted"
  /** Other open or draft pull requests the session has beside this one. */
  more?: number
  onClick?: () => void
}) {
  const said = words ?? (passed ? "checks passed" : "1 check failed")
  const look = tone ?? (passed ? "green" : "danger")
  return (
    <button
      type="button"
      aria-label={`Pull request ${n}, ${said}${more ? `, ${more} more open` : ""}`}
      onClick={onClick}
      className={cn(
        "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium whitespace-nowrap",
        look === "green"
          ? cn(GREEN_SOFT, GREEN_TEXT)
          : look === "danger"
            ? "bg-destructive/10 text-destructive-ink"
            : "bg-muted text-muted-foreground",
      )}
    >
      <GitPullRequestIcon aria-hidden className="size-4" />
      {`#${n} · ${said}`}
      {more ? <span className="font-normal text-muted-foreground">+{more}</span> : null}
    </button>
  )
}

export interface WorkRow {
  t: string
  mono?: boolean
  kind?: StepKind | "fail" | "file" | "helper"
  add?: number
  rem?: number
  /** A row you can open, such as a changed file, which opens its diff. */
  go?: () => void
  /** What a screen reader says the tap does. */
  label?: string
}

/** A row's mark: a tick, a cross, the spinner (blue for a helper), a page, or an open circle. */
function RowIcon({ kind }: { kind: WorkRow["kind"] }) {
  if (kind === "done")
    return <CheckIcon aria-hidden className={cn("size-4 shrink-0", GREEN_TEXT)} />
  if (kind === "fail") return <XIcon aria-hidden className="size-4 shrink-0 text-destructive-ink" />
  if (kind === "doing" || kind === "helper")
    return <WorkSpinner tone={kind === "helper" ? "info" : "green"} className="shrink-0" />
  if (kind === "file")
    return <FileTextIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
  return <CircleIcon aria-hidden className="size-4 shrink-0 text-muted-foreground/60" />
}

export type WorkSectionName = "Plan" | "Steps" | "Changes" | "Sub-agents" | "Pull request" | "Made"

const SECTION_ICON: Record<WorkSectionName, LucideIcon> = {
  Plan: MapIcon,
  Steps: ListChecksIcon,
  Changes: PencilIcon,
  "Sub-agents": UsersIcon,
  "Pull request": GitPullRequestIcon,
  Made: FileTextIcon,
}

/** One section of the work beside the thread: Plan, Steps, Changes, Sub-agents, Pull request or Made. */
export function WorkSection({
  name,
  note,
  noteTone,
  noteMono,
  bar,
  rows,
  acts,
}: {
  name: WorkSectionName
  note?: ReactNode
  noteTone?: Tone
  /** Draw the note in the code face, as a branch or a file name is. */
  noteMono?: boolean
  /** Steps done, as a part of one. */
  bar?: number
  rows: WorkRow[]
  acts?: Act[]
}) {
  const Icon = SECTION_ICON[name]
  return (
    <section
      aria-label={name}
      className="flex flex-col gap-2 rounded-2xl bg-card p-3.5 ring-1 ring-border"
    >
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Icon aria-hidden className="size-4 text-muted-foreground" />
        <span className="flex-1">{name}</span>
        {note && (
          <span
            className={cn(
              "text-xs font-medium",
              noteTone && toneText(noteTone),
              noteMono && "font-mono",
            )}
          >
            {note}
          </span>
        )}
      </h3>
      {bar !== undefined && (
        <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-muted">
          <span
            className={cn("block h-full rounded-full", GREEN_FILL)}
            style={{ width: `${Math.round(bar * 100)}%` }}
          />
        </span>
      )}
      <ul className="flex flex-col">
        {rows.map((r) => {
          const inner = (
            <>
              <RowIcon kind={r.kind} />
              <span
                className={cn(
                  "min-w-0 flex-1 truncate",
                  r.mono && "font-mono text-xs",
                  r.kind === "done" && "text-muted-foreground",
                )}
              >
                {r.t}
              </span>
              {r.add !== undefined && <LineDiff add={r.add} rem={r.rem ?? 0} />}
            </>
          )
          return (
            <li key={r.t}>
              {r.go ? (
                <button
                  type="button"
                  aria-label={r.label}
                  onClick={r.go}
                  className="-mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center gap-2.5 rounded-xl px-2 text-left text-sm hover:bg-accent"
                >
                  {inner}
                </button>
              ) : (
                <span className="flex min-h-9 items-center gap-2.5 text-sm">{inner}</span>
              )}
            </li>
          )
        })}
      </ul>
      {acts && acts.length > 0 && <Acts acts={acts} />}
    </section>
  )
}

/** One section of the work list: its heading and its rows, with no box around either. */
export function WorkGroup({
  name,
  note,
  noteTone,
  ring,
  children,
}: {
  name: string
  note?: ReactNode
  noteTone?: Tone
  /** A small ring on the heading, for a step list's progress. */
  ring?: { done: number; total: number }
  children: ReactNode
}) {
  return (
    <section aria-label={name} className="flex flex-col">
      <h3 className="flex h-7 items-center gap-2 text-[13px] font-semibold text-muted-foreground">
        {ring && <StepRing done={ring.done} total={ring.total} size={18} bare />}
        <span className="flex-1">{name}</span>
        {note !== undefined && (
          <span className={cn("text-xs font-semibold", noteTone && toneText(noteTone))}>
            {note}
          </span>
        )}
      </h3>
      <ul className="flex flex-col">{children}</ul>
    </section>
  )
}

export interface WorkListChange {
  path: string
  add: number
  rem: number
}

export interface WorkListMade {
  name: string
  path?: string
}

const prWords = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)
const repoShort = (repo: string) => repo.split("/").filter(Boolean).pop() ?? repo
const fileName = (path: string) => path.split("/").filter(Boolean).pop() ?? path
const focusRow =
  "relative after:absolute after:-inset-y-1 after:inset-x-0 after:content-[''] hover:bg-accent"

function PrRow({
  pr,
  onOpen,
}: {
  pr: PullRequest
  onOpen?: (url: string) => void
}) {
  const line = prLine(pr)
  const status = prWords(line.words)
  const title = `#${pr.number} ${pr.title}`.trim()
  const short = repoShort(pr.repo)
  const label = `Pull request ${pr.number}, ${pr.title}, ${pr.repo}, ${line.words}. Opens GitHub.`
  const tile =
    pr.state === "merged"
      ? "bg-merged/15 text-merged"
      : pr.state === "closed" || pr.state === "draft" || line.tone === "muted"
        ? "bg-muted text-muted-foreground"
        : line.tone === "danger"
          ? "bg-destructive/12 text-destructive-ink"
          : "bg-success/15 text-success-ink"
  const ink =
    pr.state === "merged"
      ? "text-merged"
      : line.tone === "green"
        ? "text-success-ink"
        : line.tone === "danger"
          ? "text-destructive-ink"
          : "text-muted-foreground"
  const inner = (
    <>
      <span
        aria-hidden
        className={cn(
          "inline-flex size-8 shrink-0 items-center justify-center rounded-[10px]",
          tile,
        )}
      >
        {pr.state === "merged" ? (
          <GitMergeIcon className="size-4" />
        ) : pr.state === "closed" ? (
          <GitPullRequestClosedIcon className="size-4" />
        ) : (
          <GitPullRequestIcon className="size-4" />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span
          className={cn(
            "truncate text-sm font-semibold",
            (pr.state === "merged" || pr.state === "closed") && "text-muted-foreground",
          )}
        >
          {title}
        </span>
        <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
          {short && <span className="truncate">{short}</span>}
          {short && <span aria-hidden>·</span>}
          {pr.state === "open" && pr.checks === "pending" && (
            <WorkSpinner tone="muted" className="size-3 shrink-0" />
          )}
          <span className={cn("truncate", ink)}>{status}</span>
        </span>
      </span>
      {pr.url && <ExternalLinkIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />}
    </>
  )
  if (!pr.url)
    return <div className="flex min-h-12 items-center gap-2.5">{inner}</div>
  const url = pr.url
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      onClick={(e) => {
        e.preventDefault()
        ;(onOpen ?? openLink)(url)
      }}
      className="flex min-h-12 items-center gap-2.5 rounded-[10px] text-left"
    >
      {inner}
    </a>
  )
}

function DiffBar({ add, rem, max }: { add: number; rem: number; max: number }) {
  return (
    <span
      aria-hidden
      className="flex h-1.5 w-8 shrink-0 overflow-hidden rounded-full bg-muted @min-[320px]:w-10"
    >
      <span
        className={cn("h-full", GREEN_FILL)}
        style={{ width: `${max ? (add / max) * 100 : 0}%` }}
      />
      <span
        className="h-full bg-destructive"
        style={{ width: `${max ? (rem / max) * 100 : 0}%` }}
      />
    </span>
  )
}

function WorkListRow({
  children,
  onClick,
  label,
}: {
  children: ReactNode
  onClick?: () => void
  label?: string
}) {
  if (!onClick)
    return (
      <li>
        <span className="flex min-h-9 items-center gap-2.5 text-sm">{children}</span>
      </li>
    )
  return (
    <li>
      <button
        type="button"
        aria-label={label}
        onClick={onClick}
        className={cn("flex h-9 w-full items-center gap-2 text-left", focusRow)}
      >
        {children}
      </button>
    </li>
  )
}

/**
 * A session's work beside the thread and in the phone's sheet: one list with a small heading per
 * section and no boxes. Pull requests come first, with finished ones folded where live ones stand
 * beside them, then Steps with done ones folded, Changes grouped by folder, Sub-agents and Made.
 */
export function WorkList({
  prs = [],
  steps = [],
  changes = [],
  helpers = [],
  made = [],
  onOpenPr,
  onOpenChange,
  onOpenMade,
  className,
}: {
  prs?: PullRequest[]
  steps?: { t: string; kind: StepKind }[]
  changes?: WorkListChange[]
  helpers?: string[]
  made?: WorkListMade[]
  onOpenPr?: (url: string) => void
  onOpenChange?: (path: string) => void
  onOpenMade?: (file: WorkListMade) => void
  className?: string
}) {
  const [stepsOpen, setStepsOpen] = useState(false)
  const [closedOpen, setClosedOpen] = useState(false)

  const doneSteps = steps.filter((s) => s.kind === "done")
  const allDone = steps.length > 0 && doneSteps.length === steps.length
  const doingAt = steps.findIndex((s) => s.kind === "doing")
  const nextStep =
    doingAt >= 0
      ? steps.slice(doingAt + 1).find((s) => s.kind === "todo")
      : steps.find((s) => s.kind === "todo")
  const heading = prHeading(prs)
  const { rows: prList, folded } = prRows(prs)
  const add = changes.reduce((n, c) => n + c.add, 0)
  const rem = changes.reduce((n, c) => n + c.rem, 0)
  const maxChange = Math.max(1, ...changes.map((c) => c.add + c.rem))
  const folders = changeFolders(changes)

  return (
    <div className={cn("@container flex flex-col gap-3 px-4 pt-3 pb-4", className)}>
      {prs.length > 0 && (
        <WorkGroup name={heading.name} note={heading.note}>
          {prList.map((pr) => (
            <li key={`${pr.repo}#${pr.number}`}>
              <PrRow pr={pr} onOpen={onOpenPr} />
            </li>
          ))}
          {folded.length > 0 && (
            <li>
              <button
                type="button"
                aria-expanded={closedOpen}
                onClick={() => setClosedOpen(!closedOpen)}
                className={cn(
                  "flex h-9 w-full items-center gap-2 text-left text-sm text-muted-foreground",
                  focusRow,
                )}
              >
                <span className="flex-1 truncate">{folded.length} closed earlier</span>
                <ChevronRightIcon
                  aria-hidden
                  className={cn("size-4 shrink-0 transition-transform", closedOpen && "rotate-90")}
                />
              </button>
            </li>
          )}
          {closedOpen &&
            folded.map((pr) => (
              <li key={`${pr.repo}#${pr.number}`}>
                <PrRow pr={pr} onOpen={onOpenPr} />
              </li>
            ))}
        </WorkGroup>
      )}

      {steps.length > 0 && (
        <WorkGroup
          name="Steps"
          ring={{ done: doneSteps.length, total: steps.length }}
          note={`${doneSteps.length} of ${steps.length}`}
          noteTone="green"
        >
          {doneSteps.length > 0 && (
            <li>
              <button
                type="button"
                aria-expanded={stepsOpen}
                onClick={() => setStepsOpen(!stepsOpen)}
                className={cn(
                  "flex h-9 w-full items-center gap-2.5 text-left text-sm text-muted-foreground",
                  focusRow,
                )}
              >
                <CheckIcon aria-hidden className={cn("size-4 shrink-0", GREEN_TEXT)} />
                <span className="flex-1 truncate">
                  {allDone ? `All ${steps.length} done` : `${doneSteps.length} done`}
                </span>
                <ChevronRightIcon
                  aria-hidden
                  className={cn("size-4 shrink-0 transition-transform", stepsOpen && "rotate-90")}
                />
              </button>
            </li>
          )}
          {stepsOpen &&
            doneSteps.map((step) => (
              <li key={step.t}>
                <span className="flex min-h-9 items-center gap-2.5 text-sm text-muted-foreground">
                  <CheckIcon aria-hidden className={cn("size-4 shrink-0", GREEN_TEXT)} />
                  <span className="min-w-0 flex-1 truncate">{step.t}</span>
                </span>
              </li>
            ))}
          {!allDone && doingAt >= 0 && (
            <li key={steps[doingAt].t}>
              <span className="flex min-h-9 items-center gap-2.5 rounded-[10px] bg-primary/12 px-2 text-sm">
                <WorkSpinner className="size-4 shrink-0" />
                <span className={cn("min-w-0 flex-1 truncate font-semibold", GREEN_TEXT)}>
                  {steps[doingAt].t}
                </span>
              </span>
            </li>
          )}
          {!allDone && nextStep && (
            <li key={nextStep.t}>
              <span className="flex min-h-9 items-center gap-2.5 text-sm">
                <CircleIcon aria-hidden className="size-4 shrink-0 text-muted-foreground/60" />
                <span className="min-w-0 flex-1 truncate">{nextStep.t}</span>
              </span>
            </li>
          )}
        </WorkGroup>
      )}

      {changes.length > 0 && (
        <WorkGroup name="Changes" note={<LineDiff add={add} rem={rem} />}>
          {folders.flatMap(({ folder, files }) => [
            <li
              key={`folder:${folder}`}
              className="font-mono text-[11px] leading-5 text-muted-foreground"
            >
              {folder === "/" ? "/" : `${folder}/`}
            </li>,
            ...files.map((change) => (
              <li key={change.path}>
                {onOpenChange ? (
                  <button
                    type="button"
                    aria-label={`Open the edits to ${shortPath(change.path)}`}
                    onClick={() => onOpenChange(change.path)}
                    className="relative flex h-8 w-full items-center gap-2 text-left after:absolute after:-inset-y-1.5 after:inset-x-0 after:content-[''] hover:bg-accent"
                  >
                    <span className="min-w-0 flex-1 truncate font-mono text-[13px]">
                      {fileName(change.path)}
                    </span>
                    <DiffBar add={change.add} rem={change.rem} max={maxChange} />
                    <LineDiff add={change.add} rem={change.rem} />
                  </button>
                ) : (
                  <span className="flex h-8 items-center gap-2">
                    <span className="min-w-0 flex-1 truncate font-mono text-[13px]">
                      {fileName(change.path)}
                    </span>
                    <DiffBar add={change.add} rem={change.rem} max={maxChange} />
                    <LineDiff add={change.add} rem={change.rem} />
                  </span>
                )}
              </li>
            )),
          ])}
        </WorkGroup>
      )}

      {helpers.length > 0 && (
        <WorkGroup name="Sub-agents" note={`${helpers.length} working`} noteTone="info">
          {helpers.map((helper) => (
            <li key={helper}>
              <span className="flex min-h-9 items-center gap-2.5 text-sm">
                <WorkSpinner tone="info" className="size-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{helper}</span>
              </span>
            </li>
          ))}
        </WorkGroup>
      )}

      {made.length > 0 && (
        <WorkGroup name="Made" note={String(made.length)}>
          {made.map((file) => (
            <WorkListRow
              key={file.name}
              label={onOpenMade ? `Open ${file.name}` : undefined}
              onClick={onOpenMade ? () => onOpenMade(file) : undefined}
            >
              <FileTextIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate text-sm">{file.name}</span>
            </WorkListRow>
          ))}
        </WorkGroup>
      )}
    </div>
  )
}

/**
 * The work beside a thread on a tablet or desktop: from 300 px on a tablet and 340 px on a desktop,
 * taking every pixel past the thread's 672 px column where there is room, up to the column's own
 * width. Where there isn't, the panel keeps its floor and the column narrows.
 */
export function WorkAside({ device, children }: { device: Device; children: ReactNode }) {
  return (
    <aside
      aria-label="The work"
      className={cn(
        "flex-[999_1_0%] overflow-y-auto border-l border-border",
        device === "tablet" ? "max-w-[672px] min-w-[300px]" : "max-w-[672px] min-w-[340px]",
      )}
    >
      {children}
    </aside>
  )
}
