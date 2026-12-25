/**
 * A task on its own page, drawn three ways to choose from. `beside` keeps the talk on the page and
 * its details in a pane; `path` draws the lanes it goes through, with what each one checked; and
 * `result` opens on what was made, with the talk behind the chat button.
 */
import { CheckIcon, ChevronRightIcon, WifiOffIcon } from "lucide-react"
import { Fragment, type ReactNode } from "react"

import { cn } from "@/lib/utils"
import { botById } from "./bots"
import { BotText, MyBubble } from "./chat-parts"
import { CoinFace } from "./coin-face"
import { MoreButton } from "./options-menu"
import { BackButton, FootSlot, PillButton, SectionHead } from "./page-frame"
import { EventLine, ProjectBox } from "./project-board-chat"
import { WhoFace } from "./project-board-parts"
import {
  LANE_MARK,
  PROGRESS_CHECKS,
  REVIEW_CHECKS,
  laneOf,
  whoName,
  type LaneCheck,
  type LaneId,
  type Task,
} from "./project-board-data"
import { PrIcon, RowCard, TaskCoin } from "./project-tasks-parts"
import { useDevice } from "./responsive"
import { SheetHead } from "./sheets"
import { FlowPill, GREEN_FILL, LineDiff, StepRing, WorkSpinner } from "./work-marks"

export type TaskLook = "beside" | "path" | "result"

/* ---------- What one task holds ---------- */

interface Told {
  /** What was asked for, in a sentence or two. */
  ask: string
  /** What is different now, in one sentence. */
  now?: string
  files?: number
  /** The checks of the lane it is in, by id. */
  met: Record<string, boolean>
  note?: Record<string, string>
  talk: ReactNode
}

const READ: Told = {
  ask: "Threads you opened lately should open with no connection.",
  now: "Threads from the last 30 days open offline. Older ones say they need a connection.",
  files: 6,
  met: { second: true, comments: true },
  talk: (
    <>
      <MyBubble botName="Hermes" text="How far back does it go?" />
      <BotText text="30 days. That’s about 40 MB on your phone." />
      <EventLine t="Scout read it and found nothing" tone="green" at="12:20" />
      <BotText text="It’s ready when you are." />
    </>
  ),
}

const KEEP: Told = {
  ask: "What you write offline waits on the phone, and sends itself when you’re back.",
  files: 4,
  met: { asked: true, tests: true },
  note: { ci: "3 of 8 still running" },
  talk: (
    <>
      <MyBubble botName="Hermes" text="Keep unsent messages for 7 days, not forever." />
      <BotText text="Done. After 7 days a message asks if you still want to send it." />
      <EventLine t="Wrote 6 tests" tone="green" at="14:09" />
    </>
  ),
}

const toldOf = (t: Task): Told =>
  t.id === "read"
    ? READ
    : t.id === "keep"
      ? KEEP
      : { ask: `${t.title}.`, met: {}, talk: <BotText text="I’ll write here as I go." /> }

const checksOf = (lane: LaneId) =>
  lane === "review" ? REVIEW_CHECKS : lane === "progress" ? PROGRESS_CHECKS : []

/* ---------- Pieces all three share ---------- */

/** The top of the page: who is on it and what it waits for, as a project's own page opens. */
function TaskHead({
  task: t,
  onClose,
  onSay,
  coin = true,
  children,
}: {
  task: Task
  onClose: () => void
  onSay: (words: string) => void
  /** Left out where the page already shows who is on it. */
  coin?: boolean
  children?: ReactNode
}) {
  const phone = useDevice() === "phone"
  return (
    <header className={cn("flex min-h-14 items-center gap-3", phone && "pt-1")}>
      <span className="-mx-1.5">
        <BackButton to="Gots app" onClick={onClose} />
      </span>
      {coin && <TaskCoin task={t} />}
      <div className="min-w-0 flex-1">
        <p className="truncate text-lg leading-tight font-semibold">{whoName(t.who)}</p>
        <p
          className={cn(
            "truncate text-[13px]",
            t.needs ? "text-info-ink" : t.spin ? "text-success-ink" : "text-muted-foreground",
          )}
        >
          {t.line}
        </p>
      </div>
      {children}
      <MoreButton label="Task options" onOpen={() => onSay("Assign, link, copy or delete")} />
    </header>
  )
}

function TaskTitle({ children, sub }: { children: string; sub: string }) {
  const phone = useDevice() === "phone"
  return (
    <div className="flex flex-col gap-2">
      <h1
        className={cn(
          "font-semibold tracking-tight text-balance",
          phone ? "text-[28px] leading-[1.12]" : "text-[34px] leading-[1.1]",
        )}
      >
        {children}
      </h1>
      <p className="max-w-[60ch] text-base text-pretty text-muted-foreground">{sub}</p>
    </div>
  )
}

function CheckDot({ met }: { met?: boolean }) {
  return met ? (
    <span
      role="img"
      aria-label="Met"
      className={cn(
        GREEN_FILL,
        "inline-flex size-5 shrink-0 items-center justify-center rounded-full text-background",
      )}
    >
      <CheckIcon aria-hidden className="size-3" strokeWidth={3} />
    </span>
  ) : (
    <span
      role="img"
      aria-label="Not yet"
      className="size-5 shrink-0 rounded-full ring-2 ring-border ring-inset"
    />
  )
}

function CheckLines({ checks, told }: { checks: LaneCheck[]; told: Told }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {checks.map((c) => (
        <li key={c.id} className="flex items-start gap-2.5 text-[15px] leading-5">
          <CheckDot met={told.met[c.id]} />
          <span className={cn("min-w-0", told.met[c.id] && "text-muted-foreground")}>
            {c.id === "yes" ? "Your yes" : c.t}
            {told.note?.[c.id] && (
              <span className="block text-[13px] text-muted-foreground">{told.note[c.id]}</span>
            )}
          </span>
        </li>
      ))}
    </ul>
  )
}

/* ---------- 1 The details beside it ---------- */

/** Everything a task is, as rows: a pane beside the page, or a sheet over a phone's. */
export function TaskDetails({
  task: t,
  onSay,
  onClose,
}: {
  task: Task
  onSay: (words: string) => void
  /** On a phone, where the details are a sheet. */
  onClose?: () => void
}) {
  const told = toldOf(t)
  const checks = checksOf(t.lane)
  const met = checks.filter((c) => told.met[c.id]).length
  const line = "flex min-h-11 w-full items-center justify-between gap-3 text-left text-[15px]"
  return (
    <div className={cn("flex flex-col gap-6", onClose ? "px-4 pt-3 pb-8" : "px-6 pt-6 pb-8")}>
      {onClose && <SheetHead title="Details" sub={t.no} onClose={onClose} />}
      <div className="flex flex-col">
        <div className={line}>
          <span className="text-muted-foreground">State</span>
          <FlowPill flow={t.needs ? "needs" : t.spin ? "working" : "todo"}>
            {laneOf(t.lane).name}
          </FlowPill>
        </div>
        <button type="button" onClick={() => onSay("Hands it to someone else")} className={line}>
          <span className="text-muted-foreground">On it</span>
          <span className="flex items-center gap-2">
            <WhoFace id={t.who} size={24} />
            {whoName(t.who)}
          </span>
        </button>
        {t.pr && (
          <button type="button" onClick={() => onSay("Opens it on GitHub")} className={line}>
            <span className="text-muted-foreground">Pull request</span>
            <span className="flex items-center gap-2.5">
              <LineDiff add={t.pr.add} rem={t.pr.rem} />
              <PrIcon pr={t.pr} number />
            </span>
          </button>
        )}
        {t.request && (
          <div className={line}>
            <span className="text-muted-foreground">Part of</span>
            <span className="truncate">{t.request}</span>
          </div>
        )}
        {!onClose && (
          <div className={line}>
            <span className="text-muted-foreground">Number</span>
            <span className="tabular-nums">{t.no}</span>
          </div>
        )}
      </div>
      {checks.length > 0 && (
        <section aria-label="Checks" className="flex flex-col gap-3.5">
          <h2 className="flex items-center justify-between text-[15px] font-semibold">
            Checks
            <span className="font-medium text-muted-foreground tabular-nums">
              {met} of {checks.length}
            </span>
          </h2>
          <CheckLines checks={checks} told={told} />
        </section>
      )}
    </div>
  )
}

/** On a phone the details fold to one line under the title. */
function DetailsLine({ task: t, onOpen }: { task: Task; onOpen: () => void }) {
  const told = toldOf(t)
  const checks = checksOf(t.lane)
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onOpen}
      className="flex min-h-16 w-full items-center gap-3 rounded-3xl bg-card px-4 text-left ring-1 ring-border hover:bg-accent"
    >
      <StepRing
        done={checks.filter((c) => told.met[c.id]).length}
        total={checks.length}
        size={40}
      />
      <span className="min-w-0 flex-1 font-semibold">{laneOf(t.lane).name}</span>
      {t.pr && <PrIcon pr={t.pr} number />}
      <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
    </button>
  )
}

/* ---------- 2 The path it takes ---------- */

const WAY: LaneId[] = ["todo", "progress", "review", "done"]

/** What each lane of a task's way says for itself: done, going on, or still to come. */
function stopOf(t: Task, id: LaneId): { line: string; checks?: LaneCheck[] } {
  const at = WAY.indexOf(t.lane)
  const here = WAY.indexOf(id)
  if (id === "todo") return { line: at > here ? "You asked at 9:40" : "Next up" }
  if (id === "progress")
    return at > here
      ? { line: "4 checks met, 1 h 12 m" }
      : at === here
        ? { line: "Started 38 m ago", checks: PROGRESS_CHECKS }
        : { line: "4 checks" }
  if (id === "review")
    return at === here
      ? { line: "Here for 20 m", checks: REVIEW_CHECKS }
      : { line: "A second bot, then you" }
  return { line: t.lane === "review" ? "Once you approve" : "Merged" }
}

function Way({ task: t }: { task: Task }) {
  const phone = useDevice() === "phone"
  const told = toldOf(t)
  const at = WAY.indexOf(t.lane)
  return (
    <ol
      aria-label="The way to done"
      className={cn(
        phone
          ? "flex flex-col"
          : "grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]",
      )}
    >
      {WAY.map((id, i) => {
        const stop = stopOf(t, id)
        const now = i === at
        const past = i < at
        const last = i === WAY.length - 1
        const track = (reached: boolean) =>
          cn("rounded-full", reached ? GREEN_FILL : "bg-muted", phone ? "w-1 flex-1" : "h-1 flex-1")
        return (
          <li
            key={id}
            aria-current={now ? "step" : undefined}
            className={cn("flex min-w-0", phone ? "gap-4" : "flex-col gap-3")}
          >
            <div
              className={cn(
                "flex shrink-0 items-center gap-1.5",
                phone ? "w-12 flex-col" : "h-12 pr-1.5",
              )}
            >
              {now ? (
                <span
                  className={cn(
                    "inline-flex size-12 shrink-0 items-center justify-center rounded-full ring-2",
                    t.needs
                      ? "bg-info/12 ring-info"
                      : "bg-success/12 ring-primary dark:ring-success",
                  )}
                >
                  <CoinFace
                    coin={botById(t.who ?? "hermes")}
                    state={t.spin ? "busy" : "idle"}
                    size={34}
                    cue={false}
                  />
                </span>
              ) : (
                <span
                  className={cn(
                    "inline-flex size-7 shrink-0 items-center justify-center rounded-full",
                    past ? cn(GREEN_FILL, "text-background") : "ring-2 ring-border ring-inset",
                  )}
                >
                  {past && <CheckIcon aria-hidden className="size-4" strokeWidth={3} />}
                </span>
              )}
              {!last && <span aria-hidden className={track(past)} />}
            </div>
            <div
              className={cn(
                "flex min-w-0 flex-1 flex-col gap-3",
                phone ? (last ? "pt-0.5" : now ? "pt-1 pb-6" : "pt-0.5 pb-4") : "pr-6",
              )}
            >
              <div className={cn(!now && !past && "text-muted-foreground")}>
                <p className={cn("font-semibold", now && "text-xl leading-6")}>{laneOf(id).name}</p>
                <p className="text-sm text-muted-foreground">{stop.line}</p>
              </div>
              {stop.checks && <CheckLines checks={stop.checks} told={told} />}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

/* ---------- 3 What was made ---------- */

/** A screenshot the bot attached, drawn small: a thread with no connection, before and after. */
function Shot({ kind }: { kind: "before" | "after" | "older" }) {
  const name = { before: "Before", after: "After", older: "Older than 30 days" }[kind]
  return (
    <figure className="flex min-w-0 flex-col items-center gap-3">
      <div
        role="img"
        aria-label={
          kind === "before"
            ? "Before: a thread that won’t open offline"
            : kind === "after"
              ? "After: the same thread, open offline"
              : "An older thread, which says it needs a connection"
        }
        className="flex aspect-[9/17] w-full max-w-[190px] flex-col gap-2 overflow-hidden rounded-[26px] bg-background p-3 shadow-lg ring-1 ring-border"
      >
        <span className="flex items-center gap-1.5 text-[11px] font-semibold">
          <CoinFace coin={botById("hermes")} size={20} cue={false} />
          <span className="flex-1 truncate">
            {kind === "older" ? "Garden plan" : "Trip to Porto"}
          </span>
          <WifiOffIcon aria-hidden className="size-3 text-muted-foreground" />
        </span>
        {kind === "after" ? (
          <>
            <span className="mt-1 max-w-[85%] self-end rounded-xl bg-muted px-2 py-1.5 text-[10px] leading-snug">
              Which train gets in before noon?
            </span>
            <span className="text-[10px] leading-snug">
              The 8:39 from Lisbon. It gets in at 11:32.
            </span>
            <span className="max-w-[85%] self-end rounded-xl bg-muted px-2 py-1.5 text-[10px] leading-snug">
              And back on Sunday?
            </span>
            <span className="text-[10px] leading-snug">The 17:52 has seats.</span>
            <span className="mt-auto flex h-7 items-center rounded-full bg-muted px-2.5 text-[10px] text-muted-foreground">
              Sends when you’re back
            </span>
          </>
        ) : (
          <span className="m-auto flex flex-col items-center gap-1.5 text-center text-[10px] leading-snug text-muted-foreground">
            <WifiOffIcon aria-hidden className="size-5" />
            {kind === "before" ? "Can’t load this thread" : "Needs a connection"}
          </span>
        )}
      </div>
      <figcaption className="text-center text-sm font-medium text-muted-foreground">
        {name}
      </figcaption>
    </figure>
  )
}

function Made({ task: t, onSay }: { task: Task; onSay: (words: string) => void }) {
  const device = useDevice()
  const phone = device === "phone"
  const told = toldOf(t)
  const checks = checksOf(t.lane)
  const met = checks.filter((c) => told.met[c.id]).length
  const line =
    "flex min-h-14 w-full items-center gap-3 rounded-[18px] px-3 text-left text-base hover:bg-accent"
  return (
    <div className="flex flex-col gap-5">
      <section
        aria-label="Screenshots"
        className={cn(
          "rounded-[32px] bg-muted/70",
          phone ? "px-5 pt-6 pb-4" : "px-8 pt-7 pb-5",
          !told.now && "flex min-h-72 items-center justify-center",
        )}
      >
        {told.now ? (
          <div
            className={cn(
              "mx-auto grid justify-center",
              phone
                ? "grid-cols-2 gap-4"
                : cn("grid-cols-3 gap-8", device === "tablet" ? "max-w-[560px]" : "max-w-[640px]"),
            )}
          >
            <Shot kind="before" />
            <Shot kind="after" />
            {!phone && <Shot kind="older" />}
          </div>
        ) : (
          <p className="flex items-center gap-2.5 font-medium text-success-ink">
            <WorkSpinner className="size-4" />
            {t.line}
          </p>
        )}
      </section>
      <RowCard>
        {t.pr && (
          <button type="button" onClick={() => onSay("Opens it on GitHub")} className={line}>
            <span className="inline-flex w-5 justify-center">
              <PrIcon pr={t.pr} />
            </span>
            <span className="flex-1">{told.files ?? 1} files changed</span>
            <LineDiff add={t.pr.add} rem={t.pr.rem} className="text-[13px]" />
            <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
          </button>
        )}
        {checks.length > 0 && (
          <button type="button" onClick={() => onSay("Opens its checks")} className={line}>
            <CheckDot met={t.needs} />
            <span className="flex-1">
              {t.needs ? "Every check met but yours" : `${met} of ${checks.length} checks met`}
            </span>
            <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
          </button>
        )}
      </RowCard>
    </div>
  )
}

/** The talk about one task, in the pane or sheet the project's chat uses. */
export function TaskChat({
  task: t,
  onSay,
  onClose,
}: {
  task: Task
  onSay: (words: string) => void
  onClose: () => void
}) {
  const phone = useDevice() === "phone"
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className={cn("shrink-0", phone ? "px-4 pt-3" : "px-3 pt-5")}>
        <SheetHead title="Chat" sub={`About ${t.no}`} onClose={onClose} />
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-4">
        {toldOf(t).talk}
      </div>
      <ProjectBox
        label="Ask for a change"
        onSend={() => onSay("Sent")}
        className={phone ? "shrink-0" : "shrink-0 px-3 pb-5"}
      />
    </div>
  )
}

/** Your yes in one line, with the chat's button beside it on a phone. */
export function YesBar({
  yours,
  chat,
  onSay,
}: {
  /** It waits on you; until then the bar holds the chat's button alone. */
  yours?: boolean
  chat?: ReactNode
  onSay: (words: string) => void
}) {
  const phone = useDevice() === "phone"
  if (!yours && !chat) return null
  return (
    <FootSlot>
      <div className={cn("flex items-center gap-2", !yours ? "justify-end" : "justify-center")}>
        {yours && (
          <>
            <PillButton
              size={48}
              className={cn("text-base shadow-lg", phone ? "px-4" : "px-7")}
              onClick={() => onSay("Sent back")}
            >
              Send back
            </PillButton>
            <button
              type="button"
              onClick={() => onSay("Merged")}
              className={cn(
                "h-12 rounded-full bg-(--hub) font-semibold whitespace-nowrap text-primary-foreground shadow-lg",
                phone ? "min-w-0 flex-1 px-2" : "px-10",
              )}
            >
              Approve and merge
            </button>
          </>
        )}
        {chat}
      </div>
    </FootSlot>
  )
}

/* ---------- The page ---------- */

export function TaskLookPage({
  look,
  task: t,
  onClose,
  onDetails,
  onSay,
  action,
}: {
  look: TaskLook
  task: Task
  onClose: () => void
  onDetails: () => void
  onSay: (words: string) => void
  /** The header's own button, before … */
  action?: ReactNode
}) {
  const phone = useDevice() === "phone"
  const told = toldOf(t)
  const wide =
    look === "beside" ? "max-w-[680px]" : look === "path" ? "max-w-[1000px]" : "max-w-[860px]"
  return (
    <div className={cn("flex flex-col gap-5", phone ? "px-4 pt-1 pb-6" : "px-7 pt-4 pb-8")}>
      <TaskHead task={t} onClose={onClose} onSay={onSay} coin={look !== "path"}>
        {action}
      </TaskHead>
      <div className={cn("mx-auto flex w-full flex-col", wide, phone ? "gap-6" : "gap-8 pt-3")}>
        <TaskTitle sub={(look === "result" && told.now) || told.ask}>{t.title}</TaskTitle>
        {look === "beside" && (
          <Fragment>
            {phone && <DetailsLine task={t} onOpen={onDetails} />}
            <div className="flex flex-col gap-4">{told.talk}</div>
          </Fragment>
        )}
        {look === "path" && (
          <Fragment>
            <Way task={t} />
            <div className="flex max-w-[680px] flex-col gap-4">
              <SectionHead name="Talk" {...LANE_MARK.review} />
              {told.talk}
            </div>
          </Fragment>
        )}
        {look === "result" && <Made task={t} onSay={onSay} />}
      </div>
    </div>
  )
}
