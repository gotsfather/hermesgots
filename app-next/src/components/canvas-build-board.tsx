/**
 * Canvas build and edit, as a storyboard: the first build and a change, frame by frame, as the
 * redesign proposes them (`docs/specs/canvas-build.md`). A mock: nothing here reads a host, and the
 * live Canvas place (`screens/canvas-place.tsx`) is unchanged until the board is agreed.
 *
 * What it changes against the Canvas board: the box sits under the page, on every size, rather than
 * inside a Changes panel that covers the page on a phone; a build open on a canvas shows as a strip
 * over that box, so the page stays in view while it works and the strip says how it ended; a
 * canvas with no page yet shows its first build where the page will be; and the panel becomes
 * History, a read of what was asked and what each build made.
 */
import {
  ArrowLeftIcon,
  CheckIcon,
  CrosshairIcon,
  FrameIcon,
  HistoryIcon,
  LayoutGridIcon,
  OctagonXIcon,
  RotateCcwIcon,
  TriangleAlertIcon,
  XIcon,
} from "lucide-react"
import { useState, type ReactNode } from "react"

import { cn } from "@/lib/utils"
import { BOTS } from "./bots"
import { SEED, type Drawn } from "./canvas-data"
import { CanvasCard, CanvasMark, DrawnPage, PageBars } from "./canvas-parts"
import { ComposerBox, PromptForm } from "./composer"
import { MoreButton } from "./options-menu"
import { HeadAction, PageFrame, PageSheet, PillButton, SendButton } from "./page-frame"
import { useDevice } from "./responsive"
import { StartBox, StartSend } from "./start-box"
import { EmptyState, GREEN_FILL, StageList, WorkSpinner } from "./work-marks"

export type CanvasBuildStart =
  | "ask"
  | "first-plan"
  | "first-wait"
  | "first-build"
  | "first-check"
  | "first-live"
  | "first-failed"
  | "away"
  | "page"
  | "typing"
  | "changing"
  | "change-wait"
  | "change-live"
  | "change-failed"
  | "history"
  | "desktop-first"
  | "desktop-changing"

/** Where a build is, as the strip and the first build's stage draw it. */
type Step = "plan" | "wait" | "build" | "check"

const HABITS_ASK = "A habit tracker for my mornings: stretch, water, read 10 pages"
const HABITS_PLAN =
  "One page with today’s three habits to tick, your streak at the top and a week of dots under it. I’ll keep the ticks in the canvas’s own data."
const HABITS: Drawn = {
  kpis: [
    ["Streak", "6 days"],
    ["This week", "5 of 7"],
    ["Best", "12 days"],
  ],
  bars: [3, 3, 2, 3, 3, 1, 3],
  rows: [
    ["Stretch", "Done"],
    ["Water", "Done"],
    ["Read 10 pages", "Not yet"],
  ],
  history: [],
  tools: [],
}

const ENERGY = SEED.find((c) => c.id === "energy")!
const CHANGE_ASK = "Add this month’s total under the bars"
const CHANGE_PLAN =
  "I’ll add a line under the bars with this month’s kWh and its cost, read from the same meter data. Nothing else moves."

/** Each step's name as the stage lists it, and the line under the one working now. */
const STEPS: { step: Step; t: string; now: string }[] = [
  { step: "plan", t: "Plan", now: "Planning the page" },
  { step: "build", t: "Build", now: "Writing the page · 1 min" },
  { step: "check", t: "Check on phone and tablet", now: "Light and dark · 2 of 4" },
]

const order = (s: Step) => (s === "wait" ? 0 : STEPS.findIndex((x) => x.step === s))

/** A canvas's header: back, its mark, its title over where it is, then History and its menu. */
function BuildHeader({
  title,
  line,
  hue,
  mark,
  historyOpen,
  onHistory,
}: {
  title: string
  line: ReactNode
  hue: number
  mark?: string
  historyOpen?: boolean
  onHistory?: () => void
}) {
  const phone = useDevice() === "phone"
  return (
    <header
      className={cn(
        "flex shrink-0 items-center gap-2 border-b border-border",
        phone ? "px-2 py-2" : "px-4 py-3",
      )}
    >
      <button
        type="button"
        aria-label="Back to Canvas"
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-accent"
      >
        <ArrowLeftIcon aria-hidden className="size-5" />
      </button>
      <CanvasMark mark={mark} hue={hue} size={phone ? 30 : 34} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-semibold">{title}</span>
        <span className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
          {line}
        </span>
      </span>
      <HeadAction icon={HistoryIcon} dark={historyOpen} onClick={onHistory}>
        History
      </HeadAction>
      <MoreButton label="Canvas options" onOpen={() => undefined} />
    </header>
  )
}

/** The words you sent, as a bubble. */
function Asked({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        "max-w-[290px] self-end rounded-[22px] bg-muted px-4 py-2.5 text-[15px] leading-snug",
        className,
      )}
    >
      {children}
    </p>
  )
}

/** A faint outline of a page, under a first build while it has none to show. */
function GhostPage() {
  return (
    <div aria-hidden className="m-skeleton flex flex-col gap-3 opacity-60">
      <span className="m-skeleton-block h-5 w-1/2 rounded-full" />
      <div className="grid grid-cols-3 gap-3">
        <span className="m-skeleton-block h-14 rounded-2xl" />
        <span className="m-skeleton-block h-14 rounded-2xl" />
        <span className="m-skeleton-block h-14 rounded-2xl" />
      </div>
      <span className="m-skeleton-block h-24 rounded-2xl" />
    </div>
  )
}

/**
 * A canvas with no page yet: its first build where the page will be. What you asked, then the
 * steps with the line under the one working, or the plan with Approve and Stop, or why it failed.
 */
function FirstBuild({ step, failed }: { step: Step; failed?: boolean }) {
  const at = order(step)
  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-4 p-4 pt-6">
      <Asked>{HABITS_ASK}</Asked>
      {failed ? (
        <div className="flex flex-col gap-3 rounded-[22px] bg-destructive/10 p-4">
          <p className="flex items-center gap-2 text-[15px] font-semibold text-destructive-ink">
            <TriangleAlertIcon aria-hidden className="size-4 shrink-0" />
            It didn’t build
          </p>
          <p className="text-[15px]">
            The model stopped answering mid-page: the provider says the request timed out.
          </p>
          <div className="flex gap-2">
            <PillButton size={44} dark className="flex-1">
              Try again
            </PillButton>
            <PillButton size={44} className="flex-1">
              Edit the ask
            </PillButton>
          </div>
        </div>
      ) : step === "wait" ? (
        <PlanBlock plan={HABITS_PLAN} />
      ) : (
        <StageList
          steps={STEPS.map((s, i) => ({
            t: s.t,
            ...(i === at ? { sub: s.now } : {}),
            done: i < at,
            now: i === at,
          }))}
        />
      )}
      {!failed && <GhostPage />}
    </div>
  )
}

/** A plan that waits on you: the bot's words, then Approve and Stop. */
function PlanBlock({ plan, className }: { plan: string; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-3 rounded-[22px] p-4 ring-2 ring-info", className)}>
      <p className="text-sm font-semibold text-info-ink">The plan waits for your OK</p>
      <p className="text-[15px]">{plan}</p>
      <div className="flex gap-2">
        <PillButton size={44} dark className="flex-1">
          Approve
        </PillButton>
        <PillButton size={44} className="flex-1">
          Stop
        </PillButton>
      </div>
    </div>
  )
}

/** How a build open on a canvas with a page stands, as the strip over the box draws it. */
type Strip =
  | { kind: "working"; step: Exclude<Step, "wait">; ask: string }
  | { kind: "wait"; ask: string; plan: string }
  | { kind: "live"; version: number; line: string }
  | { kind: "failed"; version: number; why: string }

/**
 * The strip over the box while a change works and once it ends: what you asked and the step it is
 * on with Stop, the plan with Approve and Stop, the new version with Undo, or why it failed with
 * Try again. The page above it stays the live version throughout.
 */
function BuildStrip({ strip }: { strip: Strip }) {
  if (strip.kind === "wait")
    return (
      <div className="flex flex-col gap-2">
        <Asked className="text-sm">{strip.ask}</Asked>
        <PlanBlock plan={strip.plan} className="bg-background" />
      </div>
    )
  if (strip.kind === "live")
    return (
      <div className="flex items-center gap-3 rounded-[22px] bg-muted/60 py-2 pr-2 pl-4">
        <span
          className={cn(
            "inline-flex size-7 shrink-0 items-center justify-center rounded-full text-background",
            GREEN_FILL,
          )}
        >
          <CheckIcon aria-hidden className="size-4" strokeWidth={3} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">Version {strip.version} is live</span>
          <span className="block truncate text-xs text-muted-foreground">{strip.line}</span>
        </span>
        <PillButton size={44}>
          <RotateCcwIcon aria-hidden className="size-3.5" />
          Undo
        </PillButton>
      </div>
    )
  if (strip.kind === "failed")
    return (
      <div className="flex items-center gap-3 rounded-[22px] bg-destructive/10 py-2 pr-2 pl-4">
        <OctagonXIcon aria-hidden className="size-5 shrink-0 text-destructive-ink" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-destructive-ink">
            Not changed · still v{strip.version}
          </span>
          <span className="block truncate text-xs text-muted-foreground">{strip.why}</span>
        </span>
        <PillButton size={44}>Try again</PillButton>
      </div>
    )
  const at = order(strip.step)
  return (
    <div className="flex flex-col gap-2 rounded-[22px] bg-muted/60 p-3 pl-4">
      <div className="flex items-center gap-3">
        <WorkSpinner className="size-5 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{STEPS[at]!.now.split(" · ")[0]}</span>
          <span className="block truncate text-xs text-muted-foreground">{strip.ask}</span>
        </span>
        <button
          type="button"
          aria-label="Stop the change"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-accent"
        >
          <XIcon aria-hidden className="size-5" />
        </button>
      </div>
      <ol aria-label="Steps" className="flex gap-1.5">
        {STEPS.map((s, i) => (
          <li
            key={s.step}
            aria-current={i === at ? "step" : undefined}
            className={cn(
              "h-1 flex-1 rounded-full",
              i < at
                ? GREEN_FILL
                : i === at
                  ? "animate-pulse bg-foreground/60 motion-reduce:animate-none"
                  : "bg-foreground/10",
            )}
          >
            <span className="sr-only">{s.t}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

/** The box under the page: say what to change, or point at a part of it first. */
function DockBox({
  label,
  start = "",
  pointAt,
  noPoint,
}: {
  label: string
  start?: string
  pointAt?: string
  noPoint?: boolean
}) {
  const [text, setText] = useState(start)
  return (
    <ComposerBox
      files={
        pointAt ? (
          <span className="inline-flex h-9 max-w-full items-center gap-1.5 self-start rounded-full bg-info/15 pr-1 pl-3 text-xs font-medium text-info-ink">
            <CrosshairIcon aria-hidden className="size-3.5 shrink-0" />
            <span className="truncate">{pointAt}</span>
            <button
              type="button"
              aria-label="Stop pointing"
              className="inline-flex size-7 shrink-0 items-center justify-center rounded-full hover:bg-info/20"
            >
              <XIcon aria-hidden className="size-3.5" />
            </button>
          </span>
        ) : undefined
      }
    >
      <PromptForm
        multiline
        value={text}
        onChange={setText}
        onSend={() => setText("")}
        label={label}
        before={
          noPoint ? undefined : (
            <button
              type="button"
              aria-label="Point at a part of the page"
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
            >
              <CrosshairIcon aria-hidden className="size-5" />
            </button>
          )
        }
        after={(typed) => <SendButton typed={typed} />}
      />
    </ComposerBox>
  )
}

/** One build in History: what was asked, then the version it made or how it ended. */
interface Past {
  asks: string[]
  end:
    | { version: number; line: string; when: string; live?: boolean }
    | { failed: string; when: string }
    | { stopped: true; when: string }
    | { working: Exclude<Step, "wait"> }
}

const ENERGY_PAST: Past[] = [
  {
    asks: ["Track the house’s energy from the meter, by day"],
    end: { version: 1, line: "A day-by-day page from the meter’s readings", when: "Mon" },
  },
  {
    asks: ["Show the cost too", "Use my tariff, 27 cents a kWh"],
    end: { version: 2, line: "Cost beside each day, at 27 c/kWh", when: "Tue" },
  },
  {
    asks: ["Make the bars stack by appliance"],
    end: { failed: "The check found the bars empty on a phone in dark mode", when: "Yesterday" },
  },
  {
    asks: ["List the biggest users under the bars"],
    end: { version: 3, line: "The three biggest users under the week", when: "Yesterday" },
  },
  {
    asks: ["Start the week on Monday"],
    end: { version: 4, line: "Weeks start on Monday", when: "10 min ago", live: true },
  },
]

/** History: every build oldest first, as a chat reads, with Go back on each version not live. */
function HistoryList({ past }: { past: Past[] }) {
  return (
    <ol aria-label="History" className="flex flex-col gap-4">
      {past.map((p, i) => (
        <li key={i} className="flex flex-col gap-2">
          {p.asks.map((a) => (
            <Asked key={a} className="text-sm">
              {a}
            </Asked>
          ))}
          {"version" in p.end ? (
            <div className="flex items-center gap-3 rounded-2xl bg-card py-2 pr-2 pl-3 ring-1 ring-border">
              <span className="w-7 text-sm font-semibold tabular-nums">v{p.end.version}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">{p.end.line}</span>
                <span className="block text-xs text-muted-foreground">
                  {p.end.live ? `${p.end.when} · Live` : p.end.when}
                </span>
              </span>
              {!p.end.live && (
                <PillButton size={44} label={`Go back to v${p.end.version}`}>
                  <RotateCcwIcon aria-hidden className="size-3.5" />
                  Go back
                </PillButton>
              )}
            </div>
          ) : "failed" in p.end ? (
            <p className="flex items-start gap-2 px-1 text-sm text-destructive-ink">
              <OctagonXIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span>
                Not changed: {p.end.failed}
                <span className="block text-xs text-muted-foreground">{p.end.when}</span>
              </span>
            </p>
          ) : "stopped" in p.end ? (
            <p className="px-1 text-sm text-muted-foreground">Stopped. Nothing changed.</p>
          ) : (
            <p className="flex items-center gap-2 px-1 text-sm font-medium">
              <WorkSpinner className="size-4" />
              {STEPS[order(p.end.working)]!.now.split(" · ")[0]}
            </p>
          )}
        </li>
      ))}
    </ol>
  )
}

/** History beside the page from a tablet up, and over it on a phone. */
function HistoryPanel({ past }: { past: Past[] }) {
  return (
    <aside
      aria-label="History"
      className="flex w-[380px] shrink-0 flex-col border-l border-border bg-background"
    >
      <header className="flex items-center gap-2 px-4 pt-3 pb-2">
        <span className="flex-1 text-base font-semibold">History</span>
        <button
          type="button"
          aria-label="Close History"
          className="inline-flex size-11 items-center justify-center rounded-full bg-muted hover:bg-accent"
        >
          <XIcon aria-hidden className="size-5" />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        <HistoryList past={past} />
      </div>
    </aside>
  )
}

/** A canvas's page with its box under it, the strip over the box, and History where it is open. */
function CanvasLayout({
  header,
  body,
  strip,
  box,
  history,
}: {
  header: ReactNode
  body: ReactNode
  strip?: ReactNode
  box: ReactNode
  history?: ReactNode
}) {
  return (
    <div className="flex size-full min-h-0">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {header}
        <div className="relative min-h-0 flex-1 overflow-y-auto">{body}</div>
        <div className="mx-auto flex w-full max-w-[720px] shrink-0 flex-col gap-2 px-3 pt-2 pb-3">
          {strip}
          {box}
        </div>
      </div>
      {history}
    </div>
  )
}

/** The canvas's home with the habit tracker building: its card says where it is. */
function AwayHome() {
  const building = {
    id: "habits",
    bot: "hermes",
    title: "Morning habits",
    hue: 150,
    mark: "leaf",
    version: 0,
    age: "",
    widget: null,
    build: { phase: "checking" as const },
  }
  const shown = [building, ...SEED.filter((c) => !c.archived).slice(0, 3)]
  return (
    <div className="flex flex-col gap-3 p-4">
      <h1 className="text-[28px] font-semibold tracking-tight">Canvas</h1>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {shown.map((c) => (
          <CanvasCard
            key={c.id}
            canvas={c}
            art={
              "drawn" in c ? (
                <PageBars bars={c.drawn.bars} hue={c.hue} className="h-12 w-full" />
              ) : (
                <span className="m-skeleton-block h-12 w-full rounded-xl" />
              )
            }
            onOpen={() => undefined}
          />
        ))}
      </div>
    </div>
  )
}

export function CanvasBuildBoard({ start = "page" }: { start?: CanvasBuildStart }) {
  const device = useDevice()
  const desktop = device !== "phone"
  const bot = BOTS[0]
  const frame = (children: ReactNode, foot?: ReactNode, over?: ReactNode) => (
    <PageFrame place="canvas" bot={bot} foot={foot} over={over}>
      {children}
    </PageFrame>
  )

  if (start === "ask")
    return frame(
      <EmptyState icon={<CanvasMark hue={150} size={48} />} className="pt-24">
        Ask for a page, get one
      </EmptyState>,
      <StartBox
        choices={[
          { id: "page", label: "Page", icon: FrameIcon },
          { id: "widget", label: "Widget", icon: LayoutGridIcon },
        ]}
        value="page"
        text={HABITS_ASK}
        placeholder="Make something…"
        after={(typed) => <StartSend typed={typed} />}
      />,
    )

  if (start === "away") return frame(<AwayHome />)

  // The first build: the canvas opens at once on what you asked, titled until the bot names it.
  if (start.startsWith("first-") || start === "desktop-first") {
    const step: Step =
      start === "first-wait"
        ? "wait"
        : start === "first-build"
          ? "build"
          : start === "first-check"
            ? "check"
            : "plan"
    const live = start === "first-live"
    const failed = start === "first-failed"
    const line = live ? (
      "v1"
    ) : failed ? (
      <span className="text-destructive-ink">No page yet</span>
    ) : (
      <>
        <WorkSpinner className="size-3" />
        {step === "wait" ? "Waiting for your OK" : "Building the first version"}
      </>
    )
    return frame(
      <CanvasLayout
        header={
          <BuildHeader
            title={live ? "Morning habits" : "New canvas"}
            line={line}
            hue={150}
            mark={live ? "leaf" : undefined}
            historyOpen={start === "desktop-first"}
          />
        }
        body={
          live ? (
            <DrawnPage title="Morning habits" hue={150} drawn={HABITS} />
          ) : (
            <FirstBuild step={step} failed={failed} />
          )
        }
        strip={
          live ? (
            <BuildStrip
              strip={{
                kind: "live",
                version: 1,
                line: "Three habits to tick, your streak, a week of dots",
              }}
            />
          ) : undefined
        }
        box={
          <DockBox
            label={
              live
                ? "Change it…"
                : step === "wait"
                  ? "Change the plan…"
                  : failed
                    ? "Ask again…"
                    : "Add to the ask…"
            }
            noPoint={!live}
          />
        }
        history={
          start === "desktop-first" && desktop ? (
            <HistoryPanel past={[{ asks: [HABITS_ASK], end: { working: "plan" } }]} />
          ) : undefined
        }
      />,
    )
  }

  // A change to a canvas with a page: the page stays live while the strip says how it goes.
  const strip: Strip | undefined =
    start === "changing" || start === "desktop-changing"
      ? { kind: "working", step: "build", ask: CHANGE_ASK }
      : start === "change-wait"
        ? { kind: "wait", ask: CHANGE_ASK, plan: CHANGE_PLAN }
        : start === "change-live"
          ? { kind: "live", version: 5, line: "This month’s total under the bars: 214 kWh, €57.80" }
          : start === "change-failed"
            ? {
                kind: "failed",
                version: 4,
                why: "The check found the total cut off on a phone",
              }
            : undefined
  const version = start === "change-live" ? 5 : 4
  const past: Past[] =
    start === "desktop-changing"
      ? [...ENERGY_PAST, { asks: [CHANGE_ASK], end: { working: "build" } }]
      : ENERGY_PAST
  const page = (
    <CanvasLayout
      header={
        <BuildHeader
          title={ENERGY.title}
          line={
            strip?.kind === "working" || strip?.kind === "wait" ? (
              <>
                <WorkSpinner className="size-3" />
                {`v${version} · changing`}
              </>
            ) : (
              `v${version}`
            )
          }
          hue={ENERGY.hue}
          mark={ENERGY.mark}
          historyOpen={start === "desktop-changing"}
        />
      }
      body={
        <div
          className={cn(
            start === "typing" && "[&_[data-part=bars]]:ring-2 [&_[data-part=bars]]:ring-info",
          )}
        >
          <DrawnPage
            title={ENERGY.title}
            hue={ENERGY.hue}
            drawn={
              start === "change-live"
                ? {
                    ...ENERGY.drawn,
                    rows: [["This month", "214 kWh · €57.80"], ...ENERGY.drawn.rows],
                  }
                : ENERGY.drawn
            }
          />
        </div>
      }
      strip={strip ? <BuildStrip strip={strip} /> : undefined}
      box={
        <DockBox
          label={
            strip?.kind === "working"
              ? "Add to this change…"
              : strip?.kind === "wait"
                ? "Change the plan…"
                : "Change it…"
          }
          start={start === "typing" ? "Add this month’s total under these" : ""}
          pointAt={start === "typing" ? "The week’s bars" : undefined}
        />
      }
      history={start === "desktop-changing" && desktop ? <HistoryPanel past={past} /> : undefined}
    />
  )
  return frame(
    page,
    undefined,
    start === "history" ? (
      <PageSheet title="History" sub={`${ENERGY.title} · v4 live`}>
        <HistoryList past={ENERGY_PAST} />
      </PageSheet>
    ) : undefined,
  )
}
