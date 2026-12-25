/**
 * A task on its own page. It opens on what was made: pictures and recordings where there is something
 * to look at, two figures or a question where there isn't. Under that stands what the bot tested
 * before it called itself ready, each with the proof it left. The talk opens from the chat button.
 */
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ExternalLinkIcon,
  PlayIcon,
  TerminalIcon,
  WifiOffIcon,
  XIcon,
} from "lucide-react"
import { useState, type ReactNode } from "react"

import { cn } from "@/lib/utils"
import { botById } from "./bots"
import { BotText, MyBubble } from "./chat-parts"
import { CoinFace } from "./coin-face"
import { MoreButton } from "./options-menu"
import { BackButton, FootSlot, PillButton } from "./page-frame"
import { EventLine, ProjectBox } from "./project-tasks-parts"
import {
  PROGRESS_CHECKS,
  REVIEW_CHECKS,
  whoName,
  type LaneCheck,
  type LaneId,
  type Task,
} from "./project-tasks-data"
import { PrIcon, RowCard, TaskCoin } from "./project-tasks-parts"
import { useDevice } from "./responsive"
import { SheetHead } from "./sheets"
import { GREEN_FILL, LineDiff, WorkSpinner } from "./work-marks"

/* ---------- What one task holds ---------- */

/** One thing the bot tried, how it went, and what it left behind to show for it. */
interface Tried {
  t: string
  state: "pass" | "fail" | "running" | "skip"
  /** The result, in a word or a figure. */
  got?: string
  proof?: "clip" | "log"
}

/** What takes the top of the page. */
type Stage =
  | { kind: "shots"; shots: ShotKind[] }
  | { kind: "figures"; was: [string, string]; now: [string, string]; bad?: boolean }
  | { kind: "ask"; q: string; why: string; options: [string, string] }

interface Told {
  /** What was asked for or what is different now, in a sentence or two. */
  line: string
  stage?: Stage
  tried: Tried[]
  files?: number
  /** The checks of the lane it is in, by id. */
  met: Record<string, boolean>
  note?: Record<string, string>
  talk: ReactNode
}

const TOLD: Record<string, Told> = {
  read: {
    line: "Threads from the last 30 days open offline. Older ones say they need a connection.",
    stage: { kind: "shots", shots: ["before", "after", "clip", "older"] },
    tried: [
      { t: "A thread opens with the network off", state: "pass", got: "0:24", proof: "clip" },
      { t: "It catches up once it’s back", state: "pass", got: "5 of 5", proof: "log" },
      { t: "It opens as fast as before", state: "pass", got: "0.8 s", proof: "log" },
      { t: "Every other test still passes", state: "pass", got: "412", proof: "log" },
      { t: "On a real iPhone", state: "skip", got: "Not tested" },
    ],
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
  },
  keep: {
    line: "What you write offline waits on the phone, and sends itself when you’re back.",
    tried: [
      { t: "A message outlives a restart", state: "pass", got: "5 of 5", proof: "log" },
      { t: "Every other test still passes", state: "pass", got: "418", proof: "log" },
      { t: "It sends itself once it’s back", state: "running", got: "Recording" },
    ],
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
  },
  drawer: {
    line: "The drawer now closes 40 ms later than its test allows.",
    stage: { kind: "figures", was: ["200 ms", "Allowed"], now: ["240 ms", "Took"], bad: true },
    tried: [
      { t: "The drawer closes in time", state: "fail", got: "240 ms", proof: "log" },
      { t: "It follows your finger", state: "pass", got: "0:09", proof: "clip" },
      { t: "Every other test still passes", state: "pass", got: "409", proof: "log" },
    ],
    files: 3,
    met: { asked: true, tests: true, shots: true },
    note: { ci: "drawer.test.tsx failed" },
    talk: (
      <>
        <EventLine t="A check failed on the pull request" tone="danger" at="13:40" />
        <BotText text="I’m waiting for the animation to end instead of a fixed time." />
      </>
    ),
  },
  stuck: {
    line: "The drawer closes 40 ms later than its test allows, and two fixes didn’t get it there.",
    stage: {
      kind: "ask",
      q: "How long may the drawer take?",
      why: "At 200 ms the new animation has to go. At 240 ms the test changes.",
      options: ["200 ms", "240 ms"],
    },
    tried: [
      { t: "Waited for the animation to end", state: "fail", got: "240 ms", proof: "log" },
      { t: "Drew fewer rows while it moves", state: "fail", got: "236 ms", proof: "log" },
      { t: "It follows your finger", state: "pass", got: "0:09", proof: "clip" },
    ],
    files: 3,
    met: { asked: true, tests: true, shots: true },
    note: { ci: "drawer.test.tsx failed" },
    talk: (
      <>
        <EventLine t="The second fix failed too" tone="danger" at="13:58" />
        <BotText text="I stopped after two tries. It needs a choice from you." />
      </>
    ),
  },
  outsider: {
    line: "“It closes as soon as I open a thread with 2,000 messages, on a Pixel 6.”",
    stage: {
      kind: "ask",
      q: "Let a bot read this?",
      why: "Someone outside your team wrote it, so no bot has seen it yet.",
      options: ["Not now", "Let it read"],
    },
    tried: [],
    met: {},
    // Nobody to talk to yet: the page leaves its chat button out.
    talk: null,
  },
  sync: {
    line: "Sync stops when an old phone and a new one write at the same time.",
    stage: {
      kind: "ask",
      q: "Keep the old sync format?",
      why: "Old phones still send it. Keeping both adds about 90 lines.",
      options: ["Drop it", "Keep both"],
    },
    tried: [{ t: "It stalls the same way here", state: "pass", got: "3 of 3", proof: "log" }],
    met: { asked: true },
    talk: <BotText text="I found it. Two formats write to the same place." />,
  },
  synctest: {
    line: "The test waited on a real clock. It uses a fake one now.",
    stage: { kind: "figures", was: ["3 of 20", "Runs failed before"], now: ["0 of 20", "Now"] },
    tried: [
      { t: "The sync test, 20 times over", state: "pass", got: "20 of 20", proof: "log" },
      { t: "It still catches a real stall", state: "pass", got: "1 of 1", proof: "log" },
      { t: "Every other test still passes", state: "pass", got: "406", proof: "log" },
    ],
    files: 2,
    met: {},
    talk: (
      <>
        <EventLine t="Scout read it and found nothing" tone="green" at="09:12" />
        <EventLine t="You merged it" tone="merged" at="09:14" />
      </>
    ),
  },
}

const toldOf = (t: Task): Told =>
  TOLD[t.told ?? t.id] ?? {
    line: "",
    tried: [],
    met: {},
    talk: <BotText text="I’ll write here as I go." />,
  }

const checksOf = (lane: LaneId) =>
  lane === "review" ? REVIEW_CHECKS : lane === "progress" ? PROGRESS_CHECKS : []

/* ---------- The top ---------- */

/** The top of the page: who is on it and what it waits for, as a project's own page opens. */
function TaskHead({
  task: t,
  onClose,
  onSay,
  children,
}: {
  task: Task
  onClose: () => void
  onSay: (words: string) => void
  children?: ReactNode
}) {
  const phone = useDevice() === "phone"
  return (
    <header className={cn("flex min-h-14 items-center gap-3", phone && "pt-1")}>
      <span className="-mx-1.5">
        <BackButton to="Gots app" onClick={onClose} />
      </span>
      <TaskCoin task={t} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-lg leading-tight font-semibold">
          {t.told === "outsider" ? t.no : whoName(t.who)}
        </p>
        <p
          className={cn(
            "truncate text-[13px]",
            t.needs ? "text-info-ink" : t.spin ? "text-success-ink" : "text-muted-foreground",
          )}
        >
          {t.lane === "done" ? `Done · ${t.line}` : t.line}
        </p>
      </div>
      {children}
      <MoreButton label="Task options" onOpen={() => onSay("Assign, link, copy or delete")} />
    </header>
  )
}

function TaskTitle({ children, sub }: { children: string; sub?: string }) {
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
      {sub && <p className="max-w-[60ch] text-base text-pretty text-muted-foreground">{sub}</p>}
    </div>
  )
}

/* ---------- What was made ---------- */

type ShotKind = "before" | "after" | "clip" | "older"

/** What the bot attached, drawn small: a thread with no connection, in pictures and a recording. */
function Shot({ kind, onOpen }: { kind: ShotKind; onOpen: () => void }) {
  const name = {
    before: "Before",
    after: "After",
    clip: "Going offline",
    older: "Older than 30 days",
  }[kind]
  return (
    <figure className="flex w-[44%] max-w-[190px] shrink-0 snap-center flex-col items-center gap-3 @xl:w-full @xl:max-w-[172px]">
      <button
        type="button"
        aria-label={
          kind === "clip"
            ? "Play the recording, Going offline, 24 seconds"
            : `Open the picture, ${name}`
        }
        onClick={onOpen}
        className="relative flex aspect-[9/17] w-full max-w-[190px] flex-col gap-2 overflow-hidden rounded-[26px] bg-background p-3 text-left shadow-lg ring-1 ring-border"
      >
        <span className="flex items-center gap-1.5 text-[11px] font-semibold">
          <CoinFace coin={botById("hermes")} size={20} cue={false} />
          <span className="flex-1 truncate">
            {kind === "older" ? "Garden plan" : "Trip to Porto"}
          </span>
          <WifiOffIcon aria-hidden className="size-3 text-muted-foreground" />
        </span>
        {kind === "after" || kind === "clip" ? (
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
            <span className="mt-auto flex h-7 shrink-0 items-center overflow-hidden rounded-full bg-muted px-2.5 text-[10px] whitespace-nowrap text-muted-foreground">
              Sends when you’re back
            </span>
          </>
        ) : (
          <span className="m-auto flex flex-col items-center gap-1.5 text-center text-[10px] leading-snug text-muted-foreground">
            <WifiOffIcon aria-hidden className="size-5" />
            {kind === "before" ? "Can’t load this thread" : "Needs a connection"}
          </span>
        )}
        {kind === "clip" && (
          <span className="absolute inset-0 flex items-center justify-center bg-background/40">
            <span className="inline-flex size-14 items-center justify-center rounded-full bg-foreground text-background">
              <PlayIcon aria-hidden className="size-6 fill-current" />
            </span>
            <span className="absolute right-3 bottom-3 rounded-full bg-foreground px-2 py-0.5 text-[11px] font-semibold text-background tabular-nums">
              0:24
            </span>
          </span>
        )}
      </button>
      <figcaption className="text-center text-sm font-medium text-muted-foreground">
        {name}
      </figcaption>
    </figure>
  )
}

/** Two figures where there is nothing to look at: how it was, and how it is. */
function Figures({ was, now, bad }: Extract<Stage, { kind: "figures" }>) {
  const one = ([big, small]: [string, string], look: string) => (
    <div className="min-w-0">
      <p
        className={cn(
          "text-[40px] leading-none font-semibold tracking-tight whitespace-nowrap tabular-nums @xl:text-[64px]",
          look,
        )}
      >
        {big}
      </p>
      <p className="mt-2 text-sm font-medium text-muted-foreground">{small}</p>
    </div>
  )
  return (
    <div className="grid w-full grid-cols-2 gap-5">
      {one(was, "text-muted-foreground")}
      {one(now, bad ? "text-destructive-ink" : "text-success-ink")}
    </div>
  )
}

function StageCard({ task: t, onSay }: { task: Task; onSay: (words: string) => void }) {
  const stage = toldOf(t).stage
  const box = "rounded-[32px] bg-muted/70"
  if (!stage)
    return (
      <div
        className={cn(
          box,
          "flex items-center justify-center gap-2.5 px-6 font-medium",
          t.spin ? "min-h-60 text-success-ink" : "min-h-36 text-muted-foreground",
        )}
      >
        {t.spin && <WorkSpinner className="size-4" />}
        {t.line}
      </div>
    )
  if (stage.kind === "shots")
    return (
      <section
        aria-label="Pictures and recordings"
        className={cn(
          box,
          // A phone shows two and swipes to the rest; anything wider shows them all.
          "flex snap-x scroll-px-5 [scrollbar-width:none] gap-4 overflow-x-auto px-5 pt-6 pb-4 @xl:grid @xl:auto-cols-fr @xl:grid-flow-col @xl:justify-items-center @xl:gap-6 @xl:px-7",
        )}
      >
        {stage.shots.map((kind) => (
          <Shot
            key={kind}
            kind={kind}
            onOpen={() => onSay(kind === "clip" ? "Plays the recording" : "Opens the picture")}
          />
        ))}
      </section>
    )
  if (stage.kind === "ask")
    return (
      <section
        aria-label="A question for you"
        className="flex flex-col gap-5 rounded-[32px] bg-info/10 p-6 @xl:p-8"
      >
        <div className="flex flex-col gap-1.5">
          <h2 className="text-[22px] leading-7 font-semibold text-balance">{stage.q}</h2>
          <p className="text-base text-pretty text-muted-foreground">{stage.why}</p>
        </div>
        <div className="grid max-w-md grid-cols-2 gap-2">
          {stage.options.map((o) => (
            <PillButton
              key={o}
              size={48}
              className="bg-background text-base"
              onClick={() => onSay("Sent")}
            >
              {o}
            </PillButton>
          ))}
        </div>
      </section>
    )
  return (
    <section aria-label="What changed" className={cn(box, "flex px-6 py-9 @xl:px-10 @xl:py-14")}>
      <Figures {...stage} />
    </section>
  )
}

/* ---------- What was tested ---------- */

function Dot({ state }: { state: Tried["state"] }) {
  if (state === "running")
    return (
      <span className="inline-flex size-5 shrink-0 items-center justify-center">
        <WorkSpinner className="size-4" />
      </span>
    )
  if (state === "skip")
    return (
      <span
        role="img"
        aria-label="Not yet"
        className="size-5 shrink-0 rounded-full ring-2 ring-border ring-inset"
      />
    )
  const Icon = state === "pass" ? CheckIcon : XIcon
  return (
    <span
      role="img"
      aria-label={state === "pass" ? "Passed" : "Failed"}
      className={cn(
        state === "pass" ? GREEN_FILL : "bg-destructive",
        "inline-flex size-5 shrink-0 items-center justify-center rounded-full text-background",
      )}
    >
      <Icon aria-hidden className="size-3" strokeWidth={3} />
    </span>
  )
}

const LINE =
  "flex min-h-14 w-full items-center gap-3 rounded-[18px] px-3 text-left text-base hover:bg-accent"

/** What the bot tried before it called itself ready. A row opens the recording or the log it left. */
function Tests({ task: t, onSay }: { task: Task; onSay: (words: string) => void }) {
  const { tried } = toldOf(t)
  if (!tried.length) return null
  const passed = tried.filter((x) => x.state === "pass").length
  return (
    <section aria-label="Tested" className="flex min-w-0 flex-col gap-2">
      <h2 className="flex items-baseline justify-between px-1 font-semibold">
        What {whoName(t.who)} tested
        <span className="text-sm font-medium text-muted-foreground tabular-nums">
          {passed} of {tried.length}
        </span>
      </h2>
      <RowCard>
        {tried.map((x) => {
          const Proof = x.proof === "clip" ? PlayIcon : TerminalIcon
          const inner = (
            <>
              <Dot state={x.state} />
              <span
                className={cn(
                  "min-w-0 flex-1 leading-snug",
                  x.state === "skip" && "text-muted-foreground",
                )}
              >
                {x.t}
              </span>
              <span
                className={cn(
                  "shrink-0 text-sm whitespace-nowrap tabular-nums",
                  x.state === "fail"
                    ? "text-destructive-ink"
                    : x.state === "running"
                      ? "text-success-ink"
                      : "text-muted-foreground",
                )}
              >
                {x.got}
              </span>
              {x.proof && <Proof aria-hidden className="size-4 shrink-0 text-muted-foreground" />}
            </>
          )
          return x.proof ? (
            <button
              key={x.t}
              type="button"
              onClick={() => onSay(x.proof === "clip" ? "Plays the recording" : "Opens its log")}
              className={LINE}
            >
              {inner}
            </button>
          ) : (
            <div key={x.t} className={cn(LINE, "hover:bg-transparent")}>
              {inner}
            </div>
          )
        })}
      </RowCard>
    </section>
  )
}

/** The code behind it, and what the lane still asks for, folded to a line each. */
function Behind({
  task: t,
  open: startOpen,
  onSay,
}: {
  task: Task
  open?: boolean
  onSay: (words: string) => void
}) {
  const [open, setOpen] = useState(!!startOpen)
  const told = toldOf(t)
  const checks = checksOf(t.lane)
  const met = checks.filter((c) => told.met[c.id]).length
  const failed = t.pr?.checks === "fail"
  if (!t.pr && !told.tried.length) return null
  return (
    <section aria-label="Pull request" className="flex min-w-0 flex-col gap-2">
      <h2 className="flex items-baseline justify-between px-1 font-semibold">
        {t.pr ? "Pull request" : "Checks"}
        {t.pr && (
          <span className="text-sm font-medium text-muted-foreground tabular-nums">#{t.pr.n}</span>
        )}
      </h2>
      <RowCard>
        {t.pr && (
          <button type="button" onClick={() => onSay("Opens it on GitHub")} className={LINE}>
            <span className="inline-flex w-5 justify-center">
              <PrIcon pr={t.pr} />
            </span>
            <span className="flex-1">{told.files ?? 5} files</span>
            <LineDiff add={t.pr.add} rem={t.pr.rem} className="text-[13px]" />
            <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
          </button>
        )}
        {checks.length > 0 && (
          <>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
              className={LINE}
            >
              <Dot state={failed ? "fail" : t.lane === "review" && t.needs ? "pass" : "skip"} />
              <span className="flex-1">
                {t.lane === "review" && t.needs
                  ? "Ready to merge"
                  : `${met} of ${checks.length} checks met`}
              </span>
              <ChevronDownIcon
                aria-hidden
                className={cn(
                  "size-4 text-muted-foreground transition-transform motion-reduce:transition-none",
                  open && "rotate-180",
                )}
              />
            </button>
            {open && <LaneLines checks={checks} told={told} failed={failed} />}
          </>
        )}
      </RowCard>
    </section>
  )
}

function LaneLines({
  checks,
  told,
  failed,
}: {
  checks: LaneCheck[]
  told: Told
  failed?: boolean
}) {
  return (
    <ul className="flex flex-col gap-3 px-3 pt-2.5 pb-3.5">
      {checks.map((c) => (
        <li key={c.id} className="flex items-start gap-3 text-[15px] leading-5">
          <Dot state={told.met[c.id] ? "pass" : failed && c.id === "ci" ? "fail" : "skip"} />
          <span className={cn("min-w-0", told.met[c.id] && "text-muted-foreground")}>
            {c.id === "yes" ? "You merge it on GitHub" : c.t}
            {told.note?.[c.id] && (
              <span className="block text-[13px] text-muted-foreground">{told.note[c.id]}</span>
            )}
          </span>
        </li>
      ))}
    </ul>
  )
}

/* ---------- The talk, and your part ---------- */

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

/**
 * Your part in one line, with the chat's button beside it on a phone. The app never merges: you do that
 * on GitHub, and the task follows once GitHub says so.
 */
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
              onClick={() => onSay("Opens it on GitHub")}
              className={cn(
                "inline-flex h-12 items-center justify-center gap-2 rounded-full bg-(--hub) font-semibold whitespace-nowrap text-primary-foreground shadow-lg",
                phone ? "min-w-0 flex-1 px-2" : "px-10",
              )}
            >
              <ExternalLinkIcon aria-hidden className="size-4.5" />
              Open on GitHub
            </button>
          </>
        )}
        {chat}
      </div>
    </FootSlot>
  )
}

/* ---------- The page ---------- */

export function TaskPage({
  task: t,
  checks,
  onClose,
  onSay,
  action,
}: {
  task: Task
  /** Its lane's checks start open. */
  checks?: boolean
  onClose: () => void
  onSay: (words: string) => void
  /** The header's own button, before … */
  action?: ReactNode
}) {
  const phone = useDevice() === "phone"
  return (
    <div className={cn("flex flex-col gap-5", phone ? "px-4 pt-1 pb-6" : "px-7 pt-4 pb-8")}>
      <TaskHead task={t} onClose={onClose} onSay={onSay}>
        {action}
      </TaskHead>
      {/* The chat's pane narrows the page, so what stands side by side follows its own width. */}
      <div
        className={cn(
          "@container mx-auto flex w-full max-w-[960px] flex-col gap-6",
          !phone && "pt-3",
        )}
      >
        <TaskTitle sub={toldOf(t).line}>{t.title}</TaskTitle>
        <StageCard task={t} onSay={onSay} />
        <div className="grid items-start gap-6 @3xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] @3xl:gap-5">
          <Tests task={t} onSay={onSay} />
          <Behind task={t} open={checks} onSay={onSay} />
        </div>
      </div>
    </div>
  )
}
