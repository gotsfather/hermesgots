/**
 * A task on its own page. On the left, what it is for and the proof: pictures and recordings where
 * there is something to look at, a question where it waits on you, and what the bot tested. Before
 * anyone starts, the same list says when it will be done. On the right, its facts in one card. Nothing
 * holds a place for what isn't there yet. The talk opens from the chat button.
 */
import {
  CheckIcon,
  ChevronDownIcon,
  ExternalLinkIcon,
  PlayIcon,
  TerminalIcon,
  Undo2Icon,
  WifiOffIcon,
  XIcon,
} from "lucide-react"
import { useState, type ReactNode } from "react"

import { cn } from "@/lib/utils"
import { botById } from "./bots"
import { BotText, MyBubble } from "./chat-parts"
import { CoinFace } from "./coin-face"
import { MoreButton } from "./options-menu"
import { BackButton, FootSlot, HeadAction, PillButton } from "./page-frame"
import { EventLine, ProjectBox } from "./project-tasks-parts"
import {
  PROGRESS_CHECKS,
  REVIEW_CHECKS,
  awaitsMerge,
  laneOf,
  whoName,
  type LaneCheck,
  type LaneId,
  type Task,
  type TaskSource,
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
  /** What a failed one was held to. */
  sub?: string
  proof?: "clip" | "log"
}

/** What stands over the tests: something to look at, or a question. */
type Stage =
  | { kind: "shots"; shots: ShotKind[] }
  | { kind: "ask"; q: string; why: string; options: [string, string] }

interface Told {
  /** What was asked for or what is different now, in a sentence or two. */
  line: string
  stage?: Stage
  /** What has to be true before it is done, written down before anyone starts. */
  wants?: string[]
  tried?: Tried[]
  /** The checks of the lane it is in, by id. */
  met?: Record<string, boolean>
  note?: Record<string, string>
  talk?: ReactNode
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
    line: "The drawer follows your finger, and no longer jumps when you let go.",
    tried: [
      {
        t: "The drawer closes in time",
        state: "fail",
        got: "240 ms",
        sub: "200 ms allowed",
        proof: "log",
      },
      { t: "It follows your finger", state: "pass", got: "0:09", proof: "clip" },
      { t: "Every other test still passes", state: "pass", got: "409", proof: "log" },
    ],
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
    line: "It failed 3 runs in 20, because it waited on a real clock. It uses a fake one now.",
    tried: [
      { t: "The sync test, 20 times over", state: "pass", got: "20 of 20", proof: "log" },
      { t: "It still catches a real stall", state: "pass", got: "1 of 1", proof: "log" },
      { t: "Every other test still passes", state: "pass", got: "406", proof: "log" },
    ],
    met: {},
    talk: (
      <>
        <EventLine t="Scout read it and found nothing" tone="green" at="09:12" />
        <EventLine t="You merged it" tone="merged" at="09:14" />
      </>
    ),
  },
  since: {
    line: "A short list on top of a thread: who wrote, what a bot finished, and what waits on you.",
    wants: [
      "It shows after 8 hours away",
      "Each line opens the message it is about",
      "It goes once you’ve read it",
    ],
  },
  uploads: {
    line: "A photo picked without a connection should wait, as a message does.",
    wants: [
      "A photo picked offline sends itself later",
      "It waits through a restart",
      "You can take it back while it waits",
    ],
  },
  rename: {
    line: "Renaming a thread takes three taps. A tap on its title should do.",
    wants: ["A tap on the title edits it", "Escape keeps the old name", "It works on a phone too"],
  },
  order: {
    line: "What you wrote offline should arrive in the order you wrote it.",
    wants: [
      "Ten messages arrive in order",
      "One that fails holds back the rest",
      "The order outlives a restart",
    ],
  },
  waiting: {
    line: "One line over the box says how many messages wait, and opens them.",
    wants: [
      "The count is right without a connection",
      "You can delete one that waits",
      "The line goes once all are sent",
    ],
  },
  dark: {
    line: "Canvas stays white while the rest of the app is dark.",
    wants: [
      "Every tool can be read in the dark",
      "Your own pages keep their colours",
      "Light mode looks as it did",
    ],
  },
  roster: {
    line: "On a tablet the roster stands in two columns, not one stretched list.",
    stage: { kind: "shots", shots: ["roster-before", "roster-after"] },
    tried: [
      { t: "Turning the tablet keeps your place", state: "pass", got: "0:12", proof: "clip" },
      { t: "Phones look as they did", state: "pass", got: "14 of 14", proof: "log" },
      { t: "Every other test still passes", state: "pass", got: "411", proof: "log" },
    ],
    met: { comments: true },
    talk: <EventLine t="Scout started reading it" tone="green" at="13:52" />,
  },
  export: {
    line: "Share on a meeting now makes a page: its notes, who said what, and what to do next.",
    stage: { kind: "shots", shots: ["page", "page-phone"] },
    tried: [
      { t: "A two-hour meeting exports", state: "pass", got: "1.9 s", proof: "log" },
      { t: "It opens without the app", state: "pass", got: "0:16", proof: "clip" },
      { t: "Every other test still passes", state: "pass", got: "398", proof: "log" },
    ],
    talk: <EventLine t="You merged it" tone="merged" at="Yesterday" />,
  },
  icon: {
    line: "You picked the face, out of four.",
    stage: { kind: "shots", shots: ["icon"] },
    talk: <BotText text="It goes out with the next build." />,
  },
}

const toldOf = (t: Task): Told => TOLD[t.told ?? t.id] ?? { line: "" }

/** Nobody has begun: what it will show and test is still to come. */
const waits = (t: Task) => t.lane === "backlog" || t.lane === "todo"

const checksOf = (lane: LaneId) =>
  lane === "review" ? REVIEW_CHECKS : lane === "progress" ? PROGRESS_CHECKS : []

/* ---------- The top ---------- */

/** The top of the page: who is on it and what it waits for, as a project's own page opens. */
function TaskHead({
  task: t,
  onClose,
  onStart,
  onSay,
  children,
}: {
  task: Task
  onClose: () => void
  onStart: () => void
  onSay: (words: string) => void
  children?: ReactNode
}) {
  const device = useDevice()
  const phone = device === "phone"
  const desktop = device === "desktop"
  return (
    <header className={cn("flex min-h-14 items-center gap-3", phone && "pt-1")}>
      <span className="-mx-1.5">
        <BackButton to="Gots app" onClick={onClose} />
      </span>
      <TaskCoin task={t} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-lg leading-tight font-semibold">
          {t.who ? whoName(t.who) : t.no}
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
      {/* One that waits for another starts by itself. */}
      {waits(t) && !t.needs && !t.after && (
        <HeadAction icon={PlayIcon} dark onClick={onStart}>
          Start now
        </HeadAction>
      )}
      {awaitsMerge(t) && desktop && (
        <>
          <HeadAction icon={Undo2Icon} onClick={() => onSay("Sent back")}>
            Send back
          </HeadAction>
          <HeadAction icon={ExternalLinkIcon} dark onClick={() => onSay("Opens it on GitHub")}>
            Open on GitHub
          </HeadAction>
        </>
      )}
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
          phone ? "text-[26px] leading-[1.15]" : "text-[28px] leading-[1.15]",
        )}
      >
        {children}
      </h1>
      {sub && <p className="max-w-[60ch] text-base text-pretty text-muted-foreground">{sub}</p>}
    </div>
  )
}

/* ---------- What was made ---------- */

type ShotKind =
  | "before"
  | "after"
  | "clip"
  | "older"
  | "roster-before"
  | "roster-after"
  | "page"
  | "page-phone"
  | "icon"

const SHOT_NAME: Record<ShotKind, string> = {
  before: "Before",
  after: "After",
  clip: "Going offline",
  older: "Older than 30 days",
  "roster-before": "Before",
  "roster-after": "After",
  page: "The page",
  "page-phone": "On a phone",
  icon: "The new icon",
}

/** How wide each shape stands: a phone shows two of its own shape, and swipes to the rest. */
const PHONE_SHOT = "w-[42%] max-w-[172px] @xl:w-auto @xl:flex-1"
const SHOT_SHAPE: Partial<Record<ShotKind, [box: string, picture: string]>> = {
  "roster-before": ["w-[78%] @xl:w-auto @xl:flex-1", "aspect-[4/3] rounded-[20px]"],
  "roster-after": ["w-[78%] @xl:w-auto @xl:flex-1", "aspect-[4/3] rounded-[20px]"],
  page: ["min-w-0 flex-1 max-w-[412px]", "aspect-[6/5] rounded-[14px] @xl:aspect-[16/9]"],
  "page-phone": [PHONE_SHOT, "aspect-[3/4] rounded-[20px]"],
  icon: ["w-28", "aspect-square rounded-[28px]"],
}

/** A thread with no connection, before and after. */
function ThreadShot({ kind }: { kind: ShotKind }) {
  return (
    <>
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
          <span className="inline-flex size-12 items-center justify-center rounded-full bg-foreground text-background">
            <PlayIcon aria-hidden className="size-5 fill-current" />
          </span>
          <span className="absolute right-3 bottom-3 rounded-full bg-foreground px-2 py-0.5 text-[11px] font-semibold text-background tabular-nums">
            0:24
          </span>
        </span>
      )}
    </>
  )
}

const ROSTER = [
  ["hermes", "Home server"],
  ["scout", "Reads the web"],
  ["courier", "Runs errands"],
] as const

function RosterShot({ two }: { two: boolean }) {
  return (
    <>
      <span className="text-[13px] font-semibold">Roster</span>
      <span className={cn("grid gap-2", two && "grid-cols-2")}>
        {ROSTER.map(([id, does]) => (
          <span key={id} className="flex items-center gap-2 rounded-xl bg-muted/70 p-2">
            <CoinFace coin={botById(id)} size={24} cue={false} />
            <span className="min-w-0 text-[10px] leading-tight">
              <span className="block font-semibold">{whoName(id)}</span>
              <span className="block truncate text-muted-foreground">{does}</span>
            </span>
          </span>
        ))}
      </span>
    </>
  )
}

function PageShot() {
  return (
    <>
      <span className="text-[13px] leading-tight font-semibold">Team sync</span>
      <span className="text-[10px] text-muted-foreground">Dec 23, 42 minutes</span>
      <span className="mt-1 text-[10px] leading-snug">
        The Android build goes to testers on Monday. Dictation stays as it is until then.
      </span>
      <span className="mt-1 text-[10px] font-semibold">To do</span>
      {["Send the build to testers", "Rename a thread from its header"].map((t) => (
        <span key={t} className="flex items-center gap-1.5 text-[10px] leading-snug">
          <span
            aria-hidden
            className="size-2.5 shrink-0 rounded-[3px] ring-1 ring-muted-foreground"
          />
          {t}
        </span>
      ))}
    </>
  )
}

/** What the bot attached, drawn small. It opens full size. */
function Shot({ kind, onOpen }: { kind: ShotKind; onOpen: () => void }) {
  const [box, picture] = SHOT_SHAPE[kind] ?? [PHONE_SHOT, "aspect-[9/17] rounded-[24px]"]
  return (
    <figure className={cn("flex shrink-0 snap-start flex-col gap-2 @xl:min-w-0 @xl:shrink", box)}>
      <button
        type="button"
        aria-label={
          kind === "clip"
            ? "Play the recording, Going offline, 24 seconds"
            : `Open the picture, ${SHOT_NAME[kind]}`
        }
        onClick={onOpen}
        className={cn(
          "relative flex w-full flex-col gap-2 overflow-hidden bg-card p-3 text-left ring-1 ring-border ring-inset",
          picture,
        )}
      >
        {kind === "icon" ? (
          <span className="m-auto">
            <CoinFace coin={botById("hermes")} size={64} cue={false} />
          </span>
        ) : kind === "page" || kind === "page-phone" ? (
          <PageShot />
        ) : kind === "roster-before" || kind === "roster-after" ? (
          <RosterShot two={kind === "roster-after"} />
        ) : (
          <ThreadShot kind={kind} />
        )}
      </button>
      <figcaption className="px-1 text-[13px] text-muted-foreground">{SHOT_NAME[kind]}</figcaption>
    </figure>
  )
}

/** Something to look at, or a question. Most tasks have neither, and then nothing stands here. */
function StageCard({ task: t, onSay }: { task: Task; onSay: (words: string) => void }) {
  const stage = toldOf(t).stage
  if (!stage) return null
  if (stage.kind === "shots")
    return waits(t) ? null : (
      <section
        aria-label="Pictures and recordings"
        // A phone shows two and swipes to the rest; anything wider shows them all.
        className="-mx-4 flex snap-x scroll-px-4 [scrollbar-width:none] gap-3 overflow-x-auto px-4 @xl:mx-0 @xl:gap-4 @xl:overflow-visible @xl:px-0"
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
  return (
    <section
      aria-label="A question for you"
      className="flex flex-col gap-4 rounded-3xl bg-info/10 p-5"
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-lg leading-6 font-semibold text-balance">{stage.q}</h2>
        <p className="text-[15px] text-pretty text-muted-foreground">{stage.why}</p>
      </div>
      <div className="flex gap-2">
        {stage.options.map((o) => (
          <PillButton
            key={o}
            size={44}
            className="flex-1 bg-background px-5 text-base @xl:flex-none"
            onClick={() => onSay("Sent")}
          >
            {o}
          </PillButton>
        ))}
      </div>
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
  "flex min-h-12 w-full items-center gap-3 rounded-[18px] px-3 py-1.5 text-left text-base hover:bg-accent"

/**
 * What the bot tried before it called itself ready. A row opens the recording or the log it left.
 * Until it has tried anything, the list says what has to be true for the task to be done.
 */
function Tests({ task: t, onSay }: { task: Task; onSay: (words: string) => void }) {
  const { tried: did = [], wants = did.map((x) => x.t) } = toldOf(t)
  const open = waits(t) || !did.length
  const tried = open ? wants.map((w): Tried => ({ t: w, state: "skip" })) : did
  if (!tried.length) return null
  const passed = tried.filter((x) => x.state === "pass").length
  return (
    <section aria-label={open ? "Done when" : "Tested"} className="flex min-w-0 flex-col gap-2">
      <h2 className="flex items-baseline justify-between px-1 font-semibold">
        {open ? "Done when" : `What ${whoName(t.who)} tested`}
        {!open && (
          <span className="text-sm font-medium text-muted-foreground tabular-nums">
            {passed} of {tried.length}
          </span>
        )}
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
                  x.state === "skip" && !open && "text-muted-foreground",
                )}
              >
                {x.t}
                {x.sub && <span className="block text-[13px] text-muted-foreground">{x.sub}</span>}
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

const SOURCE_NAME: Record<TaskSource, string> = {
  chat: "Chat",
  github: "GitHub",
  linear: "Linear",
  jira: "Jira",
  meeting: "Meeting",
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center gap-4 px-3 text-[15px]">
      <dt className="shrink-0 text-muted-foreground">{name}</dt>
      <dd className="min-w-0 flex-1 truncate text-right">{children}</dd>
    </div>
  )
}

/** Where it stands, where it came from, its pull request and its lane's checks, a line each. */
function Facts({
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
  const met = checks.filter((c) => told.met?.[c.id]).length
  const failed = t.pr?.checks === "fail"
  const act =
    "flex min-h-11 w-full items-center gap-3 rounded-[18px] px-3 text-left text-[15px] hover:bg-accent"
  return (
    <section aria-label="About this task">
      <RowCard>
        <dl>
          {/* The top already says a finished one is done, and when. */}
          {t.lane !== "done" && <Fact name="Lane">{laneOf(t.lane).name}</Fact>}
          <Fact name="From">
            {SOURCE_NAME[t.source]} · {t.no}
          </Fact>
          {t.request && <Fact name="Part of">{t.request}</Fact>}
          {t.after && <Fact name="Waits for">{t.after}</Fact>}
        </dl>
        {t.pr && (
          <button type="button" onClick={() => onSay("Opens it on GitHub")} className={act}>
            <span className="flex-1 text-muted-foreground">Pull request</span>
            <LineDiff add={t.pr.add} rem={t.pr.rem} className="text-[13px]" />
            <PrIcon pr={t.pr} number />
          </button>
        )}
        {checks.length > 0 && (
          <>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
              className={act}
            >
              <span className="flex-1 text-muted-foreground">Checks</span>
              <span className={cn("tabular-nums", failed && "text-destructive-ink")}>
                {met} of {checks.length} met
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
          <Dot state={told.met?.[c.id] ? "pass" : failed && c.id === "ci" ? "fail" : "skip"} />
          <span className={cn("min-w-0", told.met?.[c.id] && "text-muted-foreground")}>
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
        {toldOf(t).talk ?? <BotText text="I’ll write here as I go." />}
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
 * on GitHub, and the task follows once GitHub says so. A desktop has both buttons in its header instead.
 */
export function YesBar({
  ready,
  chat,
  onSay,
}: {
  /** It waits on you; until then the bar holds the chat's button alone. */
  ready?: boolean
  chat?: ReactNode
  onSay: (words: string) => void
}) {
  const phone = useDevice() === "phone"
  if (!ready && !chat) return null
  return (
    <FootSlot>
      <div className={cn("flex items-center gap-2", !ready ? "justify-end" : "justify-center")}>
        {ready && (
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
  onStart,
  onSay,
  action,
}: {
  task: Task
  /** Its lane's checks start open. */
  checks?: boolean
  onClose: () => void
  /** Puts a bot on it now. */
  onStart: () => void
  onSay: (words: string) => void
  /** The header's own button, before … */
  action?: ReactNode
}) {
  const phone = useDevice() === "phone"
  return (
    <div className={cn("flex flex-col gap-5", phone ? "px-4 pt-1 pb-6" : "px-7 pt-4 pb-8")}>
      <TaskHead task={t} onClose={onClose} onStart={onStart} onSay={onSay}>
        {action}
      </TaskHead>
      {/* The chat's pane narrows the page, so what stands side by side follows its own width. */}
      <div className={cn("@container mx-auto w-full max-w-[1040px]", !phone && "pt-3")}>
        <div className="grid items-start gap-6 @3xl:grid-cols-[minmax(0,1fr)_280px] @3xl:gap-10">
          <div className="flex min-w-0 flex-col gap-6">
            <TaskTitle sub={toldOf(t).line}>{t.title}</TaskTitle>
            <StageCard task={t} onSay={onSay} />
            <Tests task={t} onSay={onSay} />
          </div>
          <Facts task={t} open={checks} onSay={onSay} />
        </div>
      </div>
    </div>
  )
}
