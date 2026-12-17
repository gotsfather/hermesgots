/**
 * Code, as the Workshop board draws it. The home sorts Hermes's coding sessions into what
 * needs you, what's working, what's ready to merge and what's resting, and the box at its foot starts
 * a new one in a project. Opening a session shows its thread, with the work beside it on a wide
 * screen and behind a strip on a phone; when it waits on you, the wait takes the box's place.
 */
import {
  CheckCheckIcon,
  CheckIcon,
  CodeXmlIcon,
  ListChecksIcon,
  MapIcon,
  MessageCircleQuestionIcon,
  ShieldAlertIcon,
  SquareIcon,
  Trash2Icon,
  UsersIcon,
  ChevronDownIcon,
  GitPullRequestIcon,
} from "lucide-react"
import { useState, type ReactNode } from "react"

import type { FileChange } from "@/lib/session-work"
import { cn } from "@/lib/utils"
import { BOTS } from "./bots"
import { CoinFace } from "./coin-face"
import {
  AskBox,
  BackButton,
  HeadAction,
  PageSheet,
  PageFrame,
  FootSlot,
  HomeTitle,
  PhoneTop,
  SectionHead,
  SendButton,
} from "./page-frame"
import { ChangeSheet } from "./change-sheet"
import {
  CODE_PROJECTS,
  EDITS,
  RESOLVED_THIS_WEEK,
  SESSIONS,
  doneOf,
  isWaiting,
  makeSession,
  sumOf,
  type Mode,
  type Session,
  type SessionState,
} from "./code-data"
import {
  ModePill,
  NeedCard,
  PlanCard,
  PrPill,
  SessionRow,
  SlotCard,
  ToolLine,
  WorkAside,
  WorkSection,
  WorkingCard,
  type Act,
  type WorkRow,
} from "./code-parts"
import { PromptForm } from "./composer"
import { useDevice } from "./responsive"
import { SubAgentSheet } from "@/screens/sub-agent-sheet"
import { Toast } from "./hub"
import {
  EmptyState,
  FilterChips,
  GREEN_FILL,
  GREEN_SOFT,
  GREEN_TEXT,
  LeadLine,
  LineDiff,
  type Tone,
} from "./work-marks"

export type CodeStart =
  | "home"
  | "session"
  | "agent"
  | "plan"
  | "approval"
  | "question"
  | "ready"
  | "work"
  | "file"
  | "finish"
  | "started"
  | "empty"
  | "super"

const OPEN: Partial<Record<CodeStart, string>> = {
  session: "storybook",
  agent: "storybook",
  plan: "drawer",
  approval: "sync",
  question: "faces",
  ready: "roster",
  work: "storybook",
  file: "storybook",
  finish: "roster",
}

const MODES: Mode[] = ["plan", "edits", "auto"]

interface Said {
  me?: boolean
  t: string
}

export function CodeScreen({ start = "home" }: { start?: CodeStart }) {
  const device = useDevice()
  const phone = device === "phone"
  const superAgent = start === "super"
  const [open, setOpen] = useState<string | null>(OPEN[start] ?? null)
  const [sessions, setSessions] = useState<Session[]>(() =>
    start === "empty"
      ? []
      : start === "started"
        ? [makeSession("n1", "Add a widget for the home screen", "Gots app"), ...SESSIONS]
        : SESSIONS,
  )
  const [fresh, setFresh] = useState<string[]>(start === "started" ? ["n1"] : [])
  const [extra, setExtra] = useState<Record<string, Said[]>>({})
  const [chip, setChip] = useState("all")
  const [sheet, setSheet] = useState<"" | "work" | "file" | "finish">(
    start === "work" || start === "file" || start === "finish" ? start : "",
  )
  const [file, setFile] = useState(start === "file" ? ".storybook/preview.ts" : "")
  const openFile = (path: string) => {
    setFile(path)
    setSheet("file")
  }
  const [done, setDone] = useState(RESOLVED_THIS_WEEK)
  const [showDone, setShowDone] = useState(false)
  const [startIdx, setStartIdx] = useState(0)
  const [homeText, setHomeText] = useState("")
  const [text, setText] = useState("")
  const [toast, setToast] = useState("")

  const say = setToast
  const set = (id: string, state: SessionState, more?: Partial<Session>) =>
    setSessions((all) => all.map((s) => (s.id === id ? { ...s, ...more, state } : s)))
  const resolve = (id: string) => {
    const gone = sessions.find((s) => s.id === id)
    if (gone) setDone([{ id: gone.id, title: gone.title, project: gone.project }, ...done])
    setSessions((all) => all.filter((s) => s.id !== id))
  }
  const add = (id: string, m: Said) => setExtra({ ...extra, [id]: [...(extra[id] ?? []), m] })
  const carryOn = (id: string, words: string, msg?: string) => {
    if (msg) add(id, { me: true, t: msg })
    set(id, "working")
    say(words)
  }
  const approve = (id: string, how: "once" | "session" | "always" | "deny") =>
    carryOn(
      id,
      how === "deny"
        ? "Denied. Hermes looks for another way."
        : how === "once"
          ? "Allowed once. Hermes carries on."
          : how === "session"
            ? "Allowed for this session"
            : "Always allowed in this project",
    )
  const answer = (id: string, a: string) => carryOn(id, `Answered “${a}”. Hermes carries on.`, a)
  const merge = (id: string) => {
    resolve(id)
    setOpen(null)
    setSheet("")
    say("Merged #212. The session closes by itself.")
  }
  const github = (n: number) => say(`Opens #${n} on GitHub`)
  const go = (id: string) => {
    setOpen(id)
    setSheet("")
    setText("")
  }

  const empty = sessions.length === 0
  const visible = sessions.filter((s) => chip === "all" || s.project === chip)
  const by = (k: SessionState) => visible.filter((s) => s.state === k)
  const needs = visible.filter((s) => isWaiting(s.state))
  const working = by("working")
  const ready = by("ready")
  const resting = by("resting")
  const project = CODE_PROJECTS[startIdx % CODE_PROJECTS.length]

  const needActs = (s: Session): Act[] =>
    s.state === "approval"
      ? [
          { t: "Allow once", dark: true, go: () => approve(s.id, "once") },
          { t: "Always", label: "Always allow this command", go: () => approve(s.id, "always") },
          { t: "Deny", go: () => approve(s.id, "deny") },
        ]
      : s.state === "plan"
        ? [{ t: "Read the plan", dark: true, go: () => go(s.id) }]
        : [
            ...(s.options ?? []).map((o) => ({
              t: o,
              label: `Answer ${o}`,
              go: () => answer(s.id, o),
            })),
            { t: "Open", label: `Open ${s.title}`, go: () => go(s.id) },
          ]

  const cols = phone ? "grid-cols-1" : device === "tablet" ? "grid-cols-2" : "grid-cols-3"

  const home = (
    <div className={cn("flex flex-col gap-6", phone ? "px-4 pb-6" : "px-7 pt-7 pb-8")}>
      {phone && <PhoneTop search="Search sessions" />}
      <HomeTitle title={superAgent ? "Everyone’s code" : "Code"}>
        <LeadLine
          parts={
            empty
              ? [{ t: "No sessions yet" }]
              : [
                  {
                    t: `${needs.length} ${needs.length === 1 ? "needs you" : "need you"}`,
                    tone: needs.length ? "info" : undefined,
                  },
                  { t: ", " },
                  { t: `${working.length} working`, tone: "green" },
                  { t: ` and ${ready.length} ready to merge` },
                ]
          }
        />
      </HomeTitle>
      {!empty && (
        <FilterChips
          label="Which project"
          value={chip}
          onChange={setChip}
          items={[{ key: "all", name: "All" }, ...CODE_PROJECTS.map((p) => ({ key: p, name: p }))]}
        />
      )}
      {empty ? (
        <EmptyState icon={<CodeXmlIcon />} className="pt-16">
          Nothing is being built. Ask Hermes for a change below, and it works on its own branch in
          your project.
        </EmptyState>
      ) : (
        <>
          <Band name="Needs you" dot="bg-info" tone="info" count={needs.length}>
            <div className={cn("grid gap-3", cols)}>
              {needs.map((s) => (
                <NeedCard
                  key={s.id}
                  session={s}
                  face={superAgent}
                  acts={needActs(s)}
                  onOpen={() => go(s.id)}
                />
              ))}
            </div>
          </Band>
          <Band name="Working" dot={GREEN_FILL} tone="green" count={working.length}>
            <div className={cn("grid gap-3", cols)}>
              {working.map((s) => (
                <WorkingCard
                  key={s.id}
                  session={s}
                  face={superAgent}
                  fresh={fresh.includes(s.id)}
                  onOpen={() => go(s.id)}
                />
              ))}
            </div>
          </Band>
          <Band name="Ready to merge" dot={GREEN_FILL} tone="green" count={ready.length}>
            {ready.map((s) => (
              <SessionRow
                key={s.id}
                ready
                title={s.title}
                sub={`#${s.pr?.n} · all 7 checks passed · ${s.project}`}
                onOpen={() => go(s.id)}
                acts={[
                  { t: "Merge", dark: true, go: () => merge(s.id) },
                  {
                    t: "GitHub",
                    label: `Open #${s.pr?.n} on GitHub`,
                    go: () => github(s.pr?.n ?? 0),
                  },
                ]}
              />
            ))}
          </Band>
          <Band name="Resting" dot="bg-muted-foreground/60" count={resting.length}>
            <div className="flex flex-col divide-y divide-border">
              {resting.map((s) => (
                <SessionRow
                  key={s.id}
                  title={s.title}
                  sub={`${s.since} · ${s.project}`}
                  onOpen={() => go(s.id)}
                />
              ))}
            </div>
          </Band>
          {showDone && (
            <Band name="Resolved" dot="bg-muted-foreground/60" count={done.length}>
              <div className="flex flex-col divide-y divide-border">
                {done.map((d) => (
                  <SessionRow
                    key={d.id}
                    title={d.title}
                    sub={`Resolved this week · ${d.project}`}
                    onOpen={() => say(`Opens ${d.title}`)}
                  />
                ))}
              </div>
            </Band>
          )}
          {done.length > 0 && (
            <button
              type="button"
              aria-expanded={showDone}
              onClick={() => setShowDone(!showDone)}
              className="h-11 self-start rounded-full px-3 text-sm font-medium whitespace-nowrap text-muted-foreground hover:bg-accent"
            >
              {showDone ? "Show less" : `${done.length} resolved this week`}
            </button>
          )}
        </>
      )}
    </div>
  )

  const s = sessions.find((x) => x.id === open)
  const page = s && (
    <SessionPage
      session={s}
      superAgent={superAgent}
      extra={extra[s.id] ?? []}
      onBack={() => setOpen(null)}
      onFinish={() => setSheet("finish")}
      onWork={() => setSheet("work")}
      onFile={openFile}
      onMerge={() => merge(s.id)}
      onGithub={github}
      onSay={say}
    />
  )

  const box = (() => {
    if (!s)
      return (
        <AskBox
          label={
            phone
              ? "What should it build?"
              : superAgent
                ? `What should get built in ${project}?`
                : `What should Hermes build in ${project}?`
          }
          value={homeText}
          onChange={setHomeText}
          before={
            <button
              type="button"
              aria-label={`Change project: ${project}`}
              onClick={() => setStartIdx(startIdx + 1)}
              className="inline-flex h-10 shrink-0 items-center gap-1 rounded-full bg-background px-3 text-sm font-medium whitespace-nowrap ring-1 ring-border"
            >
              {project}
              <ChevronDownIcon aria-hidden className="size-4 text-muted-foreground" />
            </button>
          }
          onSend={() => {
            const id = `n${sessions.length + 2}`
            setSessions([makeSession(id, homeText.trim(), project), ...sessions])
            setFresh([id, ...fresh])
            setHomeText("")
            setChip("all")
            say(`Started a session in ${project} on its own branch`)
          }}
        />
      )
    if (s.state === "approval")
      return (
        <FootSlot>
          <SlotCard
            title="Allow this command?"
            icon={ShieldAlertIcon}
            box={s.cmd}
            note={`Hermes runs it in this session’s own copy of the project, on ${s.branch}`}
            aside={
              s.pr && (
                <PrPill n={s.pr.n} passed={s.pr.passed} onClick={() => github(s.pr?.n ?? 0)} />
              )
            }
            acts={[
              { t: "Once", dark: true, go: () => approve(s.id, "once") },
              { t: "This session", go: () => approve(s.id, "session") },
              { t: "Always", go: () => approve(s.id, "always") },
              { t: "Deny", go: () => approve(s.id, "deny") },
            ]}
          />
        </FootSlot>
      )
    if (s.state === "plan")
      return (
        <FootSlot>
          <SlotCard
            title="The plan is ready"
            icon={MapIcon}
            note="On Auto, Hermes makes changes and runs commands without asking. With Accept edits, it asks before running commands."
            acts={[
              {
                t: "Start on Auto",
                dark: true,
                go: () => {
                  set(s.id, "working", { mode: "auto" })
                  say("Running the plan on Auto")
                },
              },
              {
                t: "Start with Accept edits",
                go: () => {
                  set(s.id, "working", { mode: "edits" })
                  say("Running the plan with Accept edits")
                },
              },
              {
                t: "Keep planning",
                go: () => {
                  set(s.id, "resting")
                  say("Say what to change, and Hermes plans again")
                },
              },
            ]}
          />
        </FootSlot>
      )
    if (s.state === "question")
      return (
        <FootSlot>
          <SlotCard
            title="Hermes asks"
            icon={MessageCircleQuestionIcon}
            box={s.question}
            note="Pick one, or type your own answer"
            acts={(s.options ?? []).map((o) => ({ t: o, go: () => answer(s.id, o) }))}
          >
            <PromptForm
              label="Or type your own answer"
              value={text}
              onChange={setText}
              onSend={() => {
                answer(s.id, text.trim())
                setText("")
              }}
              className="flex h-12 items-center gap-1.5 rounded-3xl bg-muted pr-1 pl-4"
              after={(typed) => <SendButton typed={typed} label="Send the answer" />}
            />
          </SlotCard>
        </FootSlot>
      )
    const busy = s.state === "working"
    const stop = busy && !text.trim()
    return (
      <AskBox
        label={busy ? "Add to what it’s doing" : "Ask Hermes for more"}
        value={text}
        onChange={setText}
        onSend={() => {
          add(s.id, { me: true, t: text.trim() })
          set(s.id, "working")
          setText("")
        }}
        before={
          <ModePill
            mode={s.mode}
            onClick={() => {
              const m = MODES[(MODES.indexOf(s.mode) + 1) % 3]
              set(s.id, s.state, { mode: m })
              say(`Mode: ${m === "plan" ? "Plan" : m === "auto" ? "Auto" : "Accept edits"}`)
            }}
          />
        }
        after={
          s.pr && !phone ? (
            <PrPill n={s.pr.n} passed={s.pr.passed} onClick={() => github(s.pr?.n ?? 0)} />
          ) : undefined
        }
        send={
          stop ? (
            <button
              type="button"
              aria-label="Stop"
              onClick={() => {
                set(s.id, "resting", { since: "Resting since just now" })
                say("Stopped, with its sub-agents. It rests until you say more.")
              }}
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-foreground text-background"
            >
              <SquareIcon aria-hidden className="size-3.5 fill-current" />
            </button>
          ) : undefined
        }
      />
    )
  })()

  const waiting = sessions.filter((x) => isWaiting(x.state)).length
  return (
    <PageFrame
      current="code"
      bot={BOTS[0]}
      superAgent={superAgent}
      lines={{
        code: waiting
          ? { line: `${waiting} need${waiting === 1 ? "s" : ""} you`, tone: "info" }
          : { line: `${working.length} working`, tone: "green" },
      }}
      foot={box}
      over={
        <>
          {start === "agent" && s && (
            <SubAgentSheet
              bot={BOTS[0]}
              connection={{ server: "host.invalid", key: "story" }}
              session="sub-1"
              title="Read the diff"
              sub="Sub-agent at work"
              working
              start="reading"
              onClose={() => undefined}
            />
          )}
          {s && sheet === "work" && (
            <PageSheet title="The work" sub={s.title} onClose={() => setSheet("")}>
              <WorkPanel
                session={s}
                onMerge={() => merge(s.id)}
                onGithub={github}
                onSay={say}
                onFile={openFile}
              />
            </PageSheet>
          )}
          {s && sheet === "file" && (
            <ChangeSheet
              changes={editedOf(s)}
              path={file}
              onPath={setFile}
              onClose={() => setSheet("")}
            />
          )}
          {s && sheet === "finish" && (
            <PageSheet title="Finish this session" sub={s.title} onClose={() => setSheet("")}>
              <FinishChoice
                tone="green"
                title="Resolve"
                sub={
                  s.pr
                    ? `It moves to Resolved. Its branch and #${s.pr.n} stay as they are.`
                    : "It moves to Resolved. Its branch stays as it is."
                }
                onClick={() => {
                  resolve(s.id)
                  setOpen(null)
                  setSheet("")
                  say(`Resolved ${s.title}`)
                }}
              />
              <FinishChoice
                tone="danger"
                title="Discard"
                sub={`${s.pr ? `Hermes closes #${s.pr.n}, deletes its branch on GitHub` : "Hermes deletes its branch"} and removes its copies of the project. A copy with unpushed work is kept.`}
                onClick={() => {
                  resolve(s.id)
                  setOpen(null)
                  setSheet("")
                  say("Discarding. You’ll hear what it kept when it’s done.")
                }}
              />
            </PageSheet>
          )}
          {toast && <Toast>{toast}</Toast>}
        </>
      }
    >
      {page ?? home}
    </PageFrame>
  )
}

/** The files a session changed whose edits the board holds, as the file sheet steps through them. */
const editedOf = (s: Session): FileChange[] =>
  s.changes.flatMap(([path, add, rem]) => {
    const calls = EDITS[path]
    return calls ? [{ path, add, rem, calls }] : []
  })

/** One lane of the board. A lane with nothing in it is left out: the lead line already counts it. */
function Band({
  name,
  dot,
  tone,
  count,
  children,
}: {
  name: string
  dot: string
  tone?: Tone
  count: number
  children: ReactNode
}) {
  if (!count) return null
  return (
    <section aria-label={name} className="flex flex-col gap-3">
      <SectionHead name={name} dot={dot} tone={tone} count={count} />
      {children}
    </section>
  )
}

function FinishChoice({
  tone,
  title,
  sub,
  onClick,
}: {
  tone: "green" | "danger"
  title: string
  sub: string
  onClick?: () => void
}) {
  const Icon = tone === "green" ? CheckIcon : Trash2Icon
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-start gap-3 rounded-2xl bg-muted p-3.5 text-left hover:bg-accent"
    >
      <span
        aria-hidden
        className={cn(
          "inline-flex size-10 shrink-0 items-center justify-center rounded-xl",
          tone === "green" ? cn(GREEN_SOFT, GREEN_TEXT) : "bg-destructive/12 text-destructive-ink",
        )}
      >
        <Icon className="size-[18px]" />
      </span>
      <span>
        <span className={cn("block font-semibold", tone === "danger" && "text-destructive-ink")}>
          {title}
        </span>
        <span className="block text-sm text-muted-foreground">{sub}</span>
      </span>
    </button>
  )
}

/** Whether a session has anything for the work panel to show: until it does, none is drawn. */
const hasWork = (s: Session) =>
  Boolean(
    (s.plan && s.state === "plan") ||
    s.todos.length ||
    s.changes.length ||
    s.helpers.length ||
    s.pr ||
    s.made.length,
  )

/** What a session has done so far, by section, as the panel beside the thread and the phone's sheet. */
export function WorkPanel({
  session: s,
  onMerge,
  onGithub,
  onSay,
  onFile,
}: {
  session: Session
  onMerge?: () => void
  onGithub?: (n: number) => void
  onSay?: (t: string) => void
  /** Opens a changed file's sheet, for a file whose edits the board holds. */
  onFile?: (path: string) => void
}) {
  const [add, rem] = sumOf(s)
  const d = doneOf(s)
  const n = s.todos.length
  return (
    <div className="flex flex-col gap-3">
      {s.plan && s.state === "plan" && (
        <WorkSection
          name="Plan"
          note="Waiting for your go"
          noteTone="info"
          rows={s.plan.map((p, i) => ({ t: `${i + 1}. ${p}`, kind: "todo" as const }))}
        />
      )}
      {n > 0 && (
        <WorkSection
          name="Steps"
          note={`${d} of ${n}`}
          noteTone="green"
          bar={d / n}
          rows={s.todos.map(([t, k]) => ({ t, kind: k }))}
        />
      )}
      {s.changes.length > 0 && (
        <WorkSection
          name="Changes"
          note={<LineDiff add={add} rem={rem} />}
          rows={s.changes.map(([f, a, r]) => ({
            t: f.split("/").slice(-2).join("/"),
            mono: true,
            kind: "file" as const,
            add: a,
            rem: r,
            label: `See what changed in ${f}`,
            go: () =>
              EDITS[f] && onFile ? onFile(f) : onSay?.(`Shows what changed in ${f} on ${s.branch}`),
          }))}
          acts={[
            {
              t: "See the whole diff",
              go: () => onSay?.(`Shows every change on ${s.branch} against main`),
            },
          ]}
        />
      )}
      {s.helpers.length > 0 && (
        <WorkSection
          name="Sub-agents"
          note={`${s.helpers.length} working`}
          noteTone="info"
          rows={s.helpers.map((t) => ({ t, kind: "helper" as const }))}
        />
      )}
      {s.pr && (
        <WorkSection
          name="Pull request"
          note={s.pr.passed ? "Ready to merge" : "1 check failed"}
          noteTone={s.pr.passed ? "green" : "danger"}
          rows={
            s.pr.passed
              ? [{ t: "All 7 checks passed", kind: "done" }]
              : ([
                  { t: "unit tests · sync.test.ts", kind: "fail" },
                  { t: "6 other checks passed", kind: "done" },
                ] as WorkRow[])
          }
          acts={[
            ...(s.pr.passed ? [{ t: `Merge #${s.pr.n}`, dark: true, go: onMerge }] : []),
            { t: "Open on GitHub", go: () => onGithub?.(s.pr?.n ?? 0) },
          ]}
        />
      )}
      {s.made.length > 0 && (
        <WorkSection
          name="Made"
          note={String(s.made.length)}
          rows={s.made.map(([t]) => ({ t, kind: "file" as const }))}
        />
      )}
    </div>
  )
}

function SessionPage({
  session: s,
  superAgent,
  extra,
  onBack,
  onFinish,
  onWork,
  onFile,
  onMerge,
  onGithub,
  onSay,
}: {
  session: Session
  superAgent: boolean
  extra: Said[]
  onBack: () => void
  onFinish: () => void
  onWork: () => void
  onFile: (path: string) => void
  onMerge: () => void
  onGithub: (n: number) => void
  onSay: (t: string) => void
}) {
  const device = useDevice()
  const phone = device === "phone"
  const [add, rem] = sumOf(s)
  const d = doneOf(s)
  const n = s.todos.length
  const bot = superAgent ? (BOTS.find((b) => b.id === s.who) ?? BOTS[0]) : BOTS[0]
  return (
    <div className="flex h-full flex-col">
      <header
        className={cn(
          "flex items-center gap-3 border-b border-border",
          phone ? "px-3 py-2" : "px-7 py-3",
        )}
      >
        <BackButton to="Code" onClick={onBack} />
        <CoinFace coin={bot} size={phone ? 32 : 36} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{s.title}</span>
          <span className="block truncate font-mono text-xs text-muted-foreground">
            {s.project} · {s.branch}
          </span>
        </span>
        <HeadAction icon={CheckCheckIcon} label="Finish session" onClick={onFinish}>
          Finish
        </HeadAction>
      </header>
      {phone && hasWork(s) && (
        <button
          type="button"
          aria-label="Open the work"
          onClick={onWork}
          className="flex h-11 items-center gap-3 border-b border-border px-4 text-sm"
        >
          {s.state === "plan" && s.plan && (
            <span className="inline-flex items-center gap-1 font-medium whitespace-nowrap text-info">
              <MapIcon aria-hidden className="size-4" />
              Plan · {s.plan.length} steps
            </span>
          )}
          {n > 0 && (
            <span
              className={cn(
                "inline-flex items-center gap-1 font-medium whitespace-nowrap",
                GREEN_TEXT,
              )}
            >
              <ListChecksIcon aria-hidden className="size-4" />
              {d} of {n}
            </span>
          )}
          {add + rem > 0 && <LineDiff add={add} rem={rem} />}
          {s.helpers.length > 0 && (
            <span className="inline-flex items-center gap-1 font-medium whitespace-nowrap text-info">
              <UsersIcon aria-hidden className="size-4" />
              {s.helpers.length} sub-agents
            </span>
          )}
          {s.pr && (
            <span
              className={cn(
                "inline-flex items-center gap-1 font-medium whitespace-nowrap",
                s.pr.passed ? GREEN_TEXT : "text-destructive-ink",
              )}
            >
              <GitPullRequestIcon aria-hidden className="size-4" />#{s.pr.n}
            </span>
          )}
        </button>
      )}
      <div className="flex min-h-0 flex-1">
        <div
          className={cn(
            "flex min-w-0 flex-col gap-3 overflow-y-auto",
            phone ? "flex-1 px-4 py-4" : "px-7 py-5",
            !phone && (hasWork(s) ? "flex-[1_1_736px]" : "flex-1"),
          )}
        >
          <div className="mx-auto flex w-full max-w-[680px] flex-col gap-3">
            <p className="max-w-[85%] self-end rounded-[22px] bg-muted px-4 py-2.5">{s.ask}</p>
            {s.said && <p className="leading-relaxed">{s.said}</p>}
            {s.tools.length > 0 && (
              <div className="flex flex-col">
                {s.tools.map((t) => (
                  <ToolLine key={t.verb + t.what} tool={t} />
                ))}
              </div>
            )}
            {s.plan && <PlanCard steps={s.plan} />}
            {extra.map((m, i) => (
              <p
                key={i}
                className={cn(
                  "motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2",
                  m.me ? "max-w-[85%] self-end rounded-[22px] bg-muted px-4 py-2.5" : "",
                )}
              >
                {m.t}
              </p>
            ))}
            {s.state === "working" && (
              <ToolLine
                tool={{ verb: s.todos.find(([, k]) => k === "doing")?.[0] ?? "Working", what: "" }}
                spin
              />
            )}
          </div>
        </div>
        {!phone && hasWork(s) && (
          <WorkAside device={device}>
            <WorkPanel
              session={s}
              onMerge={onMerge}
              onGithub={onGithub}
              onSay={onSay}
              onFile={onFile}
            />
          </WorkAside>
        )}
      </div>
    </div>
  )
}
