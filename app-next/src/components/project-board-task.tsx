/**
 * One task, open: what it is, whose it is, its pull request, what it still has to pass, and the
 * conversation with whoever is on it. Beside the board on a desktop, a page of its own on anything
 * narrower.
 */
import { ArrowLeftIcon, ChevronDownIcon, EllipsisIcon, ExternalLinkIcon, XIcon } from "lucide-react"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"
import { BotText, MyBubble } from "./chat-parts"
import { PillButton } from "./page-frame"
import { AskCard, EventLine, ProjectBox } from "./project-board-chat"
import { CheckList, PrMark, SourceMark, WhoFace } from "./project-board-parts"
import {
  MERGE_CHECKS,
  PROGRESS_CHECKS,
  REVIEW_CHECKS,
  laneOf,
  type LaneCheck,
  type LaneId,
  type Task,
  LANE_LOOK,
  whoName,
  boxLabel,
  type TaskMoment,
} from "./project-board-data"
import { useDevice } from "./responsive"
import { LineDiff, WorkSpinner } from "./work-marks"

interface TaskStory {
  checks?: LaneCheck[]
  to?: LaneId
  state?: Record<string, boolean | undefined>
  notes?: Record<string, string>
  talk: ReactNode
  /** The one move that settles it, where there is one. */
  move?: { t: string; also?: string }
}

const STORY: Record<TaskMoment, TaskStory> = {
  first: {
    talk: (
      <>
        <MyBubble botName="Hermes" text="Keep unsent messages for 7 days, not forever." />
        <BotText text="Done. After 7 days a message asks if you still want to send it." />
        <EventLine t="Opened a draft pull request" at="14:02" />
      </>
    ),
  },
  working: {
    checks: PROGRESS_CHECKS,
    to: "review",
    state: { asked: true, tests: true },
    notes: { ci: "3 of 8 still running", shots: "Taking them now" },
    talk: (
      <>
        <MyBubble botName="Hermes" text="Keep unsent messages for 7 days, not forever." />
        <BotText text="Done. After 7 days a message asks if you still want to send it." />
        <EventLine t="Wrote 6 tests" tone="green" at="14:09" />
      </>
    ),
  },
  fixing: {
    checks: PROGRESS_CHECKS,
    to: "review",
    state: { ci: false, tests: true, asked: true, shots: true },
    notes: { ci: "drawer.test.tsx failed" },
    talk: (
      <>
        <EventLine t="A check failed on the pull request" tone="danger" at="13:40" />
        <BotText text="The drawer closes 40 ms later than the test expects. I’m waiting for the animation to end instead of a fixed time." />
        <EventLine t="Pushed a fix, try 1 of 2" at="13:46" />
      </>
    ),
  },
  stuck: {
    checks: PROGRESS_CHECKS,
    to: "review",
    state: { ci: false, tests: true, asked: true, shots: true },
    notes: { ci: "Failed twice" },
    talk: (
      <>
        <EventLine t="Try 1 didn’t fix it" tone="danger" at="13:46" />
        <EventLine t="Try 2 didn’t fix it" tone="danger" at="13:58" />
        <BotText text="The test wants a bounce that the new drawer doesn’t have. I can change one of them." />
        <AskCard q="Which one is right?" options={["The new drawer", "The test"]} />
      </>
    ),
  },
  question: {
    talk: (
      <>
        <BotText text="Old phones still send the first sync format. Keeping both adds about 90 lines." />
        <AskCard q="Keep the old sync format?" options={["Drop it", "Keep both"]} />
      </>
    ),
  },
  ready: {
    checks: REVIEW_CHECKS,
    to: "done",
    state: { second: true, comments: true },
    notes: { second: "Read 6 files, 1 note, fixed" },
    move: { t: "Approve", also: "Send back" },
    talk: (
      <>
        <EventLine t="Scout read the change" tone="green" at="12:20" />
        <BotText text="Threads you’ve opened in the last 30 days now read without a connection. Older ones say they need one." />
      </>
    ),
  },
  merged: {
    checks: MERGE_CHECKS,
    to: "done",
    state: { green: true, small: true, safe: true, second: true },
    notes: { small: "27 lines" },
    move: { t: "Undo the merge" },
    talk: (
      <>
        <EventLine t="Scout found nothing" tone="green" at="09:12" />
        <EventLine t="Merged by your rules" tone="merged" at="09:14" />
        <BotText text="The test waited on a real clock. It uses a fake one now." />
      </>
    ),
  },
  stranger: {
    move: { t: "Let bots read it", also: "Close it" },
    talk: (
      <>
        <EventLine t="Opened by someone outside your team" at="08:31" />
        <blockquote className="rounded-3xl bg-muted px-4 py-3 text-[15px]">
          Since the last update the app closes when I open a thread with hundreds of messages. It’s
          fine on short ones.
        </blockquote>
        <p className="text-sm text-muted-foreground">No bot has read this yet.</p>
      </>
    ),
  },
}

export function TaskView({
  task: t,
  moment,
  side,
  onClose,
  onSay,
}: {
  task: Task
  moment: TaskMoment
  /** Standing beside the board, with its own box and an edge between them. */
  side?: boolean
  onClose?: () => void
  onSay?: (t: string) => void
}) {
  const phone = useDevice() === "phone"
  const s = STORY[moment]
  const lane = laneOf(t.lane)
  const met = s.checks?.filter((c) => s.state?.[c.id]).length ?? 0
  const pill =
    "inline-flex h-11 items-center gap-2 rounded-full bg-muted px-3.5 text-sm font-semibold whitespace-nowrap hover:bg-accent"
  const body = (
    <div className={cn("flex flex-col gap-5", phone ? "px-4 pb-6" : "px-6 pb-6")}>
      <div className="flex min-h-14 items-center gap-1 pt-2">
        {!side && (
          <button
            type="button"
            aria-label="Back to the board"
            onClick={onClose}
            className="-ml-2 inline-flex size-11 items-center justify-center rounded-full hover:bg-accent"
          >
            <ArrowLeftIcon aria-hidden className="size-5" />
          </button>
        )}
        <SourceMark source={t.source}>{t.no}</SourceMark>
        <span className="flex-1" />
        <button
          type="button"
          aria-label="Task options"
          onClick={() => onSay?.("Assign, link, copy or delete")}
          className="inline-flex size-11 items-center justify-center rounded-full hover:bg-accent"
        >
          <EllipsisIcon aria-hidden className="size-5" />
        </button>
        {side && (
          <button
            type="button"
            aria-label="Close the task"
            onClick={onClose}
            className="-mr-2 inline-flex size-11 items-center justify-center rounded-full hover:bg-accent"
          >
            <XIcon aria-hidden className="size-5" />
          </button>
        )}
      </div>
      <div className="flex flex-col gap-3">
        <h1 className="text-[26px] leading-tight font-semibold tracking-tight text-balance">
          {t.title}
        </h1>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-label={`State: ${lane.name}. Change it`}
            onClick={() => onSay?.("Moves it to another lane")}
            className={pill}
          >
            <span aria-hidden className={cn("size-2.5 rounded-full", LANE_LOOK[lane.id].dot)} />
            {lane.name}
            <ChevronDownIcon aria-hidden className="size-4 text-muted-foreground" />
          </button>
          <button
            type="button"
            aria-label={`${whoName(t.who)} has it. Change who`}
            onClick={() => onSay?.("Hands it to someone else")}
            className={pill}
          >
            <WhoFace id={t.who} size={22} />
            {whoName(t.who)}
            <ChevronDownIcon aria-hidden className="size-4 text-muted-foreground" />
          </button>
        </div>
        {t.request && (
          <p className="text-sm text-muted-foreground">
            Part of <span className="font-medium text-foreground">{t.request}</span>, 5 tasks
          </p>
        )}
      </div>
      {t.pr && (
        <button
          type="button"
          onClick={() => onSay?.("Opens it on GitHub")}
          className="flex min-h-[60px] items-center gap-3 rounded-3xl bg-card px-4 text-left ring-1 ring-border hover:bg-accent"
        >
          <PrMark pr={t.pr} />
          <span className="min-w-0 flex-1 text-[15px] font-medium">
            {t.pr.state === "merged"
              ? "Merged"
              : t.pr.state === "draft"
                ? "Draft pull request"
                : "Pull request"}
          </span>
          <LineDiff add={t.pr.add} rem={t.pr.rem} />
          <ExternalLinkIcon aria-hidden className="size-4 text-muted-foreground" />
        </button>
      )}
      {s.checks && s.to && (
        <section
          aria-label={`Before ${laneOf(s.to).name}`}
          className="flex flex-col gap-1 rounded-3xl bg-card px-4 py-3 ring-1 ring-border"
        >
          <h2 className="flex min-h-8 items-center justify-between text-[15px] font-semibold">
            {t.lane === "done" ? "Why it merged" : `Before ${laneOf(s.to).name}`}
            <span className="font-medium text-muted-foreground tabular-nums">
              {met} of {s.checks.length}
            </span>
          </h2>
          <CheckList checks={s.checks} state={s.state ?? {}} notes={s.notes} />
        </section>
      )}
      {s.move && (
        <div className="flex gap-2">
          <PillButton
            size={48}
            dark={moment !== "merged"}
            className="flex-1 text-base"
            onClick={() => onSay?.(s.move?.t ?? "")}
          >
            {s.move.t}
          </PillButton>
          {s.move.also && (
            <PillButton
              size={48}
              className="flex-1 text-base"
              onClick={() => onSay?.(s.move?.also ?? "")}
            >
              {s.move.also}
            </PillButton>
          )}
        </div>
      )}
      <div className="flex flex-col gap-4">
        {s.talk}
        {t.spin && (
          <p className="flex items-center gap-2 text-sm font-medium text-success-ink">
            <WorkSpinner className="size-4" />
            {t.line}
          </p>
        )}
      </div>
    </div>
  )
  if (!side) return <div className="mx-auto w-full max-w-[760px]">{body}</div>
  return (
    <aside
      aria-label={t.title}
      className="flex min-h-0 w-[440px] shrink-0 flex-col border-l border-border bg-background"
    >
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{body}</div>
      <ProjectBox label={boxLabel(t)} className="px-4" />
    </aside>
  )
}
