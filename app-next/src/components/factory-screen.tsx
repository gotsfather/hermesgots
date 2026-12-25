/**
 * The Factory, as its screen board draws it: issues go in, pull requests come out, and you see every
 * item on one line from Ready to Merged. It is designed in six phases, each adding to the one before
 * it (`docs/specs/factory.md`); a moment's phase decides which parts of the screen are there yet.
 *
 * `start` is the board's moment; the width it is drawn at (`responsive.tsx`) picks the layout: a
 * phone and a tablet run the line down the page, a desktop lays it across.
 */
import {
  CircleDotIcon,
  GaugeIcon,
  GitPullRequestIcon,
  InboxIcon,
  KeyRoundIcon,
  MessageCircleQuestionIcon,
  PauseIcon,
  PlayIcon,
  SlidersHorizontalIcon,
} from "lucide-react"
import { useState, type ReactNode } from "react"

import { Skeleton } from "@/components/skeleton"
import { cn } from "@/lib/utils"
import {
  ALL_STOPS,
  CARE_LINE,
  FIRST_LINE,
  FIRST_STOPS,
  INBOX,
  ITEM_PAGES,
  PAGE_OF,
  PROPOSALS,
  SOURCES_LINE,
  SYNC,
  UNDO,
  projectOf,
  type ItemStart,
  type Work,
} from "./factory-data"
import {
  ConnectSheet,
  EventsSheet,
  EventsView,
  ImproveView,
  InboxView,
  ItemView,
  LackView,
  OffView,
  PracticeView,
  ProposalView,
  RulesView,
  ScoreView,
  SettingsView,
  SourcesView,
  TriedView,
} from "./factory-pages"
import { FactoryLine, NeedsCard, Ref } from "./factory-parts"
import { Toast } from "./hub"
import type { PlaceLine } from "./menu-data"
import { BackButton, HeadAction, PageFrame, PageTitle } from "./page-frame"
import { DEFAULT_PLACE_ORDER, FACTORY_PLACE, type PlaceId } from "./places"
import { RepoChip } from "./project-parts"
import { useDevice } from "./responsive"
import { Segmented } from "./segmented"
import { EmptyState, LeadParts, LetterCoin, type Tone } from "./work-marks"

export type FactoryStart =
  | ItemStart
  // 1 Switch it on
  | "off"
  | "setup"
  | "line"
  | "quiet"
  | "blocked"
  | "paused"
  | "limit"
  | "loading"
  | "project"
  // 2 Carry it to green
  | "care-line"
  | "events"
  | "events-setup"
  | "events-down"
  // 3 Scorecard
  | "score"
  | "score-early"
  | "score-lacks"
  | "score-budget"
  // 4 Merge rules
  | "rules"
  | "shadow"
  // 5 More sources
  | "sources-line"
  | "sources"
  | "source-connect"
  | "source-broken"
  | "triage"
  // 6 Improve itself
  | "improve"
  | "proposal"
  | "improve-tried"
  | "improve-empty"

type View =
  | "off"
  | "line"
  | "project"
  | "item"
  | "settings"
  | "events"
  | "score"
  | "lack"
  | "rules"
  | "practice"
  | "sources"
  | "inbox"
  | "improve"
  | "proposal"
  | "tried"

/** Which phase a moment belongs to, and the page it opens on. */
const OPENS: Record<FactoryStart, [phase: number, view: View]> = {
  off: [1, "off"],
  setup: [1, "settings"],
  line: [1, "line"],
  item: [1, "item"],
  stalled: [1, "item"],
  quiet: [1, "line"],
  blocked: [1, "line"],
  paused: [1, "line"],
  limit: [1, "line"],
  loading: [1, "line"],
  project: [1, "project"],
  "care-line": [2, "line"],
  care: [2, "item"],
  comments: [2, "item"],
  stuck: [2, "item"],
  events: [2, "events"],
  "events-setup": [2, "events"],
  "events-down": [2, "events"],
  score: [3, "score"],
  "score-early": [3, "score"],
  "score-lacks": [3, "lack"],
  "score-budget": [3, "score"],
  rules: [4, "rules"],
  shadow: [4, "practice"],
  ready: [4, "item"],
  "merged-itself": [4, "item"],
  held: [4, "item"],
  reverted: [4, "item"],
  "sources-line": [5, "line"],
  sources: [5, "sources"],
  "source-connect": [5, "sources"],
  "source-broken": [5, "sources"],
  triage: [5, "inbox"],
  stranger: [5, "item"],
  improve: [6, "improve"],
  proposal: [6, "proposal"],
  "improve-tried": [6, "tried"],
  "improve-empty": [6, "improve"],
}

/** Where Back goes from each page, and what it is called there. */
const BACK: Partial<Record<View, [to: View, name: string]>> = {
  project: ["line", "Projects"],
  item: ["line", "Factory"],
  settings: ["line", "Factory"],
  events: ["settings", "Factory settings"],
  lack: ["score", "Score"],
  rules: ["settings", "Factory settings"],
  practice: ["rules", "Merging"],
  sources: ["settings", "Factory settings"],
  inbox: ["line", "Factory"],
  proposal: ["improve", "Improve"],
  tried: ["improve", "Improve"],
}

const TITLE: Partial<Record<View, string>> = {
  settings: "Factory settings",
  events: "Hears changes",
  lack: "Tests it couldn’t run",
  rules: "Merging",
  practice: "Practice calls",
  sources: "Sources",
  inbox: "Inbox",
  proposal: "A better way",
  tried: "What it tried",
}

/** Factory stands after Code in the sidebar, where everything built for you is kept. */
const ORDER: PlaceId[] = DEFAULT_PLACE_ORDER.flatMap((id): PlaceId[] =>
  id === "code" ? [id, FACTORY_PLACE] : [id],
)

type Tab = "line" | "score" | "improve"

export function FactoryScreen({ start = "line" }: { start?: FactoryStart }) {
  const device = useDevice()
  const phone = device === "phone"
  const [phase, opens] = OPENS[start]
  const [view, setView] = useState<View>(opens)
  const [item, setItem] = useState<ItemStart>(start in ITEM_PAGES ? (start as ItemStart) : "item")
  const [sheet, setSheet] = useState<"" | "events" | "jira">(
    start === "events-setup" ? "events" : start === "source-connect" ? "jira" : "",
  )
  const [paused, setPaused] = useState(start === "paused")
  const [settled, setSettled] = useState<string[]>([])
  const [toast, setToast] = useState("")
  const say = setToast
  const go = (to: View) => {
    setToast("")
    setView(to)
  }
  const open = (w: Work) => {
    const page = PAGE_OF[w.id]
    if (!page) return say(w.stop === "ready" ? `Opens ${w.ref}` : `Opens ${w.title}`)
    setItem(page)
    go("item")
  }

  const loading = start === "loading"
  const all =
    loading || start === "quiet" || start === "blocked"
      ? FIRST_LINE.filter((w) => !loading && w.stop === "merged")
      : phase === 1
        ? FIRST_LINE
        : phase < 5
          ? CARE_LINE
          : SOURCES_LINE
  const limited = start === "limit"
  const resting = paused || limited
  const work = (view === "project" ? all.filter((w) => w.project === "gots") : all)
    .filter((w) => !settled.includes(w.id))
    .map((w) =>
      w.stop === "ready" && resting ? { ...w, line: paused ? "Paused" : "Waits for Monday" } : w,
    )
  const stops = phase === 1 ? FIRST_STOPS : ALL_STOPS

  // One that asked you something is yours, so it isn't counted as building too.
  const building = work.filter(
    (w) => (w.stop === "building" || w.stop === "checks") && w.tone !== "info",
  ).length
  const asks = work.filter((w) => w.tone === "info")
  const lead: { t: string; tone?: Tone }[] = loading
    ? [{ t: "Reading your work" }]
    : paused
      ? [{ t: "Paused", tone: "danger" }, { t: `. ${building} still finishing.` }]
      : start === "blocked"
        ? [{ t: "Stopped", tone: "danger" }]
        : limited
          ? [{ t: "At your usage limit", tone: "info" }]
          : start === "quiet"
            ? [{ t: "Nothing waiting" }]
            : [
                ...(asks.length
                  ? [
                      {
                        t: `${asks.length} ${asks.length === 1 ? "needs" : "need"} you`,
                        tone: "info" as const,
                      },
                      { t: ". " },
                    ]
                  : []),
                { t: `${building} building.`, tone: "green" as const },
              ]

  const needs = (
    <NeedsGrid>
      {start === "blocked" && (
        <NeedsCard
          icon={KeyRoundIcon}
          tone="danger"
          title="GitHub refused the sign-in"
          line="Nothing new can start"
          acts={[
            {
              t: "Sign in again",
              dark: true,
              go: () => say("Opens GitHub’s sign-in for Hermes’s host"),
            },
          ]}
        />
      )}
      {limited && (
        <NeedsCard
          icon={GaugeIcon}
          title="80% of this week’s usage"
          line="New work waits until Monday"
          acts={[
            { t: "Go to 90%", dark: true, go: () => say("It carries on until 90%") },
            { t: "Wait", go: () => say("New work starts on Monday") },
          ]}
        />
      )}
      {work.some((w) => w.id === SYNC.id) && (
        <NeedsCard
          icon={MessageCircleQuestionIcon}
          title="How long should it keep trying?"
          line={`${SYNC.ref} · ${SYNC.title}`}
          onOpen={() => open(SYNC)}
          acts={[
            {
              t: "5 minutes",
              dark: true,
              go: () => {
                setSettled([...settled, SYNC.id])
                say("Told Hermes: 5 minutes. It carries on.")
              },
            },
            { t: "Until it works", go: () => say("Told Hermes: until it works. It carries on.") },
          ]}
        />
      )}
      {work.some((w) => w.id === UNDO.id) && (
        <NeedsCard
          icon={GitPullRequestIcon}
          title={UNDO.title}
          line={`#${UNDO.pr} is ready to merge`}
          onOpen={() => open(UNDO)}
          acts={[
            {
              t: phase > 3 ? "Merge" : "Review",
              dark: true,
              go: () => {
                if (phase < 4) return say(`Opens #${UNDO.pr} on GitHub`)
                setSettled([...settled, UNDO.id])
                say(`Merged #${UNDO.pr}`)
              },
            },
          ]}
        />
      )}
      {phase > 4 && view === "line" && (
        <NeedsCard
          icon={InboxIcon}
          title={`${INBOX.length} new in the inbox`}
          line="From GitHub, Jira and Linear"
          onOpen={() => go("inbox")}
          acts={[{ t: "Sort them", dark: true, go: () => go("inbox") }]}
        />
      )}
    </NeedsGrid>
  )

  const line = (
    <FactoryLine
      stops={stops}
      work={work}
      held={resting || start === "blocked"}
      onOpen={open}
      empty={{
        // With nothing at all waiting, the page has said this already.
        ready: start !== "quiet" && (
          <Hint>
            {start === "blocked" ? "Can’t read issues" : "Label an issue ready-for-agent"}
          </Hint>
        ),
      }}
    />
  )

  const home = loading ? (
    <Skeleton label="Reading your work…" />
  ) : (
    <div className="flex flex-col gap-8">
      {start !== "quiet" && needs}
      {line}
    </div>
  )

  const project = projectOf("gots")
  const page: Record<View, ReactNode> = {
    off: <OffView onStart={() => go("settings")} />,
    line: home,
    project: (
      <div className="flex flex-col gap-8">
        <div className="flex">
          <RepoChip repo={project.repo} branch="main" />
        </div>
        {needs}
        {line}
      </div>
    ),
    item: <ItemView key={item} start={item} onSay={say} />,
    settings: <SettingsView phase={phase} onGo={go} onSay={say} />,
    events: (
      <EventsView down={start === "events-down"} onSetup={() => setSheet("events")} onSay={say} />
    ),
    score: (
      <ScoreView
        early={start === "score-early"}
        over={start === "score-budget"}
        onLack={() => go("lack")}
        onSay={say}
      />
    ),
    lack: <LackView onFix={phase > 5 ? () => go("proposal") : undefined} onSay={say} />,
    rules: <RulesView onPractice={() => go("practice")} onSay={say} />,
    practice: <PracticeView />,
    sources: (
      <SourcesView
        broken={start === "source-broken"}
        onConnect={() => setSheet("jira")}
        onSay={say}
      />
    ),
    inbox: (
      <InboxView
        onRead={() => {
          setItem("stranger")
          go("item")
        }}
        onSay={say}
      />
    ),
    improve: (
      <ImproveView
        empty={start === "improve-empty"}
        onOpen={() => go("proposal")}
        onTried={() => go("tried")}
      />
    ),
    proposal: <ProposalView onSay={say} />,
    tried: <TriedView />,
  }

  const back = BACK[view]
  const tabs = phase > 2 && (view === "line" || view === "score" || view === "improve")
  const shown = ITEM_PAGES[item].work
  const title =
    view === "item" ? (
      <div className="min-w-0">
        <h1
          className={cn(
            "px-1 leading-tight font-semibold tracking-tight text-pretty",
            phone ? "text-[22px]" : "text-[26px]",
          )}
        >
          {shown.title}
        </h1>
        <span className="flex items-center gap-2 px-1 pt-1">
          <Ref source={shown.source}>{shown.ref}</Ref>
          <span className="text-xs text-muted-foreground">{projectOf(shown.project).name}</span>
        </span>
      </div>
    ) : view === "project" ? (
      <div className="flex min-w-0 items-center gap-3">
        <LetterCoin
          hue={project.hue}
          lobes={project.lobes}
          phase={project.phase}
          letter="G"
          size={44}
        />
        <PageTitle title={project.name} sub={<LeadParts parts={lead} />} />
      </div>
    ) : (
      <PageTitle
        title={TITLE[view] ?? "Factory"}
        sub={
          view === "line" ? (
            <LeadParts parts={lead} />
          ) : view === "off" ? (
            "Off"
          ) : view === "score" ? (
            "How well it works"
          ) : view === "improve" ? (
            start === "improve-empty" ? (
              "Up to date"
            ) : (
              `${PROPOSALS.length} ideas`
            )
          ) : view === "inbox" ? (
            `${INBOX.length} to sort`
          ) : undefined
        }
      />
    )

  const urgent = start === "blocked"
  const status: PlaceLine = urgent
    ? { line: "Stopped", tone: "danger" }
    : view === "off" || loading
      ? { line: view === "off" ? "Off" : "" }
      : paused
        ? { line: "Paused" }
        : asks.length
          ? { line: `${asks.length} ${asks.length === 1 ? "needs" : "need"} you`, tone: "info" }
          : { line: building ? `${building} building` : "", tone: "green" }

  return (
    <PageFrame
      current={view === "project" ? "projects" : FACTORY_PLACE}
      order={ORDER}
      lines={{ [FACTORY_PLACE]: status }}
      over={
        <>
          {sheet === "events" && <EventsSheet onClose={() => setSheet("")} onSay={say} />}
          {sheet === "jira" && <ConnectSheet onClose={() => setSheet("")} onSay={say} />}
          {toast && <Toast>{toast}</Toast>}
        </>
      }
    >
      <div
        className={cn(
          "mx-auto flex max-w-[1240px] flex-col",
          phone ? "gap-5 px-4 pt-2 pb-8" : "gap-7 px-7 pt-6 pb-10",
        )}
      >
        <header className="flex min-h-12 items-start gap-2">
          {back ? (
            <span className="-ml-2.5">
              <BackButton to={back[1]} onClick={() => go(back[0])} />
            </span>
          ) : (
            phone && (
              <span className="-ml-2.5">
                <BackButton to="Main chat" onClick={() => say("Goes back to the chat")} />
              </span>
            )
          )}
          <div className={cn("min-w-0 flex-1", view === "item" ? "pt-1.5" : "self-center")}>
            {title}
          </div>
          {view === "line" && !loading && (
            <>
              <HeadAction
                icon={paused ? PlayIcon : PauseIcon}
                label={paused ? "Resume the factory" : "Pause the factory"}
                onClick={() => {
                  setPaused(!paused)
                  say(
                    paused ? "Running again" : "Paused. Running work finishes, nothing new starts.",
                  )
                }}
              >
                {paused ? "Resume" : "Pause"}
              </HeadAction>
              <HeadAction
                icon={SlidersHorizontalIcon}
                label="Factory settings"
                onClick={() => go("settings")}
              >
                Settings
              </HeadAction>
            </>
          )}
        </header>
        {tabs && (
          <Segmented<Tab>
            label="Factory"
            value={view as Tab}
            onChange={(t) => go(t)}
            options={[
              { value: "line", label: "Line" },
              { value: "score", label: "Score" },
              ...(phase > 5 ? [{ value: "improve" as const, label: "Improve" }] : []),
            ]}
            className={cn(!phone && (phase > 5 ? "w-80" : "w-56"))}
          />
        )}
        {start === "quiet" && view === "line" ? (
          <>
            <EmptyState icon={<CircleDotIcon aria-hidden />}>
              Label an issue{" "}
              <span className="font-mono text-sm text-foreground">ready-for-agent</span> and it
              starts here
            </EmptyState>
            {line}
          </>
        ) : (
          page[view]
        )}
      </div>
    </PageFrame>
  )
}

/** What needs you: one to a row on a phone, side by side where there is room. */
function NeedsGrid({ children }: { children: ReactNode }) {
  const phone = useDevice() === "phone"
  return <div className={cn("grid gap-3 empty:hidden", !phone && "grid-cols-2")}>{children}</div>
}

function Hint({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>
}
