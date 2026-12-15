/**
 * Code, as the Behind the scenes board draws it. The home sorts Hermes's coding sessions into what
 * needs you, what's working, what's ready to merge and what's resting, and the box at its foot starts
 * a new one in a project. Opening a session shows its thread, with the work beside it on a wide
 * screen and behind a strip on a phone; when it waits on you, the wait takes the box's place.
 */
import {
  CheckIcon,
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

import { cn } from "@/lib/utils"
import { BOTS } from "./bots"
import { CoinFace } from "./coin-face"
import {
  AskBox,
  BACKSTAGE_LINES,
  BackButton,
  BackstageSheet,
  BackstageShell,
  HomeTitle,
  PhoneTop,
  PillButton,
  SectionHead,
} from "./backstage"
import {
  CODE_PROJECTS,
  RESOLVED_THIS_WEEK,
  SESSIONS,
  branchFor,
  doneOf,
  isWaiting,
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
  WorkSection,
  WorkingCard,
  type Act,
  type WorkRow,
} from "./code-parts"
import type { Device } from "./device-frame"
import { Toast } from "./phone-hub"
import { FilterChips, GREEN_TEXT, LeadLine, LineDiff } from "./work-marks"

export type CodeStart =
  | "home"
  | "session"
  | "plan"
  | "approval"
  | "question"
  | "ready"
  | "work"
  | "finish"
  | "started"
  | "empty"
  | "super"

const OPEN: Partial<Record<CodeStart, string>> = {
  session: "storybook",
  plan: "drawer",
  approval: "sync",
  question: "faces",
  ready: "roster",
  work: "storybook",
  finish: "roster",
}

const MODES: Mode[] = ["plan", "edits", "auto"]

interface Said {
  me?: boolean
  t: string
}

export function CodeScreen({ start = "home", device = "desktop" }: { start?: CodeStart; device?: Device }) {
  const phone = device === "phone"
  const superAgent = start === "super"
  const empty = start === "empty"
  const [open, setOpen] = useState<string | null>(OPEN[start] ?? null)
  const [sessions, setSessions] = useState<Session[]>(() =>
    start === "started"
      ? [
          {
            ...SESSIONS[0],
            id: "n1",
            title: "Add a widget for the home screen",
            project: "Gots app",
            branch: branchFor("Add a widget for the home screen"),
            ask: "Add a widget for the home screen",
            state: "working",
            mode: "edits",
            cmd: undefined,
            todos: [["Read the code around it", "doing"]],
            changes: [],
            pr: undefined,
            said: "",
            tools: [],
            who: "hermes",
          },
          ...SESSIONS,
        ]
      : SESSIONS,
  )
  const [fresh, setFresh] = useState<string[]>(start === "started" ? ["n1"] : [])
  const [extra, setExtra] = useState<Record<string, Said[]>>({})
  const [chip, setChip] = useState("all")
  const [sheet, setSheet] = useState<"" | "work" | "finish">(
    start === "work" ? "work" : start === "finish" ? "finish" : "",
  )
  const [resolved, setResolved] = useState(RESOLVED_THIS_WEEK)
  const [merged, setMerged] = useState(false)
  const [startIdx, setStartIdx] = useState(0)
  const [homeText, setHomeText] = useState("")
  const [text, setText] = useState("")
  const [toast, setToast] = useState("")

  const say = setToast
  const set = (id: string, state: SessionState | "resolved", more?: Partial<Session>) =>
    setSessions((all) =>
      state === "resolved"
        ? all.filter((s) => s.id !== id)
        : all.map((s) => (s.id === id ? { ...s, ...more, state } : s)),
    )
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
    set(id, "resolved")
    setResolved(resolved + 1)
    setMerged(true)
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

  const visible = empty ? [] : sessions.filter((s) => chip === "all" || s.project === chip)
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
            ...(s.options ?? []).map((o) => ({ t: o, label: `Answer ${o}`, go: () => answer(s.id, o) })),
            { t: "Open", label: `Open ${s.title}`, go: () => go(s.id) },
          ]

  const cols = phone ? "grid-cols-1" : device === "tablet" ? "grid-cols-2" : "grid-cols-3"

  const home = (
    <div className={cn("flex flex-col gap-6", phone ? "px-4 pb-6" : "px-7 pt-7 pb-8")}>
      {phone && <PhoneTop search="Search sessions" />}
      <HomeTitle device={device} title={superAgent ? "Everyone’s code" : "Code"}>
        <LeadLine
          parts={
            empty
              ? [{ t: "No sessions yet." }]
              : [
                  { t: `${needs.length} ${needs.length === 1 ? "needs you" : "need you"}`, tone: needs.length ? "info" : undefined },
                  { t: ", " },
                  { t: `${working.length} working`, tone: "green" },
                  { t: ` and ${ready.length} ready to merge.` },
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
        <div className="mx-auto flex max-w-md flex-col items-center gap-3 pt-16 text-center">
          <h2 className="text-xl font-semibold">Nothing is being built</h2>
          <p className="text-pretty text-muted-foreground">
            Ask Hermes for a change below. It works on its own branch in your project, and you’ll
            see each step, what it changed and its pull request here.
          </p>
        </div>
      ) : (
        <>
          <Band name="Needs you" dot="bg-info" tone="text-info" count={needs.length}
            empty="Nothing needs you. Questions, commands to allow and plans to read land here.">
            <div className={cn("grid gap-3", cols)}>
              {needs.map((s) => (
                <NeedCard key={s.id} session={s} face={superAgent} acts={needActs(s)} onOpen={() => go(s.id)} />
              ))}
            </div>
          </Band>
          <Band name="Working" dot="bg-primary dark:bg-success" tone={GREEN_TEXT} count={working.length}
            empty="Nothing is running. Ask below and it starts here.">
            <div className={cn("grid gap-3", cols)}>
              {working.map((s) => (
                <WorkingCard key={s.id} session={s} face={superAgent} fresh={fresh.includes(s.id)} onOpen={() => go(s.id)} />
              ))}
            </div>
          </Band>
          <Band name="Ready to merge" dot="bg-primary dark:bg-success" tone={GREEN_TEXT} count={ready.length}
            empty={merged ? "Merged. Nothing else waits on a merge." : "Nothing is ready yet."}>
            {ready.map((s) => (
              <SessionRow
                key={s.id}
                ready
                title={s.title}
                sub={`#${s.pr?.n} · all 7 checks passed · ${s.project}`}
                onOpen={() => go(s.id)}
                acts={[
                  { t: "Merge", dark: true, go: () => merge(s.id) },
                  { t: "GitHub", label: `Open #${s.pr?.n} on GitHub`, go: () => github(s.pr?.n ?? 0) },
                ]}
              />
            ))}
          </Band>
          <Band name="Resting" dot="bg-muted-foreground/60" count={resting.length} empty="Nothing is resting.">
            <div className="flex flex-col divide-y divide-border">
              {resting.map((s) => (
                <SessionRow key={s.id} title={s.title} sub={`${s.since} · ${s.project}`} onOpen={() => go(s.id)} />
              ))}
            </div>
            <button
              type="button"
              onClick={() => say("Opens the Resolved list")}
              className="h-11 self-start rounded-full px-3 text-sm font-medium text-muted-foreground hover:bg-accent"
            >
              {resolved} resolved this week
            </button>
          </Band>
        </>
      )}
    </div>
  )

  const s = sessions.find((x) => x.id === open)
  const page = s && (
    <SessionPage
      device={device}
      session={s}
      superAgent={superAgent}
      extra={extra[s.id] ?? []}
      onBack={() => setOpen(null)}
      onFinish={() => setSheet("finish")}
      onWork={() => setSheet("work")}
      onMerge={() => merge(s.id)}
      onGithub={github}
      onSay={say}
    />
  )

  const box = (() => {
    if (!s)
      return (
        <AskBox
          device={device}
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
              aria-label={`Project: ${project}. Change the project`}
              onClick={() => setStartIdx(startIdx + 1)}
              className="inline-flex h-10 shrink-0 items-center gap-1 rounded-full bg-background px-3 text-sm font-medium ring-1 ring-border"
            >
              {project}
              <ChevronDownIcon aria-hidden className="size-4 text-muted-foreground" />
            </button>
          }
          onSend={() => {
            const t = homeText.trim()
            const id = `n${sessions.length + 2}`
            const title = t.length > 44 ? `${t.slice(0, 43)}…` : t
            setSessions([
              {
                ...SESSIONS[0],
                id,
                title,
                project,
                branch: branchFor(title),
                ask: t,
                state: "working",
                mode: "edits",
                cmd: undefined,
                todos: [["Read the code around it", "doing"]],
                changes: [],
                pr: undefined,
                said: "",
                tools: [],
                who: "hermes",
              },
              ...sessions,
            ])
            setFresh([id, ...fresh])
            setHomeText("")
            setChip("all")
            say(`Started a session in ${project} on its own branch`)
          }}
        />
      )
    if (s.state === "approval")
      return (
        <Slot device={device}>
          <SlotCard
            title="Allow this command?"
            icon={ShieldAlertIcon}
            box={s.cmd}
            note={`Hermes runs it in this session’s own copy of the project, on ${s.branch}.`}
            acts={[
              { t: "Once", dark: true, go: () => approve(s.id, "once") },
              { t: "This session", go: () => approve(s.id, "session") },
              { t: "Always", go: () => approve(s.id, "always") },
              { t: "Deny", go: () => approve(s.id, "deny") },
            ]}
          />
        </Slot>
      )
    if (s.state === "plan")
      return (
        <Slot device={device}>
          <SlotCard
            title="The plan is ready"
            icon={MapIcon}
            note="Say how it should run. On Auto it makes changes and runs commands without asking. With Accept edits, it asks before running commands."
            acts={[
              { t: "Start on Auto", dark: true, go: () => { set(s.id, "working", { mode: "auto" }); say("Running the plan on Auto") } },
              { t: "Start, ask for commands", go: () => { set(s.id, "working", { mode: "edits" }); say("Running the plan with Accept edits") } },
              { t: "Keep planning", go: () => { set(s.id, "resting"); say("Say what to change, and Hermes plans again") } },
            ]}
          />
        </Slot>
      )
    if (s.state === "question")
      return (
        <Slot device={device}>
          <SlotCard
            title="Hermes asks"
            icon={MessageCircleQuestionIcon}
            box={s.question}
            note="Pick one, or type your own answer."
            acts={(s.options ?? []).map((o) => ({ t: o, go: () => answer(s.id, o) }))}
          />
        </Slot>
      )
    const busy = s.state === "working"
    const stop = busy && !text.trim()
    return (
      <AskBox
        device={device}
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
                say("Stopped, with its helpers. It rests until you say more.")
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
    <BackstageShell
      device={device}
      current="code"
      bot={BOTS[0]}
      superAgent={superAgent}
      lines={{
        ...BACKSTAGE_LINES,
        code: waiting
          ? { line: `${waiting} need${waiting === 1 ? "s" : ""} you`, tone: "info" }
          : { line: `${working.length} working`, tone: "green" },
      }}
      foot={box}
      over={
        <>
          {s && sheet === "work" && (
            <BackstageSheet device={device} title="The work" sub={s.title} onClose={() => setSheet("")}>
              <WorkPanel session={s} onMerge={() => merge(s.id)} onGithub={github} onSay={say} />
            </BackstageSheet>
          )}
          {s && sheet === "finish" && (
            <BackstageSheet device={device} title="Finish this session" sub={s.title} onClose={() => setSheet("")}>
              <FinishChoice
                tone="green"
                title="Resolve"
                sub={
                  s.pr
                    ? `It moves to Resolved. Its branch and #${s.pr.n} stay as they are.`
                    : "It moves to Resolved. Its branch stays as it is."
                }
                onClick={() => {
                  set(s.id, "resolved")
                  setResolved(resolved + 1)
                  setOpen(null)
                  setSheet("")
                  say(`Resolved ${s.title}`)
                }}
              />
              <FinishChoice
                tone="danger"
                title="Discard"
                sub={`${s.pr ? `Hermes closes #${s.pr.n}, deletes its branch on GitHub` : "Hermes deletes its branch"} and removes its copies of the project. A copy with work that isn’t pushed yet is kept.`}
                onClick={() => {
                  set(s.id, "resolved")
                  setOpen(null)
                  setSheet("")
                  say("Discarding. You’ll hear what it kept when it’s done.")
                }}
              />
            </BackstageSheet>
          )}
          {toast && <Toast>{toast}</Toast>}
        </>
      }
    >
      {page ?? home}
    </BackstageShell>
  )
}

function Band({
  name,
  dot,
  tone,
  count,
  empty,
  children,
}: {
  name: string
  dot: string
  tone?: string
  count: number
  empty: string
  children: ReactNode
}) {
  return (
    <section aria-label={name} className="flex flex-col gap-3">
      <SectionHead name={name} dot={dot} tone={tone} count={count} />
      {count ? children : <p className="text-sm text-muted-foreground">{empty}</p>}
    </section>
  )
}

function Slot({ device, children }: { device: Device; children: ReactNode }) {
  return (
    <div className={cn("pt-2", device === "phone" ? "px-3 pb-6" : "px-7 pb-5")}>
      <div className="mx-auto max-w-[720px]">{children}</div>
    </div>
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
          tone === "green" ? "bg-primary/14 text-primary dark:text-success" : "bg-destructive/12 text-destructive-ink",
        )}
      >
        <Icon className="size-[18px]" />
      </span>
      <span>
        <span className={cn("block font-semibold", tone === "danger" && "text-destructive-ink")}>{title}</span>
        <span className="block text-sm text-muted-foreground">{sub}</span>
      </span>
    </button>
  )
}

/** What a session has done so far, by section, as the panel beside the thread and the phone's sheet. */
export function WorkPanel({
  session: s,
  onMerge,
  onGithub,
  onSay,
}: {
  session: Session
  onMerge?: () => void
  onGithub?: (n: number) => void
  onSay?: (t: string) => void
}) {
  const [add, rem] = sumOf(s)
  const d = doneOf(s)
  const n = s.todos.length
  const shown = (s.plan && s.state === "plan") || n || s.changes.length || s.helpers.length || s.pr || s.made.length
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
          }))}
          acts={[{ t: "See the whole diff", go: () => onSay?.(`Shows every change on ${s.branch} against main`) }]}
        />
      )}
      {s.helpers.length > 0 && (
        <WorkSection
          name="Helpers"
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
      {!shown && (
        <WorkSection name="Steps" rows={[{ t: "Steps show here once Hermes makes its to-do list.", kind: "todo" }]} />
      )}
    </div>
  )
}

function SessionPage({
  device,
  session: s,
  superAgent,
  extra,
  onBack,
  onFinish,
  onWork,
  onMerge,
  onGithub,
  onSay,
}: {
  device: Device
  session: Session
  superAgent: boolean
  extra: Said[]
  onBack: () => void
  onFinish: () => void
  onWork: () => void
  onMerge: () => void
  onGithub: (n: number) => void
  onSay: (t: string) => void
}) {
  const phone = device === "phone"
  const [add, rem] = sumOf(s)
  const d = doneOf(s)
  const n = s.todos.length
  const bot = superAgent ? BOTS.find((b) => b.id === s.who) ?? BOTS[0] : BOTS[0]
  return (
    <div className="flex h-full flex-col">
      <header className={cn("flex items-center gap-3 border-b border-border", phone ? "px-3 py-2" : "px-7 py-3")}>
        <BackButton to="Code" wide={!phone} onClick={onBack} />
        <CoinFace coin={bot} size={phone ? 32 : 36} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{s.title}</span>
          <span className="block truncate font-mono text-xs text-muted-foreground">
            {s.project} · {s.branch}
          </span>
        </span>
        <PillButton size={38} onClick={onFinish}>
          Finish
        </PillButton>
      </header>
      {phone && (
        <button
          type="button"
          aria-label="Open the work"
          onClick={onWork}
          className="flex h-11 items-center gap-3 border-b border-border px-4 text-sm"
        >
          {s.state === "plan" && s.plan && (
            <span className="inline-flex items-center gap-1 font-medium text-info">
              <MapIcon aria-hidden className="size-4" />
              Plan · {s.plan.length} steps
            </span>
          )}
          {n > 0 && (
            <span className={cn("inline-flex items-center gap-1 font-medium", GREEN_TEXT)}>
              <ListChecksIcon aria-hidden className="size-4" />
              {d} of {n}
            </span>
          )}
          {add + rem > 0 && <LineDiff add={add} rem={rem} />}
          {s.helpers.length > 0 && (
            <span className="inline-flex items-center gap-1 font-medium text-info">
              <UsersIcon aria-hidden className="size-4" />
              {s.helpers.length} helpers
            </span>
          )}
          {s.pr && (
            <span
              className={cn(
                "inline-flex items-center gap-1 font-medium",
                s.pr.passed ? GREEN_TEXT : "text-destructive-ink",
              )}
            >
              <GitPullRequestIcon aria-hidden className="size-4" />#{s.pr.n}
            </span>
          )}
        </button>
      )}
      <div className="flex min-h-0 flex-1">
        <div className={cn("flex min-w-0 flex-1 flex-col gap-3 overflow-y-auto", phone ? "px-4 py-4" : "px-7 py-5")}>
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
              <ToolLine tool={{ verb: s.todos.find(([, k]) => k === "doing")?.[0] ?? "Working", what: "" }} spin />
            )}
          </div>
        </div>
        {!phone && (
          <aside
            aria-label="The work"
            className={cn(
              "shrink-0 overflow-y-auto border-l border-border p-4",
              device === "tablet" ? "w-[300px]" : "w-[340px]",
            )}
          >
            <WorkPanel session={s} onMerge={onMerge} onGithub={onGithub} onSay={onSay} />
          </aside>
        )}
      </div>
    </div>
  )
}
