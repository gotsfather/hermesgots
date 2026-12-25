/**
 * The sheets over a project's board: how far tasks go alone, what a lane checks, where tasks come
 * from, and a move its checks don't allow yet.
 */
import {
  AudioLinesIcon,
  CircleDotIcon,
  KanbanIcon,
  MessageCircleIcon,
  PlusIcon,
  RadioIcon,
  SquareStackIcon,
  UserIcon,
  type LucideIcon,
} from "lucide-react"
import { useState, type ReactNode } from "react"

import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"
import { botById } from "./bots"
import { CoinFace } from "./coin-face"
import { INPUT, PageSheet, PillButton } from "./page-frame"
import { ByMark, CheckList, TonePill, WhoFace } from "./project-board-parts"
import {
  BOARD_LANES,
  MERGE_CHECKS,
  PRACTICE,
  PROGRESS_CHECKS,
  type CheckBy,
  type LaneCheck,
  type LaneId,
  LANE_LOOK,
} from "./project-board-data"
import { GREEN_FILL } from "./work-marks"

function Group({ title, end, children }: { title: string; end?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-1.5">
      <h3 className="flex min-h-7 items-center justify-between text-sm font-semibold">
        {title}
        {end}
      </h3>
      {children}
    </section>
  )
}

/** A row with something to set at its end. */
function SetRow({
  lead,
  title,
  sub,
  children,
}: {
  lead?: ReactNode
  title: string
  sub?: string
  children: ReactNode
}) {
  return (
    <div className="flex min-h-14 items-center gap-3 rounded-2xl bg-muted/60 px-3.5 py-1.5">
      {lead}
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium">{title}</span>
        {sub && <span className="block text-[13px] text-muted-foreground">{sub}</span>}
      </span>
      {children}
    </div>
  )
}

function Count({ label, start, max }: { label: string; start: number; max: number }) {
  const [n, setN] = useState(start)
  const button = "inline-flex size-11 items-center justify-center text-lg hover:bg-accent"
  return (
    <span
      role="group"
      aria-label={label}
      className="flex items-center overflow-hidden rounded-full bg-background"
    >
      <button
        type="button"
        aria-label={`${label}: less`}
        onClick={() => setN(Math.max(1, n - 1))}
        className={button}
      >
        −
      </button>
      <span aria-live="polite" className="w-6 text-center font-semibold tabular-nums">
        {n}
      </span>
      <button
        type="button"
        aria-label={`${label}: more`}
        onClick={() => setN(Math.min(max, n + 1))}
        className={button}
      >
        +
      </button>
    </span>
  )
}

/* ---------- How far tasks go alone ---------- */

type Level = "hand" | "build" | "merge"

const LEVELS: { id: Level; name: string; line: string; self: LaneId[] }[] = [
  { id: "hand", name: "You start, you merge", line: "Bots work when you ask.", self: [] },
  {
    id: "build",
    name: "Bots build, you merge",
    line: "They take To do and fix what fails.",
    self: ["todo", "progress"],
  },
  {
    id: "merge",
    name: "Bots merge small ones too",
    line: "Only what passes your merge checks.",
    self: ["todo", "progress", "review"],
  },
]

/** The five lanes in small, filled where a card moves on without you. */
function LaneTrack({ self }: { self: LaneId[] }) {
  return (
    <span aria-hidden className="flex items-center gap-1">
      {BOARD_LANES.map((l) => (
        <span
          key={l.id}
          className={cn(
            "h-2.5 flex-1 rounded-full",
            self.includes(l.id) ? LANE_LOOK[l.id].dot : "bg-muted-foreground/20",
          )}
        />
      ))}
    </span>
  )
}

export function LevelSheet({ onClose }: { onClose: () => void }) {
  const [level, setLevel] = useState<Level>("build")
  return (
    <PageSheet title="Autopilot" sub="How far tasks go alone" onClose={onClose}>
      <div
        role="radiogroup"
        aria-label="How far tasks go alone"
        className="flex flex-col gap-2.5 p-0.5"
      >
        {LEVELS.map((l) => (
          <button
            key={l.id}
            type="button"
            role="radio"
            aria-checked={l.id === level}
            onClick={() => setLevel(l.id)}
            className={cn(
              "flex flex-col gap-3 rounded-3xl bg-card p-4 text-left",
              l.id === level ? "ring-2 ring-foreground" : "ring-1 ring-border hover:bg-accent",
            )}
          >
            <span>
              <span className="block text-[17px] font-semibold">{l.name}</span>
              <span className="block text-sm text-muted-foreground">{l.line}</span>
            </span>
            <LaneTrack self={l.self} />
          </button>
        ))}
      </div>
      <Group title="Limits">
        <SetRow title="At once">
          <Count label="At once" start={2} max={5} />
        </SetRow>
        <SetRow title="Stop at 80% of your plan’s usage">
          <Switch defaultChecked aria-label="Stop at 80% of your plan’s usage" />
        </SetRow>
      </Group>
      <PillButton wide dark onClick={onClose}>
        Save
      </PillButton>
    </PageSheet>
  )
}

/* ---------- What a lane checks ---------- */

function CheckRows({ checks }: { checks: LaneCheck[] }) {
  return (
    <div className="flex flex-col gap-1.5">
      {checks.map((c) => (
        <SetRow key={c.id} lead={<ByMark check={c} />} title={c.t} sub={c.sub}>
          <Switch defaultChecked aria-label={c.t} />
        </SetRow>
      ))}
    </div>
  )
}

export function LaneSheet({
  extra,
  onAdd,
  onClose,
}: {
  /** A check just added. */
  extra?: LaneCheck
  onAdd: () => void
  onClose: () => void
}) {
  return (
    <PageSheet title="In progress" sub="Moves on to In review" onClose={onClose}>
      <SetRow title="Move on by itself" sub="Once every check is met">
        <Switch defaultChecked aria-label="Move on by itself" />
      </SetRow>
      <Group title="Checks">
        <CheckRows checks={extra ? [...PROGRESS_CHECKS, extra] : PROGRESS_CHECKS} />
        <button
          type="button"
          onClick={onAdd}
          className="flex h-12 items-center gap-3 rounded-2xl px-3.5 text-[15px] font-medium whitespace-nowrap hover:bg-accent"
        >
          <PlusIcon aria-hidden className="size-[18px]" />
          Add a check
        </button>
      </Group>
      <Group title="Who works here">
        <SetRow lead={<WhoFace id="hermes" size={28} />} title="Hermes, Scout and Courier">
          <PillButton size={44}>Change</PillButton>
        </SetRow>
        <SetRow title="At once">
          <Count label="At once" start={2} max={5} />
        </SetRow>
      </Group>
      <Group title="If a check fails">
        <SetRow title="Tries before asking you">
          <Count label="Tries before asking you" start={2} max={5} />
        </SetRow>
      </Group>
    </PageSheet>
  )
}

const KINDS: { id: CheckBy; name: string; line: string; icon?: LucideIcon }[] = [
  { id: "github", name: "GitHub knows", line: "A check, a label, a size", icon: CircleDotIcon },
  { id: "bot", name: "A bot judges", line: "Anything you can say in a sentence" },
  { id: "you", name: "You decide", line: "It waits for your yes", icon: UserIcon },
]

export function AddCheckSheet({
  onAdd,
  onClose,
}: {
  onAdd: (c: LaneCheck) => void
  onClose: () => void
}) {
  const [by, setBy] = useState<CheckBy>("bot")
  const [words, setWords] = useState("Every button is easy to press on a phone")
  return (
    <PageSheet title="Add a check" sub="In progress" onClose={onClose}>
      <div
        role="radiogroup"
        aria-label="Who says it’s met"
        className="grid grid-cols-3 gap-2 p-0.5"
      >
        {KINDS.map(({ id, name, line, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={id === by}
            onClick={() => setBy(id)}
            className={cn(
              "flex flex-col gap-2 rounded-3xl bg-card p-3.5 text-left",
              id === by ? "ring-2 ring-foreground" : "ring-1 ring-border hover:bg-accent",
            )}
          >
            {Icon ? (
              <Icon aria-hidden className="size-6" />
            ) : (
              <CoinFace coin={botById("scout")} size={24} />
            )}
            <span>
              <span className="block text-sm font-semibold">{name}</span>
              <span className="block text-xs text-muted-foreground">{line}</span>
            </span>
          </button>
        ))}
      </div>
      <Group title="What must be true">
        <textarea
          aria-label="What must be true"
          rows={2}
          value={words}
          onChange={(e) => setWords(e.target.value)}
          className={cn(INPUT, "h-auto resize-none py-3")}
        />
      </Group>
      {by === "bot" && (
        <p className="text-sm text-muted-foreground">
          Scout judges, because Hermes wrote it. A judge can be wrong, so keep a GitHub check too.
        </p>
      )}
      <PillButton
        wide
        dark
        disabled={!words.trim()}
        onClick={() =>
          onAdd({
            id: "added",
            t: words.trim(),
            by,
            sub: by === "bot" ? "Scout judges" : by === "you" ? "You" : "GitHub",
          })
        }
      >
        Add it
      </PillButton>
    </PageSheet>
  )
}

/** You moved a card its checks would have held. */
export function GateSheet({ onClose, onMove }: { onClose: () => void; onMove: () => void }) {
  return (
    <PageSheet
      title="2 checks aren’t met"
      sub="Keep unsent messages on the phone"
      onClose={onClose}
    >
      <CheckList
        checks={PROGRESS_CHECKS}
        state={{ asked: true, tests: true }}
        notes={{ ci: "3 of 8 still running", shots: "None yet" }}
      />
      <div className="flex gap-2">
        <PillButton size={48} dark className="flex-1 text-base" onClick={onClose}>
          Leave it
        </PillButton>
        <PillButton size={48} className="flex-1 text-base" onClick={onMove}>
          Move anyway
        </PillButton>
      </div>
    </PageSheet>
  )
}

/** GitHub tells the board the moment something changes. */
export function LiveSheet({ down, onClose }: { down?: boolean; onClose: () => void }) {
  return (
    <PageSheet title="Live from GitHub" sub="gotsfather/hermesgots" onClose={onClose}>
      <div className="flex items-center gap-4 rounded-3xl bg-muted/60 p-4">
        <span
          className={cn(
            "inline-flex size-12 shrink-0 items-center justify-center rounded-full text-background",
            down ? "bg-destructive" : GREEN_FILL,
          )}
        >
          <RadioIcon aria-hidden className="size-6" />
        </span>
        <span>
          <span className="block text-[17px] font-semibold">
            {down ? "Nothing gets through" : "Last heard 40 seconds ago"}
          </span>
          <span className="block text-sm text-muted-foreground">
            {down ? "The board looks every 3 minutes until it does." : "Cards move as it happens."}
          </span>
        </span>
      </div>
      <Group title="Moves a card">
        {[
          ["A check passes or fails", "In progress"],
          ["Someone comments on the code", "In progress"],
          ["A pull request merges", "Done"],
        ].map(([t, to]) => (
          <SetRow key={t} title={t}>
            <TonePill tone={to === "Done" ? "merged" : "green"}>{to}</TonePill>
          </SetRow>
        ))}
      </Group>
    </PageSheet>
  )
}

/* ---------- Merging ---------- */

export function MergeSheet({
  onPractice,
  onClose,
}: {
  onPractice: () => void
  onClose: () => void
}) {
  return (
    <PageSheet title="In review" sub="Moves on to Done by merging" onClose={onClose}>
      <SetRow title="Merge by itself" sub="Only when all four are met">
        <Switch defaultChecked aria-label="Merge by itself" />
      </SetRow>
      <Group title="Checks">
        <CheckRows checks={MERGE_CHECKS} />
      </Group>
      <Group title="Everything else">
        <SetRow lead={<WhoFace id="you" size={28} />} title="Waits for your yes">
          <span />
        </SetRow>
      </Group>
      <PillButton wide onClick={onPractice}>
        See how practice went
      </PillButton>
    </PageSheet>
  )
}

export function PracticeSheet({
  onClose,
  onSay,
}: {
  onClose: () => void
  onSay: (t: string) => void
}) {
  const same = PRACTICE.filter(Boolean).length
  return (
    <PageSheet title="Practice merges" sub="It decided, you merged" onClose={onClose}>
      <div className="flex flex-col gap-4 rounded-3xl bg-muted/60 p-5">
        <p className="flex items-baseline gap-2">
          <span className="text-5xl font-bold tracking-tight tabular-nums">{same}</span>
          <span className="text-[17px] font-medium">of 20 matched yours</span>
        </p>
        <span
          role="img"
          aria-label={`${same} of 20 matched yours`}
          className="grid grid-cols-10 gap-1.5"
        >
          {PRACTICE.map((ok, i) => (
            <span key={i} className={cn("h-7 rounded-lg", ok ? GREEN_FILL : "bg-destructive")} />
          ))}
        </span>
      </div>
      <Group title="Where you disagreed">
        <SetRow title="Shorter meeting titles" sub="It would have merged. You asked for a change.">
          <span className="text-xs text-muted-foreground">#241</span>
        </SetRow>
        <SetRow title="New default for sounds" sub="It would have merged. You closed it.">
          <span className="text-xs text-muted-foreground">#236</span>
        </SetRow>
      </Group>
      <div className="flex gap-2">
        <PillButton
          size={48}
          dark
          className="flex-1 text-base"
          onClick={() => onSay("Practises on the next 10")}
        >
          Practise more
        </PillButton>
        <PillButton
          size={48}
          className="flex-1 text-base"
          onClick={() => onSay("Merges by itself from now on")}
        >
          Let it merge
        </PillButton>
      </div>
    </PageSheet>
  )
}

/* ---------- Where tasks come from ---------- */

const SOURCES: { id: string; name: string; line: string; icon: LucideIcon; to?: LaneId }[] = [
  { id: "chat", name: "This chat", line: "What you ask for", icon: MessageCircleIcon, to: "todo" },
  {
    id: "github",
    name: "GitHub",
    line: "Issues labelled ready-for-agent",
    icon: CircleDotIcon,
    to: "todo",
  },
  {
    id: "meeting",
    name: "Meetings",
    line: "Action items",
    icon: AudioLinesIcon,
    to: "backlog",
  },
  { id: "linear", name: "Linear", line: "Not connected", icon: SquareStackIcon },
  { id: "jira", name: "Jira", line: "Not connected", icon: KanbanIcon },
]

export function SourcesSheet({
  onConnect,
  onLive,
  onClose,
}: {
  onConnect: (id: string) => void
  onLive: () => void
  onClose: () => void
}) {
  return (
    <PageSheet title="Where tasks come from" sub="Gots app" onClose={onClose}>
      <div className="flex flex-col gap-1.5">
        {SOURCES.map((s) => (
          <SetRow
            key={s.id}
            lead={<s.icon aria-hidden className="size-5 shrink-0" />}
            title={s.name}
            sub={s.line}
          >
            {s.id === "github" && (
              <PillButton size={44} label="Live from GitHub" onClick={onLive}>
                Live
              </PillButton>
            )}
            {s.to ? (
              <TonePill>{BOARD_LANES.find((l) => l.id === s.to)?.name}</TonePill>
            ) : (
              <PillButton
                size={44}
                dark
                label={`Connect ${s.name}`}
                onClick={() => onConnect(s.id)}
              >
                Connect
              </PillButton>
            )}
          </SetRow>
        ))}
      </div>
    </PageSheet>
  )
}

const LINEAR_STATES: [LaneId, string][] = [
  ["backlog", "Backlog"],
  ["todo", "Todo"],
  ["progress", "In Progress"],
  ["review", "In Review"],
  ["done", "Done"],
]

/** Each lane beside the state it stands for in Linear. */
export function LinearSheet({ onClose }: { onClose: () => void }) {
  return (
    <PageSheet title="Match your lanes to Linear" sub="Team GOT" onClose={onClose}>
      <ul className="flex flex-col gap-1.5">
        {LINEAR_STATES.map(([id, state]) => {
          const lane = BOARD_LANES.find((l) => l.id === id) ?? BOARD_LANES[0]
          return (
            <li key={id} className="grid grid-cols-[1fr_24px_1fr] items-center gap-2">
              <span
                className={cn(
                  "flex h-12 items-center gap-2 rounded-2xl px-3.5 text-[15px] font-semibold",
                  LANE_LOOK[id].tint,
                )}
              >
                <span aria-hidden className={cn("size-2.5 rounded-full", LANE_LOOK[id].dot)} />
                {lane.name}
              </span>
              <span aria-hidden className="text-center text-muted-foreground">
                ↔
              </span>
              <button
                type="button"
                aria-label={`${lane.name} in Linear: ${state}`}
                className="h-12 truncate rounded-2xl bg-muted px-3.5 text-left text-[15px] hover:bg-accent"
              >
                {state}
              </button>
            </li>
          )
        })}
      </ul>
      <SetRow title="Move it there too" sub="When a card moves here">
        <Switch defaultChecked aria-label="Move it there too" />
      </SetRow>
      <PillButton wide dark onClick={onClose}>
        Bring in 12 issues
      </PillButton>
    </PageSheet>
  )
}
