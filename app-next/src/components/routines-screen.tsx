/**
 * Routines, as the Workshop board draws it. The home leads with what keeps failing, then
 * what runs next, large, then the rest by when it runs; the box at its foot sets up a new routine in
 * plain words, with the form one tap away. A routine's page shows what it said last time, its runs,
 * when it runs next and what it does.
 */
import {
  CalendarClockIcon,
  EllipsisIcon,
  PauseIcon,
  PencilIcon,
  PlayIcon,
  Trash2Icon,
} from "lucide-react"
import { useMemo, useState, type ReactNode } from "react"

import { cn } from "@/lib/utils"
import { BOTS, botById } from "./bots"
import { CoinFace } from "./coin-face"
import {
  AskBox,
  BackButton,
  PageSheet,
  PageFrame,
  HomeTitle,
  INPUT,
  PhoneTop,
  PillButton,
  SectionHead,
  SheetField,
} from "./page-frame"
import { ToolLine } from "./code-parts"
import { useDevice } from "./responsive"
import { Toast } from "./hub"
import { FailCard, NextHero, RoutineFact, RoutineRow } from "./routine-parts"
import { SheetRow } from "./sheets"
import {
  NOW,
  OTHERS_ROUTINES,
  PRESETS,
  PRESET_DEFAULT,
  PRESET_FIELD,
  ROUTINES,
  SKILLS,
  clockOf,
  dayLow,
  dayOf,
  inWords,
  kindOf,
  newRoutine,
  nextOf,
  presetOf,
  presetWords,
  runsLine,
  runsOf,
  scheduleOf,
  stripOf,
  type Kind,
  type Preset,
  type Routine,
  type RoutineState,
} from "./routines-data"
import {
  EmptyState,
  FilterChips,
  GREEN_FILL,
  GREEN_SOFT,
  GREEN_TEXT,
  LeadLine,
  RunStrip,
  WorkSpinner,
  type Tone,
} from "./work-marks"

export type RoutinesStart =
  | "home"
  | "routine"
  | "failing"
  | "running"
  | "run"
  | "edit"
  | "new"
  | "delete"
  | "started"
  | "empty"
  | "super"

const OPEN: Partial<Record<RoutinesStart, string>> = {
  routine: "fares",
  failing: "backup",
  running: "papers",
  run: "fares",
  edit: "fares",
  delete: "fares",
}

type Sheet = "" | "run" | "edit" | "new" | "delete" | "menu"

interface Form {
  name: string
  prompt: string
  preset: Preset
  at: string
  deliver: "chats" | "none"
  skills: string[]
}

const BLANK: Form = {
  name: "",
  prompt: "",
  preset: "weekdays",
  at: "08:00",
  deliver: "chats",
  skills: ["web-search"],
}

const CHIPS: { key: "all" | Kind; name: string }[] = [
  { key: "all", name: "All" },
  { key: "daily", name: "Daily" },
  { key: "weekly", name: "Weekly" },
  { key: "often", name: "Often" },
  { key: "other", name: "Other" },
]

const formOf = (r: Routine): Form => {
  const [preset, at] = presetOf(r)
  return {
    name: r.name,
    prompt: r.prompt,
    preset,
    at,
    deliver: r.deliver ?? "chats",
    skills: r.skills,
  }
}

/** What a filled-in form changes on a routine, with the schedule its When stands for; null if When can't be read. */
const fromForm = (f: Form): Partial<Routine> | null => {
  const schedule = scheduleOf(f.preset, f.at)
  if (!schedule) return null
  return {
    name: f.name.trim(),
    prompt: f.prompt.trim(),
    schedule,
    words: presetWords(f.preset, f.at),
    kind: kindOf(f.preset, schedule),
    skills: f.skills,
    deliver: f.deliver,
  }
}

/** A plain-words ask, as the box reads it: a rough When, and the rest as the routine's name. */
function fromAsk(t: string): Routine {
  const low = t.toLowerCase()
  const [preset, at]: [Preset, string] = /weekday/.test(low)
    ? ["weekdays", "08:00"]
    : /hour/.test(low)
      ? ["hours", "1"]
      : /monday|week/.test(low)
        ? ["custom", "0 9 * * 1"]
        : ["daily", "09:00"]
  const schedule = scheduleOf(preset, at) ?? { at: 540 }
  const name = t.replace(/^(every|each)\s+\S+(\s+at\s+\S+)?,?\s*/i, "")
  return newRoutine({
    id: "",
    name: (name.charAt(0).toUpperCase() + name.slice(1)).slice(0, 44),
    schedule,
    words: preset === "custom" ? "Mondays at 09:00" : presetWords(preset, at),
    kind: kindOf(preset, schedule),
    prompt: t,
    state: "setting",
  })
}

export function RoutinesScreen({ start = "home" }: { start?: RoutinesStart }) {
  const device = useDevice()
  const phone = device === "phone"
  const superAgent = start === "super"
  const [routines, setRoutines] = useState<Routine[]>(() =>
    start === "empty"
      ? []
      : [
          ...ROUTINES,
          ...(superAgent ? OTHERS_ROUTINES : []),
          ...(start === "started"
            ? [{ ...fromAsk("Every weekday at 8, sum up my unread mail"), id: "n1" }]
            : []),
        ],
  )
  const empty = routines.length === 0
  const [open, setOpen] = useState<string | null>(OPEN[start] ?? null)
  const [sheet, setSheet] = useState<Sheet>(
    start === "run" || start === "edit" || start === "new" || start === "delete" ? start : "",
  )
  const [runIdx, setRunIdx] = useState(23)
  const [ran, setRan] = useState<string[]>([])
  /** How many of each routine's next runs you said to skip. */
  const [skipped, setSkipped] = useState<Record<string, number>>({})
  const [chip, setChip] = useState<"all" | Kind>("all")
  const [toast, setToast] = useState("")
  const say = setToast

  const byId = (id: string) => routines.find((r) => r.id === id)
  const patch = (id: string, more: Partial<Routine>) =>
    setRoutines((all) => all.map((r) => (r.id === id ? { ...r, ...more } : r)))
  const setState = (id: string, state: RoutineState, more?: Partial<Routine>) =>
    patch(id, { ...more, state })
  const runs = (r: Routine) => runsOf(r, 24, ran.includes(r.id))
  const nextFor = (r: Routine) => nextOf(r.schedule, NOW, skipped[r.id] ?? 0)
  const unskip = (id: string) =>
    setSkipped((all) => {
      const next = { ...all }
      delete next[id]
      return next
    })
  const tag = (r: Routine) => (superAgent ? `${botById(r.who).name} · ` : "")
  const botName = (r: Routine) => botById(r.who).name

  const runNow = (r: Routine) => {
    setRan([...ran, r.id])
    setState(r.id, r.state === "paused" ? "paused" : "ok", { streak: 0 })
    say(`“${r.name}” ran. Its answer is in ${botName(r)}’s chats.`)
  }
  const pause = (r: Routine) => {
    setState(r.id, "paused")
    setSheet("")
    say(`Paused “${r.name}”. It won’t run until you resume it.`)
  }
  const resume = (r: Routine) => {
    setState(r.id, "ok")
    setSheet("")
    const n = nextFor(r)
    say(`Resumed. Next run ${dayLow(n)} at ${clockOf(n)}`)
  }
  const skip = (r: Routine) => {
    const k = skipped[r.id] ?? 0
    const shown = nextOf(r.schedule, NOW, k)
    const n = nextOf(r.schedule, NOW, k + 1)
    setSkipped({ ...skipped, [r.id]: k + 1 })
    say(`Skipped ${clockOf(shown)}. It runs next ${dayLow(n)} at ${clockOf(n)}.`)
  }
  const askFix = (r: Routine) =>
    say(`Opens a chat with ${botName(r)}, with the error already in your message`)

  const { visible, groups, runsBy } = useMemo(() => {
    const visible = routines.filter((r) => chip === "all" || r.kind === chip)
    const groups: Record<RoutineState, Routine[]> = {
      ok: [],
      fail: [],
      running: [],
      paused: [],
      setting: [],
    }
    for (const r of visible) groups[r.state].push(r)
    const runsBy: Record<string, ReturnType<typeof runsOf>> = {}
    for (const r of visible) runsBy[r.id] = runsOf(r, 24, ran.includes(r.id))
    return { visible, groups, runsBy }
  }, [routines, chip, ran])
  const upcoming = useMemo(
    () =>
      groups.ok
        .map((r) => ({ r, n: nextOf(r.schedule, NOW, skipped[r.id] ?? 0) }))
        .sort((a, b) => a.n - b.n || a.r.name.localeCompare(b.r.name)),
    [groups, skipped],
  )
  const fails = groups.fail
  const hero = upcoming[0]
  const rest = upcoming.slice(1)
  const today = rest.filter(({ n }) => n - (n % 1440) === NOW - (NOW % 1440))
  const later = rest.filter((x) => !today.includes(x))
  const homeRuns = (r: Routine) => runsBy[r.id] ?? runs(r)

  const lead: { t: string; tone?: Tone }[] = empty
    ? [{ t: "No routines yet" }]
    : !visible.length
      ? [{ t: "Nothing here with this filter" }]
      : [
          ...(fails.length
            ? [
                {
                  t: `${fails.length} ${fails.length === 1 ? "needs you" : "need you"}`,
                  tone: "danger" as const,
                },
                { t: ". " },
              ]
            : [{ t: "All running fine. ", tone: "green" as const }]),
          ...(hero ? [{ t: `Next up: ${hero.r.name} at ${clockOf(hero.n)}.` }] : []),
        ]

  const home = (
    <div className={cn("flex flex-col gap-6", phone ? "px-4 pb-6" : "px-7 pt-7 pb-8")}>
      {phone && <PhoneTop search="Search routines" />}
      <HomeTitle title={superAgent ? "Everyone’s routines" : "Routines"}>
        <LeadLine parts={lead} />
      </HomeTitle>
      {!empty && <FilterChips label="How often" items={CHIPS} value={chip} onChange={setChip} />}
      {empty && (
        <EmptyState icon={<CalendarClockIcon />} className="pt-16">
          Nothing runs on its own yet. Ask Hermes for a routine below, like a morning brief.
        </EmptyState>
      )}
      {fails.length > 0 && (
        <section aria-label="Needs you" className="flex flex-col gap-3">
          <SectionHead name="Needs you" dot="bg-destructive" tone="danger" count={fails.length} />
          <div className={cn("grid gap-3", device === "desktop" ? "grid-cols-2" : "grid-cols-1")}>
            {fails.map((r) => {
              const n = r.streak ?? 0
              const strip = stripOf(homeRuns(r), 12)
              const bad = strip.filter((x) => x === "fail").length
              const good = strip.filter((x) => x === "ok").length
              return (
                <FailCard
                  key={r.id}
                  name={r.name}
                  sched={tag(r) + r.words}
                  why={n > 1 ? `Failed ${n} times in a row` : "Last run failed"}
                  error={r.error}
                  strip={strip}
                  stripLabel={`Last ${good + bad} runs: ${good} succeeded, ${bad} failed`}
                  onOpen={() => setOpen(r.id)}
                  acts={[
                    { t: `Ask ${botName(r)} to fix it`, dark: true, go: () => askFix(r) },
                    { t: "Run again", label: `Run ${r.name} again`, go: () => runNow(r) },
                    { t: "Pause", label: `Pause ${r.name}`, go: () => pause(r) },
                  ]}
                />
              )
            })}
          </div>
        </section>
      )}
      {hero &&
        (() => {
          const rs = homeRuns(hero.r)
          const last = rs[rs.length - 1]
          return (
            <NextHero
              name={hero.r.name}
              day={dayOf(hero.n)}
              clock={clockOf(hero.n)}
              soon={inWords(hero.n)}
              sched={tag(hero.r) + hero.r.words}
              saidWhen={
                last
                  ? `What it said ${last.now ? "just now" : `${dayLow(last.t)} at ${clockOf(last.t)}`}`
                  : "It hasn’t run yet"
              }
              said={
                last ? hero.r.said : `Its first run is ${dayLow(hero.n)} at ${clockOf(hero.n)}.`
              }
              line={runsLine(rs)}
              strip={stripOf(rs, 24)}
              onPick={(i) => {
                setOpen(hero.r.id)
                setRunIdx(i)
                setSheet("run")
              }}
              onOpen={() => setOpen(hero.r.id)}
              acts={[
                {
                  t: "Run now",
                  dark: true,
                  label: `Run ${hero.r.name} now`,
                  go: () => runNow(hero.r),
                },
                {
                  t: "Skip this run",
                  label: `Skip the ${clockOf(hero.n)} run`,
                  go: () => skip(hero.r),
                },
              ]}
            />
          )
        })()}
      <List
        name="Setting up"
        dot="bg-info"
        tone="info"
        rows={groups.setting}
        render={(r) => (
          <RoutineRow
            key={r.id}
            spin
            day="Setting up"
            name={r.name}
            fresh
            sub={`${botName(r)} is setting it up in a chat`}
            onOpen={() => say(`Opens the chat where ${botName(r)} is setting it up`)}
          />
        )}
      />
      <List
        name="Running now"
        dot={GREEN_FILL}
        tone="green"
        rows={groups.running}
        render={(r) => (
          <RoutineRow
            key={r.id}
            spin
            day="Running"
            name={r.name}
            sub={tag(r) + r.words}
            who={superAgent ? r.who : undefined}
            onOpen={() => setOpen(r.id)}
          />
        )}
      />
      {[["Later today", today] as const, ["Coming up", later] as const].map(([name, rows]) => (
        <List
          key={name}
          name={name}
          dot="bg-foreground/70"
          rows={rows}
          render={({ r, n }) => {
            const rs = homeRuns(r)
            return (
              <RoutineRow
                key={r.id}
                clock={clockOf(n)}
                day={dayOf(n)}
                name={r.name}
                sub={tag(r) + r.words}
                who={superAgent ? r.who : undefined}
                fresh={r.fresh}
                strip={!phone && rs.length ? stripOf(rs, 8) : undefined}
                onOpen={() => setOpen(r.id)}
              />
            )
          }}
        />
      ))}
      <List
        name="Paused"
        dot="bg-muted-foreground/50"
        rows={groups.paused}
        render={(r) => (
          <RoutineRow
            key={r.id}
            day="Paused"
            name={r.name}
            sub={tag(r) + r.words}
            faded
            who={superAgent ? r.who : undefined}
            onOpen={() => setOpen(r.id)}
            acts={[{ t: "Resume", label: `Resume ${r.name}`, go: () => resume(r) }]}
          />
        )}
      />
    </div>
  )

  const r = open ? byId(open) : undefined
  const over = (
    <>
      {r && sheet === "run" && (
        <RunSheet routine={r} runs={runs(r)} idx={runIdx} onClose={() => setSheet("")} />
      )}
      {(sheet === "new" || (sheet === "edit" && r)) && (
        <FormSheet
          key={sheet}
          editing={sheet === "edit"}
          bot={sheet === "edit" && r ? botName(r) : "Hermes"}
          superAgent={superAgent}
          initial={sheet === "edit" && r ? formOf(r) : BLANK}
          onClose={() => setSheet("")}
          onSave={(form) => {
            if (!form.name.trim() || !form.prompt.trim()) {
              say("Give it a name and say what it does")
              return
            }
            const more = fromForm(form)
            if (!more) {
              say(`Hermes can’t read “${form.at}” as a schedule. Check it and save again.`)
              return
            }
            if (sheet === "edit" && r) {
              patch(r.id, more)
              unskip(r.id)
              say(`Saved “${more.name}”`)
            } else {
              setRoutines([
                ...routines,
                newRoutine({ ...more, id: `n${routines.length + 2}`, name: more.name ?? "" }),
              ])
              setOpen(null)
              setChip("all")
              say(`Made “${more.name}”`)
            }
            setSheet("")
          }}
        />
      )}
      {r && sheet === "delete" && (
        <PageSheet title={`Delete “${r.name}”?`} onClose={() => setSheet("")}>
          <p className="text-muted-foreground">
            It stops running, and its run history goes with it.
          </p>
          <div className="flex gap-2">
            <PillButton
              size={44}
              danger
              className="flex-1"
              onClick={() => {
                setRoutines(routines.filter((x) => x.id !== r.id))
                setOpen(null)
                setSheet("")
                say(`Deleted “${r.name}”`)
              }}
            >
              Delete
            </PillButton>
            <PillButton size={44} className="flex-1" onClick={() => setSheet("")}>
              Keep it
            </PillButton>
          </div>
        </PageSheet>
      )}
      {r && sheet === "menu" && (
        <PageSheet title={r.name} onClose={() => setSheet("")}>
          <div className="flex flex-col">
            <SheetRow icon={PencilIcon} title="Edit" onClick={() => setSheet("edit")} />
            {r.state === "paused" ? (
              <SheetRow icon={PlayIcon} title="Resume" onClick={() => resume(r)} />
            ) : (
              <SheetRow icon={PauseIcon} title="Pause" onClick={() => pause(r)} />
            )}
            <SheetRow icon={Trash2Icon} title="Delete" danger onClick={() => setSheet("delete")} />
          </div>
        </PageSheet>
      )}
      {toast && <Toast>{toast}</Toast>}
    </>
  )

  const nFail = routines.filter((x) => x.state === "fail").length
  return (
    <PageFrame
      current="routines"
      bot={BOTS[0]}
      superAgent={superAgent}
      lines={{
        routines: nFail
          ? { line: `${nFail} failing`, tone: "danger" }
          : { line: "All fine", tone: "green" },
      }}
      foot={
        r ? undefined : (
          <RoutineAsk
            superAgent={superAgent}
            onForm={() => setSheet("new")}
            onAsk={(t) => {
              setRoutines([...routines, { ...fromAsk(t), id: `n${routines.length + 2}` }])
              setChip("all")
              say("Hermes is setting it up")
            }}
          />
        )
      }
      over={over}
    >
      {r ? (
        <RoutinePage
          routine={r}
          runs={runs(r)}
          next={nextFor(r)}
          skipped={skipped[r.id] ?? 0}
          superAgent={superAgent}
          onBack={() => setOpen(null)}
          onRunNow={() => (r.state === "running" ? say("It’s running now") : runNow(r))}
          onMenu={() => setSheet("menu")}
          onEdit={() => setSheet("edit")}
          onOpenRun={(i) => {
            setRunIdx(i)
            setSheet("run")
          }}
          onAskFix={() => askFix(r)}
          onSkip={() => skip(r)}
          onUnskip={() => {
            unskip(r.id)
            say(
              (skipped[r.id] ?? 0) > 1
                ? "The skipped runs are back on"
                : "The skipped run is back on",
            )
          }}
          onResume={() => resume(r)}
        />
      ) : (
        home
      )}
    </PageFrame>
  )
}

/** The box at the home's foot: say what and when in plain words, or open the form. Its words stay here. */
function RoutineAsk({
  superAgent,
  onAsk,
  onForm,
}: {
  superAgent: boolean
  onAsk: (t: string) => void
  onForm: () => void
}) {
  const device = useDevice()
  const phone = device === "phone"
  const [text, setText] = useState("")
  return (
    <AskBox
      label={
        phone
          ? "What, and when?"
          : superAgent
            ? "Which bot, what and when?"
            : "Every weekday at 8, sum up my unread mail"
      }
      value={text}
      onChange={setText}
      after={
        <PillButton size={38} onClick={onForm}>
          {phone ? "Form" : "Set it up yourself"}
        </PillButton>
      }
      onSend={() => {
        onAsk(text.trim())
        setText("")
      }}
    />
  )
}

function List<T>({
  name,
  dot,
  tone,
  rows,
  render,
}: {
  name: string
  dot: string
  tone?: Tone
  rows: T[]
  render: (row: T) => ReactNode
}) {
  if (!rows.length) return null
  return (
    <section aria-label={name} className="flex flex-col gap-1">
      <SectionHead name={name} dot={dot} tone={tone} count={rows.length} />
      <div className="flex flex-col divide-y divide-border">{rows.map(render)}</div>
    </section>
  )
}

function RoutinePage({
  routine: r,
  runs,
  next,
  skipped,
  superAgent,
  onBack,
  onRunNow,
  onMenu,
  onEdit,
  onOpenRun,
  onAskFix,
  onSkip,
  onUnskip,
  onResume,
}: {
  routine: Routine
  runs: ReturnType<typeof runsOf>
  next: number
  /** How many of its next runs you said to skip. */
  skipped: number
  superAgent: boolean
  onBack: () => void
  onRunNow: () => void
  onMenu: () => void
  onEdit: () => void
  onOpenRun: (i: number) => void
  onAskFix: () => void
  onSkip: () => void
  onUnskip: () => void
  onResume: () => void
}) {
  const device = useDevice()
  const phone = device === "phone"
  const bot = botById(r.who)
  const last = runs[runs.length - 1]
  const running = r.state === "running"
  const paused = r.state === "paused"
  const failing = r.state === "fail"
  const streak = r.streak ?? 0
  const days: { label: string; rows: { i: number; clock: string; ok: boolean; dur: number }[] }[] =
    []
  runs
    .slice(-6)
    .reverse()
    .forEach((run) => {
      const label = dayOf(run.t)
      let g = days.find((d) => d.label === label)
      if (!g) {
        g = { label, rows: [] }
        days.push(g)
      }
      g.rows.push({
        i: runs.indexOf(run),
        clock: run.now ? "Just now" : clockOf(run.t),
        ok: run.ok,
        dur: run.dur,
      })
    })

  return (
    <div className="flex flex-col">
      <header className={cn("flex items-center gap-3", phone ? "px-3 py-2" : "px-7 pt-5 pb-2")}>
        <BackButton to="Routines" wide={!phone} onClick={onBack} />
        <CoinFace coin={superAgent ? bot : BOTS[0]} size={phone ? 32 : 36} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg font-semibold">{r.name}</span>
          <span className="block truncate text-sm text-muted-foreground">
            {superAgent ? `${bot.name} · ` : ""}
            {r.words}
          </span>
        </span>
        <PillButton
          size={38}
          dark={!running}
          className={running ? cn(GREEN_SOFT, GREEN_TEXT) : undefined}
          label={running ? "Running now" : `Run ${r.name} now`}
          onClick={onRunNow}
        >
          {running ? "Running" : "Run now"}
        </PillButton>
        <button
          type="button"
          aria-label="More"
          onClick={onMenu}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-muted hover:bg-accent"
        >
          <EllipsisIcon aria-hidden className="size-5" />
        </button>
      </header>
      <div
        className={cn(
          "grid gap-5",
          phone ? "grid-cols-1 p-4" : "px-7 py-5",
          device === "tablet"
            ? "grid-cols-[1fr_300px]"
            : device === "desktop"
              ? "grid-cols-[1fr_360px]"
              : "",
        )}
      >
        <div className="flex min-w-0 flex-col gap-5">
          {failing && (
            <section className="flex flex-col gap-3 rounded-3xl bg-destructive/6 p-4 ring-[1.5px] ring-destructive/35">
              <span className="font-semibold text-destructive-ink">
                {streak > 1 ? `Failed ${streak} times in a row` : "Last run failed"}
              </span>
              <span className="text-sm text-muted-foreground">Last error from the host</span>
              <p className="rounded-2xl bg-background px-3 py-2.5 font-mono text-[13px] text-destructive-ink">
                {r.error}
              </p>
              <span className="flex flex-wrap gap-2">
                <PillButton size={38} dark onClick={onAskFix}>
                  Ask {bot.name} to fix it
                </PillButton>
                <PillButton size={38} onClick={onRunNow}>
                  Run again
                </PillButton>
              </span>
            </section>
          )}
          {running && (
            <p className={cn("flex items-center gap-2 text-sm font-medium", GREEN_TEXT)}>
              <WorkSpinner />
              Its answer lands in {bot.name}’s chats when it’s done
            </p>
          )}
          <section
            aria-label="Last time"
            className="flex flex-col gap-2.5 rounded-3xl bg-card p-5 ring-1 ring-border"
          >
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              <span
                aria-hidden
                className={cn(
                  "size-2 rounded-full",
                  !last ? "bg-muted-foreground/30" : last.ok ? GREEN_FILL : "bg-destructive",
                )}
              />
              {last
                ? `Last time · ${last.now ? "just now" : `${dayOf(last.t)} at ${clockOf(last.t)}`} · ${last.ok ? "Succeeded" : "Failed"}`
                : "It hasn’t run yet"}
            </span>
            <p className={cn("leading-relaxed", phone ? "text-[17px]" : "text-[19px]")}>
              {!last
                ? `Its first run is ${dayLow(next)} at ${clockOf(next)}. What it says will show here.`
                : last.ok
                  ? r.said
                  : `This run stopped with an error before ${bot.name} could finish. The last good run said: “${r.said}”`}
            </p>
            {last && (
              <PillButton className="self-start" onClick={() => onOpenRun(runs.length - 1)}>
                Open this run
              </PillButton>
            )}
          </section>
          {runs.length > 0 && (
            <section aria-label="Runs" className="flex flex-col gap-3">
              <SectionHead name="Runs" dot="bg-foreground/60" />
              <span className="text-xs text-muted-foreground">{runsLine(runs)}</span>
              <RunStrip
                runs={stripOf(runs, 24)}
                label={runsLine(runs)}
                height={24}
                onPick={onOpenRun}
              />
              {days.map((d) => (
                <div key={d.label} className="flex flex-col">
                  <span className="text-xs font-semibold text-muted-foreground">{d.label}</span>
                  {d.rows.map((row) => (
                    <button
                      key={row.i}
                      type="button"
                      onClick={() => onOpenRun(row.i)}
                      className="flex h-11 items-center gap-3 rounded-xl px-1 text-left text-sm hover:bg-accent"
                    >
                      <span
                        aria-hidden
                        className={cn(
                          "size-2 rounded-full",
                          row.ok ? GREEN_FILL : "bg-destructive",
                        )}
                      />
                      <span className="w-16 font-medium tabular-nums">{row.clock}</span>
                      <span className={cn("flex-1", !row.ok && "text-destructive-ink")}>
                        {row.ok ? "Succeeded" : "Failed"}
                      </span>
                      <span className="text-muted-foreground tabular-nums">{row.dur}s</span>
                    </button>
                  ))}
                </div>
              ))}
            </section>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <section
            aria-label="Next run"
            className={cn(
              "flex flex-col gap-1.5 rounded-3xl p-5",
              paused ? "bg-muted" : "bg-primary/6 dark:bg-success/8",
            )}
          >
            <span
              className={cn("text-sm font-semibold", paused ? "text-muted-foreground" : GREEN_TEXT)}
            >
              {paused
                ? "Paused"
                : skipped > 1
                  ? "Next run, after the ones you skipped"
                  : skipped
                    ? "Next run, after the one you skipped"
                    : "Next run"}
            </span>
            {!paused && (
              <span className="text-[44px] leading-none font-semibold tabular-nums">
                {clockOf(next)}
              </span>
            )}
            <span className="text-sm text-muted-foreground">
              {paused ? "It won’t run until you resume it" : `${dayOf(next)} · ${inWords(next)}`}
            </span>
            <span className="mt-2">
              {paused ? (
                <PillButton dark size={38} onClick={onResume}>
                  Resume
                </PillButton>
              ) : skipped > 0 ? (
                <PillButton size={38} className="bg-background" onClick={onUnskip}>
                  Undo the skip
                </PillButton>
              ) : (
                <PillButton size={38} className="bg-background" onClick={onSkip}>
                  Skip the next run
                </PillButton>
              )}
            </span>
          </section>
          <section aria-label="What it does" className="flex flex-col gap-2">
            <span className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold">What it does</h2>
              <PillButton onClick={onEdit}>Edit</PillButton>
            </span>
            <p className="rounded-2xl bg-muted px-4 py-3 text-sm leading-relaxed">{r.prompt}</p>
            <div className="flex flex-col divide-y divide-border">
              <RoutineFact name="When" value={r.words} note={`By ${bot.name}’s host clock`} />
              <RoutineFact
                name="Where the answer lands"
                value={r.deliver === "none" ? "Nowhere" : `${bot.name}’s chats`}
                note={
                  r.deliver === "none"
                    ? "The answer stays in its run history"
                    : `Each run adds a chat to ${bot.name}’s list`
                }
              />
              <RoutineFact
                name="Skills it may use"
                value={r.skills.length ? `${r.skills.length} of ${bot.name}’s skills` : "None"}
              />
            </div>
            {r.skills.length > 0 && (
              <span className="flex flex-wrap gap-1.5">
                {r.skills.map((s) => (
                  <span key={s} className="rounded-full bg-muted px-2.5 py-1 font-mono text-xs">
                    {s}
                  </span>
                ))}
              </span>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}

/** One run, read back: what it was asked, the tools it used, and what it said or the error. */
function RunSheet({
  routine: r,
  runs,
  idx,
  onClose,
}: {
  routine: Routine
  runs: ReturnType<typeof runsOf>
  idx: number
  onClose: () => void
}) {
  const run = runs[Math.max(0, Math.min(idx, runs.length - 1))]
  return (
    <PageSheet
      title={r.name}
      sub={
        run
          ? `${run.now ? "Just now" : `${dayOf(run.t)} at ${clockOf(run.t)}`} · ${run.ok ? "Succeeded" : "Failed"}`
          : undefined
      }
      onClose={onClose}
    >
      <p className="max-w-[90%] self-end rounded-[22px] bg-muted px-4 py-2.5 text-sm">{r.prompt}</p>
      {r.tools.length > 0 && (
        <div className="flex flex-col">
          {r.tools.map((t, i) => (
            <ToolLine
              key={t.verb + t.what}
              tool={t}
              failed={run && !run.ok && i === r.tools.length - 1}
            />
          ))}
        </div>
      )}
      {run && run.ok && <p className="leading-relaxed">{r.said}</p>}
      {run && !run.ok && (
        <p className="rounded-2xl bg-destructive/8 px-3 py-2.5 font-mono text-[13px] text-destructive-ink">
          {r.error ?? "The run stopped with an error."}
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        A run can’t be continued. To follow up, ask {botById(r.who).name} in a chat.
      </p>
    </PageSheet>
  )
}

/** Today's routine form: name, what it does, when, where the answer lands and its skills. */
function FormSheet({
  editing,
  bot,
  superAgent,
  initial,
  onClose,
  onSave,
}: {
  editing: boolean
  bot: string
  superAgent: boolean
  /** What the form opens with; its words then stay in the form until you save. */
  initial: Form
  onClose: () => void
  onSave: (f: Form) => void
}) {
  const [f, setF] = useState(initial)
  const set = (more: Partial<Form>) => setF({ ...f, ...more })
  const can = f.name.trim() && f.prompt.trim()
  return (
    <PageSheet
      title={editing ? "Edit routine" : "New routine"}
      sub={!editing && superAgent ? "Made on Hermes" : undefined}
      onClose={onClose}
    >
      <SheetField label="Name">
        <input
          className={INPUT}
          value={f.name}
          maxLength={200}
          onChange={(e) => set({ name: e.target.value })}
        />
      </SheetField>
      <label className="flex flex-col gap-1.5">
        <span className="flex justify-between text-sm font-medium">
          What it does
          <span className="font-normal text-muted-foreground tabular-nums">
            {f.prompt.length} / 5000
          </span>
        </span>
        <textarea
          rows={4}
          maxLength={5000}
          value={f.prompt}
          onChange={(e) => set({ prompt: e.target.value })}
          className="w-full rounded-2xl bg-muted px-4 py-3 text-base ring-1 ring-transparent outline-none focus:ring-ring"
        />
      </label>
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">When</span>
        <FilterChips
          label="When"
          value={f.preset}
          onChange={(p) => set({ preset: p, at: PRESET_DEFAULT[p] })}
          items={(Object.keys(PRESETS) as Preset[]).map((k) => ({ key: k, name: PRESETS[k] }))}
          className="flex-wrap"
        />
        <SheetField label={PRESET_FIELD[f.preset]}>
          <input
            className={cn(INPUT, f.preset === "custom" && "font-mono")}
            value={f.at}
            onChange={(e) => set({ at: e.target.value })}
          />
        </SheetField>
        <span className="text-sm text-muted-foreground">
          {presetWords(f.preset, f.at)}, by {bot}’s host clock
        </span>
      </div>
      <div role="radiogroup" aria-label="Where the answer lands" className="flex flex-col gap-2">
        <span className="text-sm font-medium">Where the answer lands</span>
        {(
          [
            ["chats", `${bot}’s chats`, `Each run adds a chat to ${bot}’s list`],
            ["none", "Nowhere", "The answer stays in its run history"],
          ] as const
        ).map(([k, t, sub]) => {
          const on = f.deliver === k
          return (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => set({ deliver: k })}
              className={cn(
                "flex items-start gap-3 rounded-2xl p-3 text-left",
                on ? "bg-muted ring-[1.5px] ring-foreground" : "ring-1 ring-border",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "mt-0.5 size-[18px] shrink-0 rounded-full ring-foreground",
                  on ? "ring-[5px]" : "ring-[1.5px] ring-muted-foreground",
                )}
              />
              <span>
                <span className="block text-sm font-semibold">{t}</span>
                <span className="block text-sm text-muted-foreground">{sub}</span>
              </span>
            </button>
          )
        })}
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">Skills it may use</span>
        <span className="flex flex-wrap gap-2">
          {SKILLS.map((s) => {
            const on = f.skills.includes(s)
            return (
              <button
                key={s}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  set({ skills: on ? f.skills.filter((x) => x !== s) : [...f.skills, s] })
                }
                className={cn(
                  "h-9 rounded-full px-3 font-mono text-xs",
                  on ? cn(GREEN_SOFT, GREEN_TEXT) : "bg-muted text-foreground/75",
                )}
              >
                {s}
              </button>
            )
          })}
        </span>
      </div>
      <PillButton wide dark disabled={!can} onClick={() => onSave(f)}>
        {editing ? "Save" : "Make the routine"}
      </PillButton>
    </PageSheet>
  )
}
