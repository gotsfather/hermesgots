/**
 * Meetings, as the board draws it. The home opens on one big Record card, then what is still being
 * written up, then every open to-do from every meeting in one list, then the meetings by week, each
 * card showing its topic strip and what came out of it. A meeting's page leads with its summary and
 * how it went, with each decision, to-do and open question pinned to the second it was said, and asks
 * about it in a box at its foot. Recording takes the whole screen.
 */
import {
  ArrowUpIcon,
  AudioLinesIcon,
  CheckIcon,
  CopyIcon,
  DiamondIcon,
  EllipsisIcon,
  FileTextIcon,
  FlagIcon,
  LoaderCircleIcon,
  MailIcon,
  PauseIcon,
  PlayIcon,
  SquareIcon,
  SquareTerminalIcon,
  Trash2Icon,
  type LucideIcon,
} from "lucide-react"
import { useEffect, useRef, useState, type ReactNode } from "react"

import { cn } from "@/lib/utils"
import { BOTS, THREE, botById } from "./bots"
import { CoinFace } from "./coin-face"
import {
  BackButton,
  BackstageSheet,
  BackstageShell,
  HomeTitle,
  PhoneTop,
  PillButton,
  SectionHead,
} from "./backstage"
import type { Device } from "./device-frame"
import {
  HowItWent,
  MeetingCard,
  MomentSection,
  RecordCard,
  Tally,
  TodoRow,
  WorkCard,
  type Step,
} from "./meeting-parts"
import {
  AUDIO,
  KIND,
  KIND_ORDER,
  MEETINGS_SEED,
  OTHERS_MEETINGS,
  PROJ,
  SRC,
  WORK_SEED,
  lenWords,
  stamp,
  topicAt,
  writtenUp,
  type Meeting,
  type Moment,
  type Project,
  type Work,
} from "./meetings-data"
import { Toast } from "./phone-hub"
import { FilterChips, GREEN_TEXT, LeadLine } from "./work-marks"

export type MeetingsStart =
  | "home"
  | "meeting"
  | "topic"
  | "ask"
  | "transcript"
  | "recording"
  | "ending"
  | "working"
  | "failed"
  | "upload"
  | "empty"
  | "super"

const PAGE: Partial<Record<MeetingsStart, string>> = {
  meeting: "m1",
  topic: "m1",
  ask: "m1",
  transcript: "m1",
  working: "w1",
  failed: "w2",
}

type Sheet =
  | ""
  | "topic"
  | "ask"
  | "transcript"
  | "upload"
  | "end"
  | "delete"
  | "discard"
  | "menu"
  | "project"
  | "bots"

const SHEET: Partial<Record<MeetingsStart, Sheet>> = {
  topic: "topic",
  ask: "ask",
  transcript: "transcript",
  upload: "upload",
  ending: "end",
}

type Chip = "all" | "gots" | "home" | "none"

const CHIPS: { key: Chip; name: string }[] = [
  { key: "all", name: "All" },
  { key: "gots", name: "Gots app" },
  { key: "home", name: "Home server" },
  { key: "none", name: "No project" },
]

const GROUPS: [Meeting["grp"], string][] = [
  ["week", "This week"],
  ["last", "Last week"],
  ["earlier", "Earlier"],
]

type Said = { q: string } | { thinking: true } | { a: string }

type AskKey = "follow" | "decide" | "open"

const ASKS: { key: AskKey; t: string; icon: LucideIcon }[] = [
  { key: "follow", t: "Write the follow-up", icon: MailIcon },
  { key: "decide", t: "What did we decide?", icon: DiamondIcon },
  { key: "open", t: "What’s still open?", icon: FlagIcon },
]

/** An answer from one meeting's notes, with the seconds it rests on. */
function answer(x: Meeting, key: string): { t: string; at: number[] } {
  const items = (k: Moment["k"]) => x.mom.filter((m) => m.k === k)
  if (key === "decide") {
    const d = items("decision")
    if (!d.length) return { t: "Nothing was clearly decided in this meeting.", at: [] }
    return {
      t:
        d.length === 1
          ? `One thing was decided: ${d[0].t}`
          : `${d.length} things were decided:\n${d.map((m) => `• ${m.t}`).join("\n")}`,
      at: d.map((m) => m.at),
    }
  }
  if (key === "open") {
    const o = items("open")
    if (!o.length) return { t: "Nothing was left open.", at: [] }
    return {
      t: `Still open: ${o.map((m) => m.t.replace(/\.$/, "")).join("; ")}. Nobody settled it before the meeting ended.`,
      at: o.map((m) => m.at),
    }
  }
  if (key === "follow") {
    const d = items("decision")
    const td = items("todo")
    const agreed = d.length ? d.map((m) => `• ${m.t}`).join("\n") : "• Nothing final yet"
    const next = td.length
      ? `\n\nNext:\n${td.map((m) => `• ${m.t.replace(/\.$/, "")}${m.owner ? ` (${m.owner})` : ""}`).join("\n")}`
      : ""
    return {
      t: `Here’s a follow-up you could send:\n\nThanks for today. Here’s what we agreed:\n${agreed}${next}`,
      at: [...d, ...td].map((m) => m.at),
    }
  }
  const q = key.toLowerCase()
  const tp =
    x.topics.find((z) =>
      z.t
        .toLowerCase()
        .split(/\W+/)
        .some((w) => w.length > 3 && q.includes(w)),
    ) ?? x.topics[0]
  return { t: `It came up in “${tp.t}”: ${tp.summary}`, at: [tp.lines[tp.lines.length - 1][0]] }
}

const inChip = (chip: Chip, proj: Project) =>
  chip === "all" || chip === proj || (chip === "none" && !proj)

/** A meeting's steps on its card: three for a recording, two for a transcript. */
function stepsOf(w: Work): Step[] {
  if (w.stage === "device") return []
  const audio = w.src !== "text"
  const names = audio ? ["Upload", "Transcribe", "Write"] : ["Transcript", "Write"]
  const at = w.stage === "upload" ? 0 : w.stage === "transcribe" ? 1 : audio ? 2 : 1
  return names.map((t, i) => {
    const now = i === at
    const done = i < at
    const fill = done
      ? 1
      : !now
        ? 0
        : w.stage === "transcribe"
          ? (w.part ?? 0) / (w.parts ?? 1)
          : w.stage === "upload"
            ? 0.55
            : 0.35
    return { t, fill, now, done }
  })
}

export function MeetingsScreen({
  start = "home",
  device = "desktop",
}: {
  start?: MeetingsStart
  device?: Device
}) {
  const phone = device === "phone"
  const wide = !phone
  const superAgent = start === "super"
  const [empty, setEmpty] = useState(start === "empty")
  const [meetings, setMeetings] = useState<Meeting[]>(() =>
    start === "empty" ? [] : [...(superAgent ? OTHERS_MEETINGS : []), ...MEETINGS_SEED],
  )
  const [work, setWork] = useState<Work[]>(() => (start === "empty" ? [] : WORK_SEED))
  // Only what you add or try again moves on its own here; the seeded ones hold still for the board.
  const [moving, setMoving] = useState<string[]>([])
  const [open, setOpen] = useState<string | null>(PAGE[start] ?? null)
  const [sheet, setSheet] = useState<Sheet>(SHEET[start] ?? "")
  const [topic, setTopic] = useState(1)
  const [focus, setFocus] = useState(760)
  const [rec, setRec] = useState<{ sec: number; paused: boolean } | null>(
    start === "recording" || start === "ending" ? { sec: 754, paused: start === "ending" } : null,
  )
  const [recProj, setRecProj] = useState<Project>("gots")
  const [recWho, setRecWho] = useState("hermes")
  const [done, setDone] = useState<string[]>([])
  const [talk, setTalk] = useState((): Record<string, Said[]> => {
    const asked: Said[] = [{ q: "What did we decide?" }, { a: "decide" }]
    return start === "ask" ? { m1: asked } : {}
  })
  const [askText, setAskText] = useState("")
  const [chip, setChip] = useState<Chip>("all")
  const [discard, setDiscard] = useState<string | null>(null)
  const [toast, setToast] = useState("")
  const count = useRef(0)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(""), 2600)
    return () => clearTimeout(t)
  }, [toast])

  const live = !!rec && !rec.paused && !sheet
  useEffect(() => {
    if (!live) return
    const t = setInterval(() => setRec((r) => (r ? { ...r, sec: r.sec + 1 } : r)), 1000)
    return () => clearInterval(t)
  }, [live])

  // Walks each moving meeting through the host's steps, then files it as written up.
  useEffect(() => {
    const timers = moving.map((id) => {
      const w = work.find((x) => x.id === id)
      if (!w || w.failed || w.stage === "device") return undefined
      const ms = w.stage === "upload" ? 1400 : w.stage === "transcribe" ? 900 : 1600
      return setTimeout(() => {
        if (w.stage === "upload") {
          setWork((all) =>
            all.map((x) =>
              x.id === id ? { ...x, stage: x.src === "text" ? "write" : "transcribe", part: 1 } : x,
            ),
          )
        } else if (w.stage === "transcribe" && (w.part ?? 0) < (w.parts ?? 1)) {
          setWork((all) => all.map((x) => (x.id === id ? { ...x, part: (x.part ?? 0) + 1 } : x)))
        } else if (w.stage === "transcribe") {
          setWork((all) => all.map((x) => (x.id === id ? { ...x, stage: "write" } : x)))
        } else {
          const made = writtenUp(w)
          setWork((all) => all.filter((x) => x.id !== id))
          setMoving((all) => all.filter((x) => x !== id))
          setMeetings((all) => [made, ...all])
          setOpen((o) => (o === id ? made.id : o))
          setToast(`Notes ready: ${w.t}`)
        }
      }, ms)
    })
    return () => timers.forEach((t) => t && clearTimeout(t))
  }, [moving, work])

  const say = setToast
  const botName = (id: string) => botById(id).name
  const who = (x: { who: string }) => (superAgent ? `${botName(x.who)} · ` : "")
  const metaOf = (x: { who: string; len: number; proj: Project }, when: string) =>
    `${who(x)}${when} · ${lenWords(x.len)}${x.proj ? ` · ${PROJ[x.proj]}` : ""}`
  const recBot = botById(recWho)
  const canHear = AUDIO[recWho] ?? true

  const addWork = (w: Omit<Work, "id" | "stage" | "part" | "at"> & { at?: string }) => {
    count.current += 1
    const id = `x${count.current}`
    setWork((all) => [{ id, stage: "upload", part: 0, at: "Just now", ...w }, ...all])
    setMoving((all) => [...all, id])
    setEmpty(false)
    setChip("all")
    return id
  }
  const tryAgain = (w: Work) => {
    setWork((all) => all.map((x) => (x.id === w.id ? { ...x, failed: false } : x)))
    setMoving((all) => [...all, w.id])
    say(`Trying again. The ${(w.part ?? 1) - 1} parts already transcribed are kept.`)
  }
  const startSession = (x: Meeting, m: Moment) =>
    say(`Opens a new Code session in ${PROJ[x.proj]}, with “${m.t}” as a draft for you to send`)
  const goStamp = (id: string, at: number) => {
    const x = meetings.find((m) => m.id === id)
    if (!x) return
    setOpen(id)
    setTopic(topicAt(x, at))
    setFocus(at)
    setSheet("topic")
  }
  const startRec = () => {
    if (!canHear) {
      say(`${recBot.name} can’t transcribe audio. Upload a transcript instead.`)
      return
    }
    setRec({ sec: 0, paused: false })
    setSheet("")
  }
  const endRec = () => {
    const sec = rec?.sec ?? 0
    setRec(null)
    setSheet("")
    setOpen(null)
    addWork({
      t: "Meeting on Tuesday at 09:10",
      who: recWho,
      src: "rec",
      proj: recProj,
      len: Math.max(sec, 60),
      parts: Math.max(1, Math.ceil(sec / 300)),
    })
    say(`Sent to ${recBot.name}. You can close Gots; a push tells you when the notes are ready.`)
  }

  // home
  const shownMeetings = empty ? [] : meetings
  const todos = shownMeetings.flatMap((x) =>
    inChip(chip, x.proj)
      ? x.mom
          .map((m, i) => ({ x, m, key: `${x.id}:${i}` }))
          .filter(({ m, key }) => m.k === "todo" && !done.includes(key))
      : [],
  )
  const workShown = work.filter((w) => inChip(chip, w.proj))
  const nWork = work.filter((w) => w.stage !== "device" && !w.failed).length
  const nFail = work.filter((w) => w.failed).length
  const nTodo = todos.length
  const lead: { t: string; tone?: "info" | "green" | "danger" }[] = []
  if (empty && !work.length) lead.push({ t: "Nothing recorded yet." })
  else {
    if (nTodo) lead.push({ t: `${nTodo} to do`, tone: "info" }, { t: " from your meetings. " })
    if (nFail) lead.push({ t: `${nFail} stopped`, tone: "danger" }, { t: nWork ? ", " : ". " })
    if (nWork) lead.push({ t: `${nWork} being written up.`, tone: "green" })
    if (!lead.length) lead.push({ t: "All written up.", tone: "green" })
  }
  const visible = shownMeetings.filter((x) => inChip(chip, x.proj))
  const groups = GROUPS.map(([g, name]) => ({
    name,
    cards: visible.filter((x) => x.grp === g).sort((a, b) => Number(!!b.fresh) - Number(!!a.fresh)),
  })).filter((g) => g.cards.length)
  const tallyOf = (x: Meeting) =>
    x.mom.filter((m, i) => !(m.k === "todo" && done.includes(`${x.id}:${i}`)))

  const home = (
    <div className={cn("flex flex-col gap-6", phone ? "px-4 pb-6" : "px-7 pt-7 pb-8")}>
      {phone && <PhoneTop search="Search meetings" />}
      <HomeTitle device={device} title={superAgent ? "Everyone’s meetings" : "Meetings"}>
        <LeadLine parts={lead} />
      </HomeTitle>
      <RecordCard
        device={device}
        bot={recBot.name}
        project={PROJ[recProj]}
        line={
          canHear
            ? `${recBot.name} listens, then writes up what was decided, what’s to do and what’s left open, with the time each was said.`
            : `${recBot.name} can’t transcribe audio. Upload a transcript instead.`
        }
        onRecord={startRec}
        onUpload={() => setSheet("upload")}
        onBot={() => setSheet("bots")}
        onProject={() => setSheet("project")}
      />
      {workShown.length > 0 && (
        <section aria-label="In progress" className="flex flex-col gap-3">
          <SectionHead
            name="In progress"
            dot="bg-primary dark:bg-success"
            tone={GREEN_TEXT}
            count={workShown.length}
          />
          <div className={cn("grid gap-3", device === "desktop" ? "grid-cols-2" : "grid-cols-1")}>
            {workShown.map((w) => {
              const local = w.stage === "device"
              const state = local
                ? "On this device, not sent yet"
                : w.failed
                  ? "Stopped while transcribing"
                  : w.stage === "upload"
                    ? w.src === "text"
                      ? "Sending the transcript"
                      : "Uploading"
                    : w.stage === "transcribe"
                      ? `Transcribing · ${w.part} of ${w.parts}`
                      : `${botName(w.who)} is writing it up`
              return (
                <WorkCard
                  key={w.id}
                  title={w.t}
                  sub={metaOf(w, w.at)}
                  state={state}
                  steps={stepsOf(w)}
                  failed={w.failed}
                  local={local}
                  spin={!w.failed && !local}
                  act={local ? "Send" : w.failed ? "Try again" : undefined}
                  onAct={() => {
                    if (w.failed) tryAgain(w)
                    else if (local) {
                      setWork((all) => all.filter((x) => x.id !== w.id))
                      addWork({
                        t: "Meeting on Tuesday at 08:12",
                        who: w.who,
                        src: "rec",
                        proj: w.proj,
                        len: w.len,
                        parts: 3,
                        at: "Today at 08:12",
                      })
                      say(`Sent to ${botName(w.who)}. You’ll get a push when the notes are ready.`)
                    }
                  }}
                  onOpen={() => {
                    if (local) {
                      setDiscard(w.id)
                      setSheet("discard")
                    } else setOpen(w.id)
                  }}
                />
              )
            })}
          </div>
        </section>
      )}
      {todos.length > 0 && (
        <section aria-label="To do from your meetings" className="flex flex-col gap-1">
          <SectionHead
            name="To do from your meetings"
            dot="bg-info"
            tone="text-info"
            count={todos.length}
          />
          <div className="flex flex-col divide-y divide-border rounded-3xl bg-card px-2 ring-1 ring-border">
            {todos.slice(0, 5).map(({ x, m, key }) => (
              <TodoRow
                key={key}
                todo={m}
                from={(superAgent ? `${botName(x.who)} · ` : "") + x.t}
                canStart={!!x.proj}
                onTick={() => {
                  setDone((all) => [...all, key])
                  say(`Done: ${m.t}`)
                }}
                onOpen={() => goStamp(x.id, m.at)}
                onStart={() => startSession(x, m)}
              />
            ))}
          </div>
        </section>
      )}
      {!empty && <FilterChips label="Project" items={CHIPS} value={chip} onChange={setChip} />}
      {groups.map((g) => (
        <section key={g.name} aria-label={g.name} className="flex flex-col gap-3">
          <SectionHead name={g.name} dot="bg-foreground/70" count={g.cards.length} />
          <div className={cn("grid gap-3", device === "desktop" ? "grid-cols-2" : "grid-cols-1")}>
            {g.cards.map((x) => (
              <MeetingCard
                key={x.id}
                meta={metaOf(x, x.day)}
                title={x.t}
                summary={x.summary}
                topics={x.topics}
                moments={tallyOf(x)}
                fresh={x.fresh}
                onOpen={() => setOpen(x.id)}
              />
            ))}
          </div>
        </section>
      ))}
      {!groups.length && (
        <div className="mx-auto flex max-w-md flex-col items-center gap-3 pt-10 text-center">
          <h2 className="text-xl font-semibold">
            {empty ? "No meetings yet" : "No meetings in this project"}
          </h2>
          <p className="text-pretty text-muted-foreground">
            {empty
              ? `Record one here, or upload a recording or a transcript. ${superAgent ? "Everyone" : "Hermes"} writes up what was decided, what’s to do and what’s left open, with the time each was said.`
              : "Pick another project above, or record one here."}
          </p>
        </div>
      )}
    </div>
  )

  // one meeting, or one on its way
  const w = open ? work.find((z) => z.id === open) : undefined
  const x = open && !w ? (meetings.find((z) => z.id === open) ?? meetings[0]) : undefined
  const said = x ? (talk[x.id] ?? []) : []

  const ask = (text: string, key?: string) => {
    const t = text.trim()
    if (!x) return
    if (!t) {
      say("Ask something about this meeting")
      return
    }
    const id = x.id
    setTalk((all) => ({ ...all, [id]: [...(all[id] ?? []), { q: t }, { thinking: true }] }))
    setAskText("")
    setSheet("ask")
    timers.current.push(
      setTimeout(
        () =>
          setTalk((all) => ({
            ...all,
            [id]: [...(all[id] ?? []).filter((z) => !("thinking" in z)), { a: key ?? t }],
          })),
        1600,
      ),
    )
  }

  const deleteIt = () => {
    if (w) setWork((all) => all.filter((z) => z.id !== w.id))
    else if (x) setMeetings((all) => all.filter((z) => z.id !== x.id))
    const t = (w ?? x)?.t
    setSheet("")
    setOpen(null)
    say(`Deleted “${t}”`)
  }

  const page = w ? (
    <WorkPage
      device={device}
      work={w}
      meta={metaOf(w, w.at)}
      onBack={() => setOpen(null)}
      onMenu={() => setSheet("menu")}
      onTryAgain={() => tryAgain(w)}
    />
  ) : x ? (
    <div className="flex flex-col">
      <PageHead
        device={device}
        bot={x.who}
        title={x.t}
        meta={metaOf(x, x.day)}
        onBack={() => {
          setOpen(null)
          setSheet("")
        }}
        onCopy={() => say("Notes copied as Markdown")}
        onMenu={() => setSheet("menu")}
      />
      <div
        className={cn(
          "grid gap-5",
          phone ? "grid-cols-1 p-4" : "px-7 py-6",
          device === "tablet"
            ? "grid-cols-[1fr_300px]"
            : device === "desktop"
              ? "grid-cols-[1fr_340px]"
              : "",
        )}
      >
        <div className="flex min-w-0 flex-col gap-6">
          <section
            aria-label="Summary"
            className="flex flex-col gap-3 rounded-3xl bg-card p-5 ring-1 ring-border"
          >
            <span className="text-sm text-muted-foreground">
              {botName(x.who)} wrote this up · {SRC[x.src]}
            </span>
            <p className={cn("leading-relaxed", phone ? "text-lg" : "text-[21px]")}>{x.summary}</p>
            <Tally moments={tallyOf(x)} />
          </section>
          <section aria-label="How it went" className="flex flex-col gap-3">
            <span className="flex items-baseline gap-2">
              <h2 className="font-semibold">How it went</h2>
              <span className="text-[13px] text-muted-foreground">
                {lenWords(x.len)}, {x.topics.length} {x.topics.length === 1 ? "topic" : "topics"}
              </span>
            </span>
            <HowItWent
              len={x.len}
              topics={x.topics}
              moments={x.mom}
              wide={wide}
              onTopic={(i) => {
                setTopic(i)
                setFocus(x.topics[i].s)
                setSheet("topic")
              }}
              onMoment={(m) => goStamp(x.id, m.at)}
            />
          </section>
          {KIND_ORDER.map((k) => (
            <MomentSection
              key={k}
              kind={k}
              items={x.mom
                .map((m, i) => ({ m, i }))
                .filter(({ m, i }) => m.k === k && !(k === "todo" && done.includes(`${x.id}:${i}`)))
                .map(({ m }) => ({
                  m,
                  onOpen: () => goStamp(x.id, m.at),
                  extra:
                    k === "todo" && x.proj ? (
                      <PillButton
                        label={`Start a session: ${m.t}`}
                        onClick={() => startSession(x, m)}
                      >
                        <SquareTerminalIcon aria-hidden className="size-4" />
                        Start
                      </PillButton>
                    ) : undefined,
                }))}
            />
          ))}
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <section aria-label="Topics" className="flex flex-col gap-1">
            <h2 className="pb-1 font-semibold">Topics</h2>
            {x.topics.map((tp, i) => (
              <button
                key={tp.t}
                type="button"
                onClick={() => {
                  setTopic(i)
                  setFocus(tp.s)
                  setSheet("topic")
                }}
                className="flex gap-3 rounded-2xl p-2 text-left hover:bg-accent"
              >
                <span
                  aria-hidden
                  className={cn(
                    "w-1.5 shrink-0 rounded-full",
                    i % 2 ? "bg-primary/30 dark:bg-success/30" : "bg-primary/55 dark:bg-success/55",
                  )}
                />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="font-mono text-xs text-muted-foreground">
                    {stamp(tp.s)} – {stamp(tp.e)}
                  </span>
                  <span className="font-medium">{tp.t}</span>
                  <span className="text-sm text-muted-foreground">{tp.summary}</span>
                </span>
              </button>
            ))}
          </section>
          <section aria-label="Transcript" className="flex flex-col gap-2 rounded-3xl bg-muted p-4">
            <h2 className="font-semibold">Transcript</h2>
            <p className="text-sm text-foreground/70">
              Every line, with the time it was said. It doesn’t say who spoke.
            </p>
            <PillButton
              size={38}
              className="self-start bg-background"
              onClick={() => setSheet("transcript")}
            >
              Read the transcript
            </PillButton>
          </section>
        </div>
      </div>
    </div>
  ) : null

  const foot = x ? (
    <div className={cn("flex flex-col gap-2 pt-2", phone ? "px-3 pb-6" : "px-7 pb-[18px]")}>
      {!said.length && (
        <span className="mx-auto flex max-w-[720px] flex-wrap justify-center gap-2">
          {ASKS.map((a) => (
            <AskChip key={a.key} icon={a.icon} onClick={() => ask(a.t, a.key)}>
              {a.t}
            </AskChip>
          ))}
        </span>
      )}
      <AskField
        value={askText}
        onChange={setAskText}
        onSend={() => ask(askText)}
        placeholder="Ask about this meeting"
        after={
          said.length > 0 && sheet !== "ask" ? (
            <PillButton size={38} onClick={() => setSheet("ask")}>
              {Math.ceil(said.length / 2)} {said.length > 2 ? "answers" : "answer"}
            </PillButton>
          ) : undefined
        }
      />
    </div>
  ) : undefined

  const tp = x ? x.topics[Math.min(topic, x.topics.length - 1)] : undefined
  const over = (
    <>
      {rec && (
        <Recording
          device={device}
          bot={recWho}
          project={PROJ[recProj]}
          sec={rec.sec}
          paused={rec.paused}
          onPause={() => setRec({ ...rec, paused: !rec.paused })}
          onEnd={() => setSheet("end")}
        />
      )}
      {sheet === "topic" && x && tp && (
        <BackstageSheet
          device={device}
          title={tp.t}
          sub={`${stamp(tp.s)} – ${stamp(tp.e)} · ${x.t}`}
          onClose={() => setSheet("")}
        >
          <p className="leading-relaxed">{tp.summary}</p>
          {tp.quote && (
            <blockquote
              className={cn(
                "border-l-[3px] border-primary pl-3 text-lg italic dark:border-success",
              )}
            >
              “{tp.quote}”
            </blockquote>
          )}
          {x.mom.some((m) => m.at >= tp.s && m.at < tp.e) && (
            <span className="flex flex-col gap-1.5">
              {x.mom
                .filter((m) => m.at >= tp.s && m.at < tp.e)
                .map((m) => {
                  const Icon = KIND[m.k].icon
                  return (
                    <button
                      key={m.t + m.at}
                      type="button"
                      onClick={() => setFocus(m.at)}
                      className="flex min-h-11 items-center gap-2.5 rounded-2xl bg-muted px-3 text-left text-sm hover:bg-accent"
                    >
                      <span
                        aria-hidden
                        className={cn(
                          "inline-flex size-6 shrink-0 items-center justify-center rounded-full text-background",
                          KIND[m.k].fill,
                        )}
                      >
                        <Icon className="size-3.5" />
                      </span>
                      <span className="flex-1">{m.t}</span>
                      <span className="font-mono text-xs text-muted-foreground">{stamp(m.at)}</span>
                    </button>
                  )
                })}
            </span>
          )}
          <h3 className="text-sm font-semibold text-muted-foreground">What was said</h3>
          <div className="flex flex-col gap-0.5">
            {(() => {
              let lit = -1
              tp.lines.forEach(([at], i) => {
                if (at <= focus) lit = i
              })
              return tp.lines.map(([at, t], i) => (
                <span
                  key={at}
                  className={cn(
                    "flex gap-3 rounded-xl px-2 py-1.5",
                    i === lit && focus > tp.s && "bg-primary/12 dark:bg-success/15",
                  )}
                >
                  <span className="w-14 shrink-0 font-mono text-[13px] text-muted-foreground">
                    {stamp(at)}
                  </span>
                  <span>{t}</span>
                </span>
              ))
            })()}
          </div>
        </BackstageSheet>
      )}
      {sheet === "transcript" && x && (
        <BackstageSheet device={device} title="Transcript" sub={x.t} onClose={() => setSheet("")}>
          <p className="text-sm text-muted-foreground">
            The transcript doesn’t say who spoke. Tap a time to see its topic.
          </p>
          {x.topics.map((z, i) => (
            <div key={z.t} className="flex flex-col gap-0.5">
              <h3 className="text-sm font-semibold">{z.t}</h3>
              {z.lines.map(([at, t]) => (
                <button
                  key={at}
                  type="button"
                  onClick={() => {
                    setTopic(i)
                    setFocus(at)
                    setSheet("topic")
                  }}
                  className="flex min-h-11 gap-3 rounded-xl px-2 py-2 text-left hover:bg-accent"
                >
                  <span className="w-14 shrink-0 font-mono text-[13px] text-muted-foreground">
                    {stamp(at)}
                  </span>
                  <span>{t}</span>
                </button>
              ))}
            </div>
          ))}
        </BackstageSheet>
      )}
      {sheet === "ask" && x && (
        <BackstageSheet
          device={device}
          title="Ask about this meeting"
          sub={x.t}
          onClose={() => setSheet("")}
        >
          {said.map((z, i) =>
            "q" in z ? (
              <p key={i} className="max-w-[85%] self-end rounded-[22px] bg-muted px-4 py-2.5">
                {z.q}
              </p>
            ) : "thinking" in z ? (
              <span key={i} className="flex items-center gap-2 text-sm text-muted-foreground">
                <LoaderCircleIcon aria-hidden className="size-4 motion-safe:animate-spin" />
                Thinking…
              </span>
            ) : (
              (() => {
                const an = answer(x, z.a)
                return (
                  <div key={i} className="flex flex-col gap-2">
                    <p className="leading-relaxed whitespace-pre-line">{an.t}</p>
                    {an.at.length > 0 && (
                      <span className="flex flex-wrap gap-1.5">
                        {an.at.map((at) => (
                          <button
                            key={at}
                            type="button"
                            aria-label={`Go to ${stamp(at)}`}
                            onClick={() => goStamp(x.id, at)}
                            className="inline-flex h-11 items-center"
                          >
                            <span className="inline-flex h-7 items-center rounded-full bg-muted px-2.5 font-mono text-xs hover:bg-accent">
                              {stamp(at)}
                            </span>
                          </button>
                        ))}
                      </span>
                    )}
                  </div>
                )
              })()
            ),
          )}
          <p className="text-sm text-muted-foreground">
            Answers come from this meeting’s transcript only, with the times they rest on.
          </p>
          {said.length > 0 && !said.some((z) => "thinking" in z) && (
            <span className="flex flex-wrap gap-2">
              {ASKS.map((a) => (
                <AskChip key={a.key} onClick={() => ask(a.t, a.key)}>
                  {a.t}
                </AskChip>
              ))}
            </span>
          )}
          <AskField
            value={askText}
            onChange={setAskText}
            onSend={() => ask(askText)}
            placeholder="Ask something else"
          />
        </BackstageSheet>
      )}
      {sheet === "upload" && (
        <BackstageSheet
          device={device}
          title={`Upload to ${recBot.name}`}
          sub={`Project: ${PROJ[recProj]}`}
          onClose={() => setSheet("")}
        >
          <ChoiceRow
            icon={AudioLinesIcon}
            title="A recording"
            sub={
              canHear
                ? `${recBot.name} transcribes it, then writes it up.`
                : `${recBot.name} can’t transcribe audio, so this is off for it.`
            }
            kinds="Audio, or an MP4 or WebM video"
            onClick={() => {
              if (!canHear) {
                say(`${recBot.name} can’t transcribe audio`)
                return
              }
              setSheet("")
              addWork({
                t: "Design crit",
                who: recWho,
                src: "upload",
                proj: recProj,
                len: 1320,
                parts: 5,
              })
              say(`Uploading “design-crit.m4a” to ${recBot.name}`)
            }}
          />
          <ChoiceRow
            icon={FileTextIcon}
            title="A transcript"
            sub="Skips transcribing, so it’s written up sooner."
            kinds=".txt, .vtt, .srt or .md, up to 2 MB"
            onClick={() => {
              setSheet("")
              addWork({
                t: "Standup notes",
                who: recWho,
                src: "text",
                proj: recProj,
                len: 900,
                parts: 1,
              })
              say(`Sent “standup-notes.vtt” to ${recBot.name}`)
            }}
          />
          <p className="text-[13px] text-muted-foreground">
            You can close Gots once it’s sent. It’s written up on {recBot.name}’s server, and a push
            tells you when the notes are ready.
          </p>
        </BackstageSheet>
      )}
      {(sheet === "project" || sheet === "bots") && (
        <BackstageSheet
          device={device}
          title={sheet === "bots" ? "Who writes it up?" : "Which project?"}
          onClose={() => setSheet("")}
        >
          <div
            role="radiogroup"
            aria-label={sheet === "bots" ? "Bot" : "Project"}
            className="flex flex-col gap-2"
          >
            {(sheet === "bots"
              ? THREE.map((b) => ({
                  k: b.id,
                  t: b.name,
                  sub:
                    AUDIO[b.id] === false
                      ? "Takes transcripts only: its server can’t transcribe audio"
                      : b.host,
                  on: recWho === b.id,
                  go: () => setRecWho(b.id),
                }))
              : (["", "gots", "home"] as Project[]).map((p) => ({
                  k: p || "none",
                  t: PROJ[p],
                  sub: p === "gots" ? "To-dos can start Code sessions here" : "",
                  on: recProj === p,
                  go: () => setRecProj(p),
                }))
            ).map((o) => (
              <button
                key={o.k}
                type="button"
                role="radio"
                aria-checked={o.on}
                onClick={() => {
                  o.go()
                  setSheet("")
                }}
                className={cn(
                  "flex min-h-14 items-center gap-3 rounded-2xl p-3 text-left",
                  o.on ? "bg-muted ring-[1.5px] ring-foreground" : "ring-1 ring-border",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "size-[18px] shrink-0 rounded-full ring-foreground",
                    o.on ? "ring-[5px]" : "ring-[1.5px] ring-muted-foreground",
                  )}
                />
                <span>
                  <span className="block text-sm font-semibold">{o.t}</span>
                  {o.sub && <span className="block text-sm text-muted-foreground">{o.sub}</span>}
                </span>
              </button>
            ))}
          </div>
        </BackstageSheet>
      )}
      {sheet === "menu" && (w ?? x) && (
        <BackstageSheet device={device} title={(w ?? x)?.t ?? ""} onClose={() => setSheet("")}>
          <div className="flex flex-col">
            {x && (
              <MenuRow
                icon={CopyIcon}
                t="Copy notes"
                go={() => {
                  setSheet("")
                  say("Notes copied as Markdown")
                }}
              />
            )}
            <MenuRow icon={Trash2Icon} t="Delete" danger go={() => setSheet("delete")} />
          </div>
        </BackstageSheet>
      )}
      {sheet === "delete" && (
        <Confirm
          device={device}
          title="Delete this meeting?"
          line="Its transcript and everything written from it go too."
          yes="Delete"
          no="Keep it"
          danger
          onYes={deleteIt}
          onClose={() => setSheet("")}
        />
      )}
      {sheet === "end" && (
        <Confirm
          device={device}
          title="Stop recording?"
          line="Ending it writes the meeting up."
          yes="End meeting"
          no="Keep recording"
          onYes={endRec}
          onClose={() => setSheet("")}
        />
      )}
      {sheet === "discard" && (
        <Confirm
          device={device}
          title="Discard this recording?"
          line="It’s only on this device, so it’s gone for good."
          yes="Discard"
          no="Keep it"
          danger
          onYes={() => {
            setWork((all) => all.filter((z) => z.id !== discard))
            setSheet("")
            say("Discarded the unfinished recording")
          }}
          onClose={() => setSheet("")}
        />
      )}
      {toast && <Toast>{toast}</Toast>}
    </>
  )

  return (
    <BackstageShell
      device={device}
      place="meetings"
      placeLines={{ meetings: nTodo ? { line: `${nTodo} to do`, tone: "info" } : { line: "" } }}
      bot={BOTS[0]}
      superAgent={superAgent}
      foot={foot}
      over={over}
    >
      {page ?? home}
    </BackstageShell>
  )
}

/** A meeting page's header: back, the bot that wrote it up, its title and when, then Copy and More. */
function PageHead({
  device,
  bot,
  title,
  meta,
  onBack,
  onCopy,
  onMenu,
}: {
  device: Device
  bot: string
  title: string
  meta: string
  onBack: () => void
  onCopy?: () => void
  onMenu: () => void
}) {
  const phone = device === "phone"
  return (
    <header className={cn("flex items-center gap-3", phone ? "px-3 py-2" : "px-7 pt-5 pb-2")}>
      <BackButton to="Meetings" wide={!phone} onClick={onBack} />
      <CoinFace
        coin={botById(bot)}
        size={phone ? 32 : 40}
        label={`${botById(bot).name}’s profile`}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-lg font-semibold">{title}</span>
        <span className="block truncate text-sm text-muted-foreground">{meta}</span>
      </span>
      {onCopy && (
        <PillButton size={38} onClick={onCopy} label="Copy notes">
          <CopyIcon aria-hidden className="size-4" />
          {!phone && "Copy notes"}
        </PillButton>
      )}
      <button
        type="button"
        aria-label="Meeting options"
        onClick={onMenu}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-muted hover:bg-accent"
      >
        <EllipsisIcon aria-hidden className="size-5" />
      </button>
    </header>
  )
}

/** A meeting still on its way, opened: the host's steps as a stepper, and what stopped it if it did. */
function WorkPage({
  device,
  work: w,
  meta,
  onBack,
  onMenu,
  onTryAgain,
}: {
  device: Device
  work: Work
  meta: string
  onBack: () => void
  onMenu: () => void
  onTryAgain: () => void
}) {
  const phone = device === "phone"
  const bot = botById(w.who)
  const audio = w.src !== "text"
  const names = audio
    ? ["Upload", "Transcribe", "Write it up", "Ready"]
    : ["Transcript", "Write it up", "Ready"]
  const at = w.stage === "upload" ? 0 : w.stage === "transcribe" ? 1 : audio ? 2 : 1
  const big = w.failed
    ? "It stopped"
    : w.stage === "write"
      ? "Writing it up"
      : w.stage === "upload"
        ? "Uploading"
        : "Transcribing"
  const line = w.failed
    ? `While transcribing, on ${bot.name}’s server`
    : w.stage === "transcribe"
      ? `${w.part} of ${w.parts} parts done`
      : `${bot.name} is on it`
  return (
    <div className="flex flex-col">
      <PageHead
        device={device}
        bot={w.who}
        title={w.t}
        meta={meta}
        onBack={onBack}
        onMenu={onMenu}
      />
      <div className={cn("flex max-w-[640px] flex-col gap-3", phone ? "p-4" : "px-7 py-6")}>
        <section
          className={cn(
            "flex flex-col gap-5 rounded-3xl p-5",
            w.failed
              ? "bg-destructive/5 ring-[1.5px] ring-destructive/30"
              : "bg-primary/6 dark:bg-success/8",
          )}
        >
          <span className="flex items-center gap-3">
            <CoinFace coin={bot} size={56} state={w.failed ? "idle" : "busy"} />
            <span className="flex flex-col gap-0.5">
              <span
                className={cn(
                  "text-[22px] font-semibold tracking-tight",
                  w.failed && "text-destructive-ink",
                )}
              >
                {big}
              </span>
              <span className="text-foreground/70">{line}</span>
            </span>
          </span>
          <ol className="flex flex-col gap-3">
            {names.map((t, i) => {
              const done = i < at || (!audio && i === 0)
              const now = i === at && !done
              const sub =
                now && w.stage === "transcribe"
                  ? w.failed
                    ? `Stopped at part ${w.part} of ${w.parts}. Parts 1 to ${(w.part ?? 1) - 1} are kept.`
                    : `Part ${w.part} of ${w.parts}, five minutes each`
                  : now && w.stage === "write"
                    ? "Summary, decisions, to-dos, open questions and topics"
                    : now && w.stage === "upload"
                      ? `Sending it to ${bot.name}’s server`
                      : ""
              return (
                <li
                  key={t}
                  className="flex items-start gap-3"
                  aria-current={now ? "step" : undefined}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "inline-flex size-7 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold",
                      done
                        ? "bg-primary text-background dark:bg-success"
                        : now
                          ? w.failed
                            ? "bg-destructive text-background"
                            : "bg-foreground text-background"
                          : "bg-muted text-muted-foreground",
                    )}
                  >
                    {done ? <CheckIcon className="size-4" /> : i + 1}
                  </span>
                  <span className="flex flex-col gap-0.5 pt-0.5">
                    <span
                      className={cn(
                        now
                          ? "font-semibold"
                          : done
                            ? "text-foreground/75"
                            : "text-muted-foreground",
                        now && w.failed && "text-destructive-ink",
                      )}
                    >
                      {t}
                    </span>
                    {sub && (
                      <span
                        className={cn(
                          "text-sm",
                          w.failed ? "text-destructive-ink" : "text-muted-foreground",
                        )}
                      >
                        {sub}
                      </span>
                    )}
                  </span>
                </li>
              )
            })}
          </ol>
          {w.failed && w.error && (
            <p className="rounded-2xl bg-background px-3 py-2.5 font-mono text-[13px] text-destructive-ink">
              {w.error}
            </p>
          )}
          {w.failed && (
            <PillButton dark size={44} className="self-start" onClick={onTryAgain}>
              Try again
            </PillButton>
          )}
        </section>
        <p className="px-1.5 text-sm text-muted-foreground">
          {w.failed
            ? `The recording itself is safe on ${bot.name}’s server until it’s transcribed.`
            : "You can close Gots. It carries on with the app closed, and a push tells you when the notes are ready."}
        </p>
      </div>
    </div>
  )
}

/** Recording takes the whole frame: the bot's face breathing while it listens, the clock, Pause, End. */
function Recording({
  device,
  bot,
  project,
  sec,
  paused,
  onPause,
  onEnd,
}: {
  device: Device
  bot: string
  project: string
  sec: number
  paused: boolean
  onPause: () => void
  onEnd: () => void
}) {
  const phone = device === "phone"
  return (
    <div
      role="dialog"
      aria-label="Recording a meeting"
      className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-6 bg-foreground px-6 text-background"
    >
      <span className="inline-flex h-9 items-center gap-2 rounded-full bg-background/12 px-3.5 text-sm font-medium">
        <span
          aria-hidden
          className={cn(
            "size-2 rounded-full",
            paused ? "bg-background/50" : "bg-destructive motion-safe:animate-pulse",
          )}
        />
        {paused ? "Paused" : "Recording"}
        <span className="text-background/60">· {project}</span>
      </span>
      <CoinFace
        coin={botById(bot)}
        size={phone ? 160 : 200}
        state={paused ? "idle" : "busy"}
        className={cn(paused && "opacity-55")}
      />
      <span
        role="timer"
        aria-label="Time recorded"
        className={cn(
          "font-mono leading-none font-medium tabular-nums",
          phone ? "text-[64px]" : "text-[84px]",
        )}
      >
        {stamp(sec)}
      </span>
      <p className="max-w-[420px] text-center text-pretty text-background/70">
        Keep this screen open. Leaving it ends the recording, and what’s recorded so far stays on
        this device. Up to 3 hours.
      </p>
      <span className="flex gap-3">
        <button
          type="button"
          onClick={onPause}
          className="inline-flex h-14 items-center gap-2 rounded-full bg-background/12 px-6 font-semibold hover:bg-background/20"
        >
          {paused ? (
            <PlayIcon aria-hidden className="size-5 fill-current" />
          ) : (
            <PauseIcon aria-hidden className="size-5 fill-current" />
          )}
          {paused ? "Resume" : "Pause"}
        </button>
        <button
          type="button"
          onClick={onEnd}
          className="inline-flex h-14 items-center gap-2 rounded-full bg-destructive px-6 font-semibold text-background hover:bg-destructive/90"
        >
          <SquareIcon aria-hidden className="size-4 fill-current" />
          End meeting
        </button>
      </span>
    </div>
  )
}

function Confirm({
  device,
  title,
  line,
  yes,
  no,
  danger,
  onYes,
  onClose,
}: {
  device: Device
  title: string
  line: string
  yes: string
  no: string
  danger?: boolean
  onYes: () => void
  onClose: () => void
}) {
  return (
    <BackstageSheet device={device} title={title} onClose={onClose}>
      <p className="text-muted-foreground">{line}</p>
      <div className="flex gap-2">
        <PillButton size={44} dark={!danger} danger={danger} className="flex-1" onClick={onYes}>
          {yes}
        </PillButton>
        <PillButton size={44} className="flex-1" onClick={onClose}>
          {no}
        </PillButton>
      </div>
    </BackstageSheet>
  )
}

function ChoiceRow({
  icon: Icon,
  title,
  sub,
  kinds,
  onClick,
}: {
  icon: LucideIcon
  title: string
  sub: string
  kinds: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-start gap-3 rounded-2xl p-4 text-left ring-1 ring-border hover:bg-accent"
    >
      <span
        aria-hidden
        className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted"
      >
        <Icon className="size-5" />
      </span>
      <span className="flex flex-col gap-0.5">
        <span className="font-semibold">{title}</span>
        <span className="text-sm text-foreground/75">{sub}</span>
        <span className="text-sm text-muted-foreground">{kinds}</span>
      </span>
    </button>
  )
}

function MenuRow({
  icon: Icon,
  t,
  danger,
  go,
}: {
  icon: LucideIcon
  t: string
  danger?: boolean
  go: () => void
}) {
  return (
    <button
      type="button"
      onClick={go}
      className={cn(
        "flex h-12 items-center gap-3 rounded-xl px-2 text-left font-medium hover:bg-accent",
        danger && "text-destructive-ink",
      )}
    >
      <Icon aria-hidden className="size-[18px]" />
      {t}
    </button>
  )
}

function AskChip({
  icon: Icon,
  onClick,
  children,
}: {
  icon?: LucideIcon
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-11 items-center gap-1.5 rounded-full bg-muted px-3.5 text-sm font-medium hover:bg-accent"
    >
      {Icon && <Icon aria-hidden className="size-4" />}
      {children}
    </button>
  )
}

/** The ask field, at the page's foot and again in the ask sheet. */
function AskField({
  value,
  onChange,
  onSend,
  placeholder,
  after,
}: {
  value: string
  onChange: (v: string) => void
  onSend: () => void
  placeholder: string
  after?: ReactNode
}) {
  const typed = value.trim().length > 0
  return (
    <form
      className="mx-auto flex h-14 w-full max-w-[720px] items-center gap-1.5 rounded-[28px] bg-muted pr-2 pl-2 shadow-sm ring-1 ring-border"
      onSubmit={(e) => {
        e.preventDefault()
        onSend()
      }}
    >
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label="Ask about this meeting"
        className="min-w-0 flex-1 bg-transparent px-2 text-base outline-none placeholder:text-muted-foreground"
      />
      {after}
      <button
        type="submit"
        aria-label="Ask"
        className={cn(
          "inline-flex size-10 shrink-0 items-center justify-center rounded-full text-background",
          typed ? "bg-foreground" : "bg-muted-foreground/40",
        )}
      >
        <ArrowUpIcon aria-hidden className="size-5" />
      </button>
    </form>
  )
}
