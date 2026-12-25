/**
 * What a project's … button opens about its tasks: where they come from, who merges them, and its
 * sprints. Each is one sheet of plain rows, and a source's own settings are one tap further.
 */
import {
  AudioLinesIcon,
  ChevronRightIcon,
  CircleDotIcon,
  KanbanIcon,
  MessageCircleIcon,
  SquareStackIcon,
  type LucideIcon,
} from "lucide-react"
import type { ReactNode } from "react"

import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"
import { PageSheet, PillButton } from "./page-frame"
import { PlainRow } from "./project-tasks-parts"
import { BOARD_LANES, type LaneId } from "./project-tasks-data"

export type SourceId = "github" | "linear"

/** A row that says what it is and how it stands, with one thing to do at its end. */
function SourceRow({
  icon: Icon,
  name,
  sub,
  children,
  onOpen,
}: {
  icon: LucideIcon
  name: string
  sub: string
  children?: ReactNode
  onOpen?: () => void
}) {
  const inner = (
    <>
      <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-2xl bg-muted">
        <Icon aria-hidden className="size-4.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base leading-snug font-medium">{name}</span>
        <span className="block truncate text-[13px] text-muted-foreground">{sub}</span>
      </span>
      {children}
      {onOpen && <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />}
    </>
  )
  const look = "-mx-2 flex min-h-16 items-center gap-3 rounded-[18px] px-2 text-left"
  return onOpen ? (
    <button type="button" onClick={onOpen} className={cn(look, "hover:bg-accent")}>
      {inner}
    </button>
  ) : (
    <div className={look}>{inner}</div>
  )
}

/** Everything a task can come from, and where it lands. */
export function SourcesSheet({
  onOpen,
  onSay,
  onClose,
}: {
  onOpen: (source: SourceId) => void
  onSay: (words: string) => void
  onClose: () => void
}) {
  return (
    <PageSheet title="Tasks come from" onClose={onClose}>
      <div className="flex flex-col">
        <SourceRow icon={MessageCircleIcon} name="Chat" sub="What you ask for, in To do" />
        <SourceRow
          icon={CircleDotIcon}
          name="GitHub"
          sub="Issues labelled ready-for-agent"
          onOpen={() => onOpen("github")}
        />
        <SourceRow icon={AudioLinesIcon} name="Meetings" sub="Action items, in Backlog">
          <Switch aria-label="Tasks from meetings" defaultChecked />
        </SourceRow>
        <SourceRow icon={SquareStackIcon} name="Linear" sub="Not connected">
          <PillButton size={38} onClick={() => onOpen("linear")}>
            Connect
          </PillButton>
        </SourceRow>
        <SourceRow icon={KanbanIcon} name="Jira" sub="Not connected">
          <PillButton size={38} onClick={() => onSay("Opens Jira’s sign-in")}>
            Connect
          </PillButton>
        </SourceRow>
      </div>
    </PageSheet>
  )
}

/** How GitHub's issues become tasks, and how soon the project hears of a new one. */
export function GitHubSheet({
  slow,
  onSay,
  onClose,
}: {
  /** GitHub can't reach the host, so the host asks instead. */
  slow?: boolean
  onSay: (words: string) => void
  onClose: () => void
}) {
  return (
    <PageSheet title="GitHub" sub="gotsfather/hermesgots" onClose={onClose}>
      <div className="flex items-center gap-3 rounded-[20px] bg-muted/70 p-4">
        <span
          aria-hidden
          className={cn("size-2.5 shrink-0 rounded-full", slow ? "bg-warning" : "bg-success")}
        />
        <p className="min-w-0 flex-1 text-[15px] leading-snug text-pretty">
          {slow
            ? "GitHub can’t reach your host, so it looks every 3 minutes."
            : "New issues and reviews arrive as they happen."}
        </p>
        {slow && (
          <PillButton
            size={38}
            className="bg-background"
            onClick={() => onSay("Opens the host’s address")}
          >
            Fix
          </PillButton>
        )}
      </div>
      <div className="flex flex-col">
        <PlainRow name="Label" onClick={() => onSay("Picks a label")}>
          ready-for-agent
        </PlainRow>
        <PlainRow name="They land in" onClick={() => onSay("Picks a lane")}>
          To do
        </PlainRow>
        <PlainRow name="Ask me about outsiders’ issues">
          <Switch aria-label="Ask me about outsiders’ issues" defaultChecked />
        </PlainRow>
      </div>
    </PageSheet>
  )
}

const LINEAR_STATE: Record<LaneId, string> = {
  backlog: "Backlog",
  todo: "Todo",
  progress: "In Progress",
  review: "In Review",
  done: "Done",
}

/** Each lane beside the state it stands for in Linear. */
export function LinearSheet({
  onSay,
  onClose,
}: {
  onSay: (words: string) => void
  onClose: () => void
}) {
  return (
    <PageSheet
      title="Linear"
      sub="Which state is which lane"
      onClose={onClose}
      foot={
        <PillButton
          dark
          size={48}
          className="flex-1 text-base"
          onClick={() => onSay("12 issues are on their way")}
        >
          Bring in 12 issues
        </PillButton>
      }
    >
      <div className="flex flex-col">
        {BOARD_LANES.map((l) => (
          <PlainRow key={l.id} name={l.name} onClick={() => onSay("Picks a state")}>
            {LINEAR_STATE[l.id]}
          </PlainRow>
        ))}
        <PlainRow name="Move it in Linear too">
          <Switch aria-label="Move it in Linear too" defaultChecked />
        </PlainRow>
      </div>
    </PageSheet>
  )
}

const MERGE_RULES = [
  "Under 200 changed lines",
  "Another bot read it and found nothing",
  "Leaves sign-in, billing and releases alone",
]

/**
 * Who merges. The app never does: it is you on GitHub, or GitHub's own auto-merge, which a bot
 * switches on for the pull requests that meet your rules.
 */
export function MergeSheet({
  auto,
  onAuto,
  onClose,
}: {
  auto: boolean
  onAuto: (auto: boolean) => void
  onClose: () => void
}) {
  const choice = (on: boolean, name: string, sub: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={auto === on}
      onClick={() => onAuto(on)}
      className={cn(
        "flex min-h-18 w-full items-center gap-3 rounded-[20px] px-4 py-3 text-left",
        auto === on ? "bg-muted ring-2 ring-foreground" : "ring-1 ring-border hover:bg-accent",
      )}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-base font-medium">{name}</span>
        <span className="block text-[13px] text-muted-foreground">{sub}</span>
      </span>
      <span
        aria-hidden
        className={cn(
          "size-5 shrink-0 rounded-full",
          auto === on ? "border-[6px] border-foreground" : "border-2 border-border",
        )}
      />
    </button>
  )
  return (
    <PageSheet title="Who merges" onClose={onClose}>
      <div role="radiogroup" aria-label="Who merges" className="flex flex-col gap-2 p-0.5">
        {choice(false, "You", "On GitHub, one at a time")}
        {choice(true, "GitHub", "Once every check passes")}
      </div>
      {auto && (
        <div className="flex flex-col">
          <h3 className="pt-1 pb-1 font-semibold">Only when it</h3>
          {MERGE_RULES.map((r) => (
            <PlainRow key={r} name={r}>
              <Switch aria-label={r} defaultChecked />
            </PlainRow>
          ))}
          <p className="pt-2 text-[13px] text-muted-foreground">You merge the rest.</p>
        </div>
      )}
    </PageSheet>
  )
}

export function SprintSheet({
  on,
  onSwitch,
  onSay,
  onClose,
}: {
  on: boolean
  onSwitch: () => void
  onSay: (words: string) => void
  onClose: () => void
}) {
  return (
    <PageSheet
      title="Sprints"
      sub={on ? "The next one starts Monday" : "Two weeks at a time, over the same lanes"}
      onClose={onClose}
    >
      <div className="flex flex-col">
        <PlainRow name="Work in sprints">
          <Switch aria-label="Work in sprints" checked={on} onCheckedChange={onSwitch} />
        </PlainRow>
        {on && (
          <>
            <PlainRow name="Length" onClick={() => onSay("Picks a length")}>
              2 weeks
            </PlainRow>
            <PlainRow name="Starts on" onClick={() => onSay("Picks a day")}>
              Monday
            </PlainRow>
            <PlainRow name="Unfinished tasks" onClick={() => onSay("Picks where they go")}>
              Next sprint
            </PlainRow>
          </>
        )}
      </div>
    </PageSheet>
  )
}
