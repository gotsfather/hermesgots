/**
 * The pieces of the Code board: the card for a session that needs you, a working session's card with
 * its step ring, a row for one ready to merge or resting, an item of a session's thread, the card that
 * waits in the box's place, and a section of the work panel beside the thread.
 */
import {
  CheckIcon,
  CircleIcon,
  CodeXmlIcon,
  FileTextIcon,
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
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"
import { botById } from "./bots"
import { CoinFace } from "./coin-face"
import { PillButton } from "./backstage"
import { MODE_NAME, doneOf, stepOf, sumOf, type Mode, type Session, type StepKind, type ToolRow } from "./code-data"
import { GREEN_SOFT, GREEN_TEXT, LineDiff, StepRing } from "./work-marks"

export interface Act {
  t: string
  dark?: boolean
  label?: string
  go?: () => void
}

function Acts({ acts }: { acts: Act[] }) {
  return (
    <span className="flex flex-wrap gap-2">
      {acts.map((a) => (
        <PillButton key={a.t} dark={a.dark} label={a.label} onClick={a.go}>
          {a.t}
        </PillButton>
      ))}
    </span>
  )
}

const WHY: Record<"approval" | "plan" | "question", [string, LucideIcon]> = {
  approval: ["Wants to run a command", ShieldAlertIcon],
  plan: ["Plan ready for review", MapIcon],
  question: ["Asks you a question", MessageCircleQuestionIcon],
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
  const kind = s.state === "plan" ? "plan" : s.state === "question" ? "question" : "approval"
  const [why, Icon] = WHY[kind]
  const box =
    kind === "approval"
      ? s.cmd
      : kind === "plan"
        ? `${(s.plan ?? [])
            .slice(0, 2)
            .map((p, i) => `${i + 1}. ${p}`)
            .join("\n")}\n+ ${(s.plan?.length ?? 2) - 2} more steps`
        : s.question
  return (
    <div className="flex flex-col gap-3 rounded-3xl bg-card p-4 ring-[1.5px] ring-info/40">
      <button type="button" onClick={onOpen} className="flex items-start gap-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-[13px] font-semibold text-info">
            <Icon aria-hidden className="size-4" />
            {why}
          </span>
          <span className="mt-1 block font-semibold">{s.title}</span>
          <span className="block truncate font-mono text-xs text-muted-foreground">
            {s.project} · {s.branch}
          </span>
        </span>
        {face && <CoinFace coin={botById(s.who)} size={28} label={botById(s.who).name} />}
      </button>
      <p
        className={cn(
          "rounded-2xl bg-muted px-3 py-2.5 text-sm whitespace-pre-line",
          kind === "approval" && "font-mono text-[13px]",
        )}
      >
        {box}
      </p>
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
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "flex items-center gap-3.5 rounded-3xl bg-card p-4 text-left ring-1 ring-border hover:bg-accent/40",
        fresh && "motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2",
      )}
    >
      <StepRing done={doneOf(s)} total={s.todos.length} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-semibold">{s.title}</span>
          {face && <CoinFace coin={botById(s.who)} size={22} />}
        </span>
        <span className="block truncate font-mono text-xs text-muted-foreground">
          {s.project} · {s.branch}
        </span>
        <span className={cn("mt-1 flex items-center gap-1.5 text-sm", GREEN_TEXT)}>
          <span
            aria-hidden
            className="size-3 shrink-0 rounded-full border-2 border-current/30 border-t-current motion-safe:animate-spin"
          />
          <span className="truncate">{stepOf(s)}</span>
        </span>
        {(s.helpers.length > 0 || add + rem > 0) && (
          <span className="mt-1 flex items-center gap-3 text-xs">
            {s.helpers.length > 0 && (
              <span className="font-medium text-info">{s.helpers.length} helpers</span>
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
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left">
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

const TOOL_ICON = (t: ToolRow) =>
  t.term ? SquareTerminalIcon : t.add !== undefined ? PencilIcon : FileTextIcon

/** A tool call in a session's thread: what it did and to what, with the lines it changed. */
export function ToolLine({ tool, spin }: { tool: ToolRow; spin?: boolean }) {
  const Icon = TOOL_ICON(tool)
  return (
    <div className="flex min-h-10 items-center gap-2.5 rounded-xl px-2 text-sm">
      {spin ? (
        <span
          aria-hidden
          className={cn(
            "size-4 shrink-0 rounded-full border-2 border-current/30 border-t-current motion-safe:animate-spin",
            GREEN_TEXT,
          )}
        />
      ) : (
        <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      )}
      <span className={cn("font-medium", spin && GREEN_TEXT)}>{tool.verb}</span>
      {tool.what && <span className="truncate font-mono text-xs text-muted-foreground">{tool.what}</span>}
      {tool.add !== undefined && <LineDiff add={tool.add} rem={tool.rem ?? 0} className="ml-auto" />}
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
  acts,
}: {
  title: string
  icon: LucideIcon
  box?: string
  note?: string
  acts: Act[]
}) {
  return (
    <section
      aria-label={title}
      className="flex flex-col gap-3 rounded-3xl bg-popover p-4 shadow-lg ring-[1.5px] ring-info/40"
    >
      <h3 className="flex items-center gap-2 font-semibold">
        <Icon aria-hidden className="size-[18px] text-info" />
        {title}
      </h3>
      {box && <p className="rounded-2xl bg-muted px-3 py-2.5 font-mono text-[13px]">{box}</p>}
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
      <Acts acts={acts} />
    </section>
  )
}

/** A session's mode, as the pill in its box: tap to move on to the next. */
export function ModePill({ mode, onClick }: { mode: Mode; onClick?: () => void }) {
  const Icon = mode === "plan" ? MapIcon : mode === "auto" ? ZapIcon : PencilIcon
  return (
    <button
      type="button"
      aria-label={`Mode: ${MODE_NAME[mode]}. Change the mode`}
      onClick={onClick}
      className={cn(
        "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium",
        mode === "auto" ? "bg-info/12 text-info" : "bg-background ring-1 ring-border",
      )}
    >
      <Icon aria-hidden className="size-4" />
      {MODE_NAME[mode]}
    </button>
  )
}

/** A session's pull request, as the pill in its box: red with a failed check, green once all pass. */
export function PrPill({ n, passed, onClick }: { n: number; passed: boolean; onClick?: () => void }) {
  const t = passed ? `#${n} · checks passed` : `#${n} · 1 check failed`
  return (
    <button
      type="button"
      aria-label={`Pull request ${n}, ${passed ? "checks passed" : "1 check failed"}`}
      onClick={onClick}
      className={cn(
        "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium",
        passed ? cn(GREEN_SOFT, GREEN_TEXT) : "bg-destructive/10 text-destructive-ink",
      )}
    >
      <GitPullRequestIcon aria-hidden className="size-4" />
      {t}
    </button>
  )
}

export interface WorkRow {
  t: string
  mono?: boolean
  kind?: StepKind | "fail" | "file" | "helper"
  add?: number
  rem?: number
}

const ROW_ICON = (k: WorkRow["kind"]) =>
  k === "done" ? (
    <CheckIcon aria-hidden className={cn("size-4 shrink-0", GREEN_TEXT)} />
  ) : k === "fail" ? (
    <XIcon aria-hidden className="size-4 shrink-0 text-destructive-ink" />
  ) : k === "doing" || k === "helper" ? (
    <span
      aria-hidden
      className={cn(
        "size-4 shrink-0 rounded-full border-2 border-current/30 border-t-current motion-safe:animate-spin",
        k === "helper" ? "text-info" : GREEN_TEXT,
      )}
    />
  ) : k === "file" ? (
    <FileTextIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
  ) : (
    <CircleIcon aria-hidden className="size-4 shrink-0 text-muted-foreground/60" />
  )

const SECTION_ICON: Record<string, LucideIcon> = {
  Plan: MapIcon,
  Steps: ListChecksIcon,
  Changes: PencilIcon,
  Helpers: UsersIcon,
  "Pull request": GitPullRequestIcon,
  Made: FileTextIcon,
}

/** One section of the work beside the thread: Plan, Steps, Changes, Helpers, Pull request or Made. */
export function WorkSection({
  name,
  note,
  noteTone,
  bar,
  rows,
  acts,
}: {
  name: string
  note?: ReactNode
  noteTone?: "info" | "green" | "danger" | "mono"
  /** Steps done, as a part of one. */
  bar?: number
  rows: WorkRow[]
  acts?: Act[]
}) {
  const Icon = SECTION_ICON[name] ?? ListChecksIcon
  return (
    <section aria-label={name} className="flex flex-col gap-2 rounded-2xl bg-card p-3.5 ring-1 ring-border">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Icon aria-hidden className="size-4 text-muted-foreground" />
        <span className="flex-1">{name}</span>
        {note && (
          <span
            className={cn(
              "text-xs font-medium",
              noteTone === "info" && "text-info",
              noteTone === "green" && GREEN_TEXT,
              noteTone === "danger" && "text-destructive-ink",
              noteTone === "mono" && "font-mono",
            )}
          >
            {note}
          </span>
        )}
      </h3>
      {bar !== undefined && (
        <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-muted">
          <span
            className="block h-full rounded-full bg-primary dark:bg-success"
            style={{ width: `${Math.round(bar * 100)}%` }}
          />
        </span>
      )}
      <ul className="flex flex-col">
        {rows.map((r) => (
          <li key={r.t} className="flex min-h-9 items-center gap-2.5 text-sm">
            {ROW_ICON(r.kind)}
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
          </li>
        ))}
      </ul>
      {acts && acts.length > 0 && <Acts acts={acts} />}
    </section>
  )
}
