/**
 * Research, as the board draws it. The home opens on one big ask box with the kinds of research as
 * chips, then what needs you (a brief or an outline you can approve right on its card, or a mission
 * that stopped), then what is being read, then the library, each card previewing its answer. A
 * mission's page leads with the answer in its kind's own shape, then the sections, every sentence
 * carrying the claim it came from; beside it sit the sources, Missed something? and the versions.
 */
import {
  ChartColumnIcon,
  CheckIcon,
  CircleHelpIcon,
  CopyIcon,
  EllipsisIcon,
  LinkIcon,
  LoaderCircleIcon,
  PlusIcon,
  RotateCcwIcon,
  SearchIcon,
  Share2Icon,
  Trash2Icon,
  XIcon,
  type LucideIcon,
} from "lucide-react"
import { useEffect, useRef, useState, type ReactNode } from "react"

import { cn } from "@/lib/utils"
import { BOTS, botById } from "./bots"
import { CoinFace } from "./coin-face"
import {
  BackButton,
  BackstageSheet,
  BackstageShell,
  ConfirmSheet,
  HomeTitle,
  INPUT,
  PhoneTop,
  PillButton,
  SectionHead,
  SheetField,
} from "./backstage"
import type { Device } from "./device-frame"
import { Toast } from "./phone-hub"
import { SheetRow } from "./sheets"
import {
  AskCard,
  ClaimChip,
  KindPill,
  LibraryCard,
  NeedCard,
  ScoreTable,
  SideCard,
  VerdictPill,
  WorkCard,
  type ResearchAct,
} from "./research-parts"
import {
  DAYS,
  KINDS,
  KIND_ORDER,
  LINKS,
  MISSED,
  MISSED_DEFAULT,
  MISSED_ROOM,
  MISSIONS,
  MODELS,
  OTHERS_MISSIONS,
  SOURCE_KINDS,
  STAGES,
  VISIT_KINDS,
  WORKING,
  contentOf,
  decision,
  feedOf,
  isNeed,
  meterOf,
  previewOf,
  sourceKind,
  stageAt,
  stageHead,
  stageFill,
  type Content,
  type Kind,
  type Mission,
  type ShareLink,
} from "./research-data"
import { FilterChips, GREEN_TEXT, LeadLine, StageList } from "./work-marks"

export type ResearchStart =
  | "home"
  | "brief"
  | "scope"
  | "reading"
  | "guide"
  | "quiz"
  | "compare"
  | "verify"
  | "visit"
  | "review"
  | "claim"
  | "share"
  | "missed"
  | "failed"
  | "empty"
  | "super"

/** The mission each moment opens on. */
const OPEN: Partial<Record<ResearchStart, string>> = {
  brief: "n1",
  scope: "n2",
  reading: "k1",
  guide: "r1",
  quiz: "r1",
  compare: "r2",
  verify: "r3",
  visit: "r4",
  review: "r5",
  claim: "r1",
  share: "r3",
  missed: "r1",
  failed: "f1",
}

type Sheet =
  | ""
  | "claim"
  | "share"
  | "missed"
  | "models"
  | "stats"
  | "sources"
  | "menu"
  | "delete"
  | "unlink"

const CHIPS: { key: "all" | Kind; name: string }[] = [
  { key: "all", name: "All" },
  ...KIND_ORDER.map((k) => ({ key: k, name: KINDS[k].short })),
]

/** One step of a mission through the host's stages, and how long until the next. */
function step(m: Mission): { next: Mission; wait?: number; say?: string } {
  if (m.stage === "drafting")
    return { next: { ...m, stage: "brief" }, say: `Brief to review: ${m.title}` }
  if (m.stage === "outlining")
    return { next: { ...m, stage: "scope" }, say: `Outline to review: ${m.title}` }
  if (m.stage === "reading" && (m.src ?? 0) < (m.srcMax ?? 0))
    return { next: { ...m, src: (m.src ?? 0) + 3, claims: (m.claims ?? 0) + 8 }, wait: 700 }
  if (m.stage === "reading")
    return {
      next: { ...m, stage: "writing", part: 1, parts: m.kind === "learn" ? 4 : 5 },
      wait: 800,
    }
  if (m.stage === "writing" && (m.part ?? 0) < (m.parts ?? 0))
    return { next: { ...m, part: (m.part ?? 0) + 1 }, wait: 700 }
  if (m.stage === "writing") return { next: { ...m, stage: "reviewing" }, wait: 1100 }
  if (m.stage === "reviewing")
    return {
      next: { ...m, stage: "done", at: "Today", group: "week", fresh: true },
      say: `Mission ready: ${m.title}`,
    }
  return { next: m }
}

export function ResearchScreen({
  start = "home",
  device = "desktop",
}: {
  start?: ResearchStart
  device?: Device
}) {
  const phone = device === "phone"
  const wide = !phone
  const superAgent = start === "super"
  const [missions, setMissions] = useState<Mission[]>(() =>
    start === "empty"
      ? []
      : superAgent
        ? [...MISSIONS.slice(0, 5), ...OTHERS_MISSIONS, ...MISSIONS.slice(5)]
        : MISSIONS,
  )
  const [open, setOpen] = useState<string | null>(OPEN[start] ?? null)
  const [sheet, setSheet] = useState<Sheet>(
    start === "claim" || start === "share" || start === "missed" ? start : "",
  )
  const [claimId, setClaimId] = useState("c4")
  const [tab, setTab] = useState(start === "quiz" ? "Quiz" : "")
  const [quizMade, setQuizMade] = useState<Record<string, boolean>>({ r1: start === "quiz" })
  const [making, setMaking] = useState("")
  const [picked, setPicked] = useState<Record<string, number>>({})
  const [kind, setKind] = useState<Kind>("learn")
  const [ask, setAsk] = useState("")
  const [chip, setChip] = useState<"all" | Kind>("all")
  const [sharing, setSharing] = useState<Sharing>({
    days: 7,
    incl: false,
    links: LINKS,
    unlink: "",
  })
  const [missed, setMissed] = useState<MissedState>({ picks: { 0: true }, text: "" })
  const [revs, setRevs] = useState<Record<string, [string, string][]>>({})
  const [toast, setToast] = useState("")
  const say = setToast

  // The walk through the stages runs on timers, which read the missions as they are when they fire.
  const live = useRef(missions)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const count = useRef(0)
  useEffect(() => {
    live.current = missions
  }, [missions])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms))
  }

  const byId = (id: string) => missions.find((m) => m.id === id)
  const patch = (id: string, more: Partial<Mission>) =>
    setMissions((all) => all.map((m) => (m.id === id ? { ...m, ...more } : m)))
  const advance = (id: string) => {
    const m = live.current.find((x) => x.id === id)
    if (!m || m.stage === "failed") return
    const s = step(m)
    setMissions((all) => all.map((x) => (x.id === id ? s.next : x)))
    if (s.say) say(s.say)
    if (s.wait) later(() => advance(id), s.wait)
  }
  const botName = (m: Mission) => botById(m.who).name
  const tag = (m: Mission) => (superAgent ? `${botName(m)} · ` : "")
  const content = (m: Mission) => contentOf(m, botName(m))
  const go = (id: string) => {
    setOpen(id)
    setSheet("")
    setTab("")
  }

  const begin = () => {
    const q = ask.trim()
    if (!q) {
      say("Type what you want to find out")
      return
    }
    count.current += 1
    const K = KINDS[kind]
    const title = q.length > 44 ? `${q.slice(0, 42).replace(/\s+\S*$/, "")}…` : q
    const m: Mission = {
      id: `x${count.current}`,
      kind,
      who: "hermes",
      stage: "drafting",
      at: "Just now",
      title,
      q,
      goal: `Answer “${q.replace(/\?$/, "")}” clearly, with sources you can check.`,
      format: K.outs[0],
      aud: "Just me",
      depth: "overview",
      outline:
        kind === "compare"
          ? ["The options", "What matters most", "How they compare", "The pick"]
          : kind === "visit"
            ? ["The centre", "Places", "Food", "Where to stay"]
            : ["The basics", "How it works", "Where it falls short", "What to read next"],
      look:
        kind === "visit"
          ? { sites: true, guides: true, reviews: true }
          : { docs: true, articles: true },
      fresh: true,
    }
    setMissions((all) => [m, ...all])
    setAsk("")
    setChip("all")
    say("Hermes is drafting a brief. It reads nothing until you’ve checked it.")
    later(() => advance(m.id), 1600)
  }
  const approveBrief = (id: string) => {
    patch(id, { stage: "outlining" })
    say("Brief confirmed. Hermes is drafting the outline.")
    later(() => advance(id), 1500)
  }
  const approveScope = (m: Mission) => {
    if (!Object.values(m.look ?? {}).some(Boolean)) {
      say("Pick at least one kind of source")
      return
    }
    patch(m.id, { stage: "reading", src: 0, claims: 0, srcMax: m.depth === "deep" ? 18 : 9 })
    say("Reading has started. You can close Gots; a push tells you when it’s ready.")
    later(() => advance(m.id), 800)
  }
  const retry = (m: Mission) => {
    patch(m.id, { stage: "reading", srcMax: 12 })
    say(`Trying again. The ${m.src ?? 0} sources already read are kept.`)
    later(() => advance(m.id), 800)
  }

  // the home
  const needs = missions.flatMap((m) => (isNeed(m.stage) ? [{ ...m, stage: m.stage }] : []))
  const working = missions.filter((m) => WORKING.includes(m.stage))
  const done = missions.filter((m) => m.stage === "done")
  const shown = done.filter((m) => chip === "all" || m.kind === chip)
  const groups = (
    [
      ["week", "This week"],
      ["earlier", "Earlier"],
    ] as const
  )
    .map(([g, name]) => ({
      name,
      cards: shown
        .filter((m) => m.group === g)
        .sort((a, b) => Number(Boolean(b.fresh)) - Number(Boolean(a.fresh))),
    }))
    .filter((g) => g.cards.length)

  const lead: { t: string; tone?: "info" | "green" }[] = !missions.length
    ? [{ t: "Nothing researched yet." }]
    : [
        ...(needs.length
          ? [
              {
                t: `${needs.length} ${needs.length === 1 ? "needs you" : "need you"}`,
                tone: "info" as const,
              },
              { t: working.length ? ", " : ". " },
            ]
          : []),
        ...(working.length
          ? [{ t: `${working.length} being researched.`, tone: "green" as const }]
          : []),
        ...(!needs.length && !working.length
          ? [{ t: "Nothing waiting on you.", tone: "green" as const }]
          : []),
      ]

  const needActs = (m: Mission): ResearchAct[] =>
    m.stage === "brief"
      ? [
          {
            t: "Looks right",
            dark: true,
            label: `Confirm the brief for ${m.title}`,
            go: () => approveBrief(m.id),
          },
          { t: "Change it", go: () => go(m.id) },
        ]
      : m.stage === "scope"
        ? [
            { t: "Approve and start reading", dark: true, go: () => approveScope(m) },
            { t: "Edit", label: `Edit the outline for ${m.title}`, go: () => go(m.id) },
          ]
        : [
            { t: "Try again", dark: true, label: `Try ${m.title} again`, go: () => retry(m) },
            { t: "Open", label: `Open ${m.title}`, go: () => go(m.id) },
          ]

  const cols = device === "desktop" ? "grid-cols-2" : "grid-cols-1"
  const home = (
    <div
      className={cn(
        "mx-auto flex max-w-[1120px] flex-col",
        phone ? "px-4 pb-10" : "px-7 pt-7 pb-10",
      )}
    >
      {phone && <PhoneTop search="Search research" />}
      <div className="flex items-end gap-3">
        <div className="min-w-0 flex-1">
          <HomeTitle device={device} title={superAgent ? "Everyone’s research" : "Research"}>
            <LeadLine parts={lead} />
          </HomeTitle>
        </div>
        {wide && (
          <PillButton
            size={44}
            label="Search research"
            onClick={() => say("Searches titles and questions")}
          >
            <SearchIcon aria-hidden className="size-4" />
            Search
          </PillButton>
        )}
      </div>
      <div className="mt-[22px]">
        <AskCard
          device={device}
          value={ask}
          kind={kind}
          note="Hermes drafts a brief first, and reads nothing until you’ve checked it."
          onChange={setAsk}
          onKind={setKind}
          onStart={begin}
          onSoon={(t) => say(`${t} is coming soon`)}
        />
      </div>
      {needs.length > 0 && (
        <section aria-label="Needs you" className="mt-7 flex flex-col gap-2.5">
          <SectionHead name="Needs you" count={needs.length} dot="bg-info" tone="info" />
          <div className={cn("grid items-start gap-3", cols)}>
            {needs.map((m) => (
              <NeedCard
                key={m.id}
                need={m.stage}
                kind={m.kind}
                title={m.title}
                sub={tag(m) + m.at}
                fresh={m.fresh}
                facts={
                  m.stage === "brief"
                    ? [
                        ["Goal", m.goal ?? ""],
                        [
                          "Written as",
                          `${m.format ?? KINDS[m.kind].outs[0]} · ${m.depth === "deep" ? "Deep" : "Overview"}`,
                        ],
                        ["For", m.aud ?? ""],
                      ]
                    : undefined
                }
                outline={m.stage === "scope" ? m.outline : undefined}
                looks={
                  m.stage === "scope"
                    ? Object.entries(m.look ?? {})
                        .filter(([, on]) => on)
                        .map(([k]) => sourceKind(k as keyof typeof SOURCE_KINDS)[0])
                    : undefined
                }
                error={m.stage === "failed" ? m.error : undefined}
                acts={needActs(m)}
                onOpen={() => go(m.id)}
              />
            ))}
          </div>
        </section>
      )}
      {working.length > 0 && (
        <section aria-label="Being researched" className="mt-7 flex flex-col gap-2.5">
          <SectionHead
            name="Being researched"
            count={working.length}
            dot="bg-primary dark:bg-success"
            tone="green"
          />
          <div className={cn("grid gap-2.5", cols)}>
            {working.map((m) => {
              const at = stageAt(m)
              return (
                <WorkCard
                  key={m.id}
                  kind={m.kind}
                  title={m.title}
                  sub={tag(m) + m.at}
                  meter={meterOf(m)}
                  fresh={m.fresh}
                  steps={STAGES.map((t, i) => ({
                    t,
                    fill: stageFill(m),
                    now: i === at,
                    done: i < at,
                  }))}
                  onOpen={() => go(m.id)}
                />
              )
            })}
          </div>
        </section>
      )}
      <section aria-label="Finished research" className="mt-[30px] flex flex-col gap-3.5">
        {missions.length > 0 && (
          <FilterChips label="Kind" items={CHIPS} value={chip} onChange={setChip} />
        )}
        {groups.map((g) => (
          <div key={g.name} className="flex flex-col gap-2.5">
            <h2 className="text-[13px] font-semibold text-muted-foreground">{g.name}</h2>
            <div
              className={cn(
                "grid gap-3",
                device === "desktop"
                  ? "grid-cols-3"
                  : device === "tablet"
                    ? "grid-cols-2"
                    : "grid-cols-1",
              )}
            >
              {g.cards.map((m) => {
                const c = content(m)
                return (
                  <LibraryCard
                    key={m.id}
                    kind={m.kind}
                    title={m.title}
                    sum={c.sum}
                    line={previewOf(m, c, Boolean(quizMade[m.id]))}
                    meta={`${tag(m)}${m.at} · ${c.nsrc} sources`}
                    verdict={m.kind === "verify" ? (c.verdict ?? "Supported") : undefined}
                    fresh={m.fresh}
                    onOpen={() => go(m.id)}
                  />
                )
              })}
            </div>
          </div>
        ))}
        {!groups.length && (
          <div className="flex flex-col items-center gap-2 rounded-3xl bg-muted/50 px-5 py-10 text-center">
            <h2 className="text-xl font-semibold">
              {done.length ? "Nothing of this kind yet" : "No finished research yet"}
            </h2>
            <p className="max-w-[460px] text-[15px] leading-normal text-pretty text-foreground/75">
              {done.length
                ? "Pick another kind above."
                : "Ask something above. Hermes checks the brief and the outline with you, then reads, writes it up with a source on every sentence, and tells you when it’s ready."}
            </p>
          </div>
        )}
      </section>
    </div>
  )

  // Every change to sharing goes through here: the link's length, the searches, a new link, a delete.
  const changeShare = (m: Mission, c: ShareChange) => {
    const mine = sharing.links[m.id] ?? []
    if (c.set === "days") setSharing({ ...sharing, days: c.days })
    else if (c.set === "incl") setSharing({ ...sharing, incl: !sharing.incl })
    else if (c.set === "unlink") {
      setSharing({ ...sharing, unlink: c.id })
      setSheet("unlink")
    } else if (c.set === "unlinked") {
      const left = mine.filter((l) => l.id !== sharing.unlink)
      setSharing({ ...sharing, links: { ...sharing.links, [m.id]: left } })
      setSheet("share")
      say("Link deleted")
    } else {
      count.current += 1
      const d = sharing.days
      const l: ShareLink = {
        id: `l${count.current + 1}`,
        days: d,
        made: "today",
        left: `Expires in ${d} ${d === 1 ? "day" : "days"}`,
      }
      setSharing({ ...sharing, links: { ...sharing.links, [m.id]: [l, ...mine] } })
      say("Link copied")
    }
  }

  const m = open ? byId(open) : undefined
  const page = m && (
    <MissionPage
      device={device}
      m={m}
      c={content(m)}
      who={tag(m)}
      view={{
        tab,
        revs: revs[m.id] ?? [],
        quizMade: Boolean(quizMade[m.id]),
        making: making === m.id,
        picked,
      }}
      act={{
        onTab: setTab,
        onPick: (k, i) => setPicked({ ...picked, [k]: i }),
        onMakeQuiz: () => {
          setMaking(m.id)
          later(() => {
            setQuizMade((q) => ({ ...q, [m.id]: true }))
            setMaking("")
          }, 1400)
        },
        onBack: () => {
          setOpen(null)
          setSheet("")
        },
        onSheet: setSheet,
        onClaim: (id) => {
          setClaimId(id)
          setSheet("claim")
        },
        onPatch: (more) => patch(m.id, more),
        onBrief: () => approveBrief(m.id),
        onScope: () => approveScope(m),
        onRetry: () => retry(m),
        say,
      }}
    />
  )

  const over = m && (
    <Sheets
      device={device}
      m={m}
      c={content(m)}
      sheet={sheet}
      claimId={claimId}
      share={{
        days: sharing.days,
        incl: sharing.incl,
        links: sharing.links[m.id] ?? [],
        change: (c) => changeShare(m, c),
      }}
      missed={{ ...missed, change: (more) => setMissed((x) => ({ ...x, ...more })) }}
      act={{
        onSheet: setSheet,
        onMore: (n) => {
          const c = content(m)
          setRevs({
            ...revs,
            [m.id]: [
              ...(revs[m.id] ?? []),
              [`Added ${n} ${n === 1 ? "question" : "questions"}`, "Today"],
            ],
          })
          setSheet("")
          setMissed({ picks: {}, text: "" })
          patch(m.id, { stage: "reading", src: c.nsrc, claims: c.nclaims, srcMax: c.nsrc + 6 })
          say(`Researching ${n} more. The current version stays until the new one is ready.`)
          later(() => advance(m.id), 800)
        },
        onModel: (name) => {
          setRevs({ ...revs, [m.id]: [...(revs[m.id] ?? []), [`Rewritten with ${name}`, "Today"]] })
          setSheet("")
          patch(m.id, { stage: "writing", part: 1, parts: 4 })
          say(`Rewriting with ${name} from the same sources. Nothing is read again.`)
          later(() => advance(m.id), 800)
        },
        onDelete: () => {
          setMissions(missions.filter((x) => x.id !== m.id))
          setOpen(null)
          setSheet("")
          say(`Deleted “${m.title}”`)
        },
        say,
      }}
    />
  )

  const reading = working.some((x) => x.stage === "reading")
  return (
    <BackstageShell
      device={device}
      place="research"
      placeLines={{
        research: needs.length
          ? {
              line: `${needs.length} ${needs.length === 1 ? "needs you" : "need you"}`,
              tone: "info",
              dot: true,
              ring: reading,
            }
          : { line: reading ? "Reading" : "", ring: reading },
      }}
      bot={BOTS[0]}
      superAgent={superAgent}
      over={
        <>
          {over}
          {toast && <Toast>{toast}</Toast>}
        </>
      }
    >
      {page ?? home}
    </BackstageShell>
  )
}

/** How sharing stands: a new link's length, whether it carries the searches, and the links made. */
interface Sharing {
  days: number
  incl: boolean
  links: Record<string, ShareLink[]>
  /** The link the delete sheet asks about. */
  unlink: string
}

/** One change to sharing: a new length, the searches on or off, a new link, or a link to delete. */
type ShareChange =
  | { set: "days"; days: number }
  | { set: "incl" }
  | { set: "link" }
  | { set: "unlink"; id: string }
  | { set: "unlinked" }

/** One mission's sharing as its sheet sees it, with the one way to change it. */
interface Share {
  days: number
  incl: boolean
  links: ShareLink[]
  change: (c: ShareChange) => void
}

/** Missed something?: the suggested questions ticked and the one typed. */
interface MissedState {
  picks: Record<number, boolean>
  text: string
}

interface Missed extends MissedState {
  change: (more: Partial<MissedState>) => void
}

/** What a mission's page shows beyond the mission: the tab, its versions and the quiz. */
interface MissionView {
  tab: string
  revs: [string, string][]
  quizMade: boolean
  making: boolean
  picked: Record<string, number>
}

/** What a mission's page can do. */
interface MissionActions {
  onTab: (t: string) => void
  onPick: (key: string, i: number) => void
  onMakeQuiz: () => void
  onBack: () => void
  onSheet: (s: Sheet) => void
  onClaim: (id: string) => void
  onPatch: (more: Partial<Mission>) => void
  onBrief: () => void
  onScope: () => void
  onRetry: () => void
  say: (t: string) => void
}

/** What the sheets over a mission can do. */
interface SheetActions {
  onSheet: (s: Sheet) => void
  onMore: (n: number) => void
  onModel: (name: string) => void
  onDelete: () => void
  say: (t: string) => void
}

/** One mission's page: the header, the kind and question, then whatever its stage shows. */
function MissionPage({
  device,
  m,
  c,
  who,
  view,
  act,
}: {
  device: Device
  m: Mission
  c: Content
  who: string
  view: MissionView
  act: MissionActions
}) {
  const { tab, revs, quizMade, making, picked } = view
  const {
    onTab,
    onPick,
    onMakeQuiz,
    onBack,
    onSheet,
    onClaim,
    onPatch,
    onBrief,
    onScope,
    onRetry,
    say,
  } = act
  const phone = device === "phone"
  const wide = !phone
  const K = KINDS[m.kind]
  const bot = botById(m.who)
  const isDone = m.stage === "done"
  const failed = m.stage === "failed"
  const running = !isDone && m.stage !== "brief" && m.stage !== "scope"
  const fmt = tab || K.outs[0]
  const side = phone
    ? "grid-cols-1"
    : device === "tablet"
      ? "grid-cols-[1fr_280px]"
      : "grid-cols-[1fr_320px]"
  const sum = phone ? "text-lg" : "text-[21px]"
  const learn = m.kind === "learn"
  const d = m.kind === "compare" ? decision(c) : null

  const cite = (cid: string) => (
    <ClaimChip n={cid.replace("c", "")} onClick={() => onClaim(cid)} className="mr-1.5 ml-0.5" />
  )

  const at = stageAt(m)
  const stages = [...STAGES, "Ready"].map((t, i) => {
    const now = i === at
    const you = m.stage === "brief" || m.stage === "scope"
    return {
      t,
      done: i < at,
      now,
      tone: now ? (failed ? ("stopped" as const) : you ? ("you" as const) : undefined) : undefined,
      sub: now
        ? failed
          ? `Stopped after ${m.src ?? 0} sources and ${m.claims ?? 0} claims. They’re kept.`
          : you
            ? "Waiting for you"
            : meterOf(m)
        : undefined,
    }
  })
  const feed =
    m.stage === "reading"
      ? feedOf(m, c).slice(0, Math.min(4, Math.max(1, Math.round((m.claims ?? 0) / 6))))
      : []
  const looks = m.kind === "visit" ? VISIT_KINDS : SOURCE_KINDS
  const sources = Object.values(c.src)

  return (
    <div className="flex min-h-full flex-col">
      <header className="flex h-[68px] shrink-0 items-center gap-2.5 border-b border-border bg-background px-3">
        <BackButton to="Research" wide={wide} onClick={onBack} />
        <button
          type="button"
          aria-label={`${bot.name}’s profile`}
          onClick={() => say(`Opens ${bot.name}’s profile`)}
          className="inline-flex size-11 shrink-0 items-center justify-center"
        >
          <CoinFace coin={bot} size={40} />
        </button>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-semibold">{m.title}</span>
          <span className="truncate text-[13px] text-muted-foreground">
            {who}
            {m.at}
            {isDone && ` · ${c.nsrc} sources · ${m.depth === "deep" ? "Deep" : "Overview"}`}
          </span>
        </span>
        {isDone && (
          <PillButton
            size={44}
            label="Share"
            onClick={() => onSheet("share")}
            className={phone ? "w-11 px-0" : undefined}
          >
            <Share2Icon aria-hidden className="size-4" />
            {wide && "Share"}
          </PillButton>
        )}
        <PillButton
          size={44}
          label="Mission options"
          onClick={() => onSheet("menu")}
          className="w-11 px-0"
        >
          <EllipsisIcon aria-hidden className="size-[18px]" />
        </PillButton>
      </header>

      <div
        className={cn(
          "mx-auto flex w-full max-w-[1120px] flex-col gap-[18px]",
          phone ? "p-4" : "px-7 py-6",
        )}
      >
        <div className="flex flex-col gap-2.5">
          <KindPill kind={m.kind} big />
          <h1
            className={cn(
              "leading-[1.1] font-semibold tracking-tight",
              phone ? "text-[26px]" : "text-[34px]",
            )}
          >
            {m.title}
          </h1>
          {m.q && <p className="text-base leading-normal text-foreground/70">You asked: “{m.q}”</p>}
        </div>

        {m.stage === "brief" && (
          <section aria-label="Brief" className="flex max-w-[720px] flex-col gap-4">
            <p className="text-base leading-normal text-foreground/80">
              {bot.name} wrote this brief from your question. Change anything, then confirm it.
              Nothing is read until you do.
            </p>
            <SheetField label="Title">
              <input
                className={INPUT}
                value={m.title}
                onChange={(e) => onPatch({ title: e.target.value })}
              />
            </SheetField>
            <SheetField label="Goal">
              <textarea
                rows={3}
                className={cn(INPUT, "h-auto resize-none py-3 leading-snug")}
                value={m.goal ?? ""}
                onChange={(e) => onPatch({ goal: e.target.value })}
              />
            </SheetField>
            <SheetField label="Who it’s for">
              <input
                className={INPUT}
                value={m.aud ?? ""}
                onChange={(e) => onPatch({ aud: e.target.value })}
              />
            </SheetField>
            <Choice label="Written as">
              {K.outs.map((o) => (
                <Chip
                  key={o}
                  on={(m.format ?? K.outs[0]) === o}
                  onClick={() => onPatch({ format: o })}
                >
                  {o}
                </Chip>
              ))}
            </Choice>
            <Choice label="How deep" grid>
              {(
                [
                  ["overview", "Overview", "Fewer sources, quicker"],
                  ["deep", "Deep", "More sources, takes longer"],
                ] as const
              ).map(([k, t, sub]) => {
                const on = m.depth === k
                return (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => onPatch({ depth: k })}
                    className={cn(
                      "flex flex-col gap-0.5 rounded-2xl px-3.5 py-3 text-left",
                      on ? "bg-muted/60 ring-[1.5px] ring-foreground" : "ring-1 ring-border",
                    )}
                  >
                    <span className="text-[15px] font-semibold">{t}</span>
                    <span className="text-[13px] text-muted-foreground">{sub}</span>
                  </button>
                )
              })}
            </Choice>
            <PillButton
              dark
              size={44}
              onClick={onBrief}
              className="h-[50px] self-start px-6 text-base"
            >
              Looks right
            </PillButton>
          </section>
        )}

        {m.stage === "scope" && (
          <section aria-label="Outline" className="flex max-w-[720px] flex-col gap-4">
            <p className="text-base leading-normal text-foreground/80">
              This is what {bot.name} plans to write, and where it will look. Change it, then
              approve it to start reading.
            </p>
            <ol className="flex flex-col gap-2">
              {(m.outline ?? []).map((o, i) => (
                <li
                  key={i}
                  className="flex items-center gap-2 rounded-2xl bg-muted/70 py-1 pr-1 pl-3.5"
                >
                  <span className="w-[18px] shrink-0 font-mono text-[13px] text-muted-foreground">
                    {i + 1}
                  </span>
                  <input
                    aria-label={`Section ${i + 1}`}
                    value={o}
                    onChange={(e) => {
                      const ol = [...(m.outline ?? [])]
                      ol[i] = e.target.value
                      onPatch({ outline: ol })
                    }}
                    className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none"
                  />
                  <button
                    type="button"
                    aria-label={`Remove section ${i + 1}`}
                    onClick={() =>
                      (m.outline ?? []).length < 2
                        ? say("Keep at least one section")
                        : onPatch({ outline: (m.outline ?? []).filter((_, j) => j !== i) })
                    }
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
                  >
                    <XIcon aria-hidden className="size-4" />
                  </button>
                </li>
              ))}
            </ol>
            <button
              type="button"
              onClick={() => onPatch({ outline: [...(m.outline ?? []), "New section"] })}
              className="inline-flex h-11 items-center gap-1.5 self-start rounded-full px-3.5 text-sm font-medium text-foreground/80 ring-[1.5px] ring-border ring-inset hover:bg-accent"
            >
              <PlusIcon aria-hidden className="size-[15px]" />
              Add a section
            </button>
            <Choice label="Where to look" role="group">
              {(Object.entries(looks) as [keyof typeof looks, [string, LucideIcon]][]).map(
                ([k, [t, Icon]]) => {
                  const on = Boolean(m.look?.[k])
                  return (
                    <Chip
                      key={k}
                      on={on}
                      check
                      onClick={() => onPatch({ look: { ...m.look, [k]: !on } })}
                    >
                      <Icon aria-hidden className="size-[15px]" />
                      {t}
                    </Chip>
                  )
                },
              )}
            </Choice>
            <PillButton
              dark
              size={44}
              onClick={onScope}
              className="h-[50px] self-start px-6 text-base"
            >
              Approve and start reading
            </PillButton>
          </section>
        )}

        {running && (
          <section aria-label="Progress" className={cn("grid items-start gap-[18px]", side)}>
            <div
              className={cn(
                "flex flex-col gap-4 rounded-[26px] p-[22px]",
                failed
                  ? "bg-destructive/5 ring-[1.5px] ring-destructive/30"
                  : "bg-primary/6 dark:bg-success/8",
              )}
            >
              <span className="flex items-center gap-3.5">
                <CoinFace coin={bot} size={56} state={failed ? "idle" : "busy"} />
                <span className="flex flex-col gap-0.5">
                  <span
                    className={cn(
                      "text-2xl font-semibold tracking-tight",
                      failed && "text-destructive-ink",
                    )}
                  >
                    {stageHead(m)}
                  </span>
                  <span className="font-mono text-sm text-foreground/75">
                    {failed
                      ? `While reading, on ${bot.name}’s server`
                      : m.stage === "drafting" || m.stage === "outlining"
                        ? `${bot.name} is on it`
                        : meterOf(m)}
                  </span>
                </span>
              </span>
              {failed && m.error && (
                <p className="font-mono text-[13px] leading-normal text-destructive-ink">
                  {m.error}
                </p>
              )}
              {failed && (
                <PillButton
                  dark
                  size={44}
                  onClick={onRetry}
                  className="self-start px-5 text-[15px]"
                >
                  Try again
                </PillButton>
              )}
              {feed.length > 0 && (
                <div className="flex flex-col gap-2">
                  <h2 className="text-[13px] font-semibold text-foreground/70">
                    Latest claims, each checked on its page
                  </h2>
                  {feed.map(([t, site, k]) => {
                    const Icon = sourceKind(k)[1]
                    return (
                      <span
                        key={t}
                        className="flex gap-2.5 rounded-2xl bg-card px-3.5 py-3 ring-1 ring-border motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4"
                      >
                        <Icon
                          aria-hidden
                          className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                        />
                        <span className="flex flex-col gap-0.5">
                          <span className="text-[15px] leading-snug">{t}</span>
                          <span className="text-xs text-muted-foreground">{site}</span>
                        </span>
                      </span>
                    )
                  })}
                </div>
              )}
              <p className="text-sm leading-normal text-foreground/75">
                {failed
                  ? `What was read so far stays on ${bot.name}’s server, so trying again picks up from there.`
                  : `You can close Gots. It keeps going on ${bot.name}’s server, and a push tells you when it’s ready.`}
              </p>
            </div>
            <StageList steps={stages} />
          </section>
        )}

        {isDone && (
          <div className={cn("grid items-start gap-6", side)}>
            <div className="flex min-w-0 flex-col gap-[18px]">
              {K.outs.length > 1 && (
                <div
                  role="tablist"
                  aria-label="Formats"
                  className="inline-flex gap-0.5 self-start rounded-full bg-muted p-1"
                >
                  {K.outs.map((o) => (
                    <button
                      key={o}
                      type="button"
                      role="tab"
                      aria-selected={fmt === o}
                      onClick={() => onTab(o)}
                      className={cn(
                        "h-9 rounded-full px-4 text-sm font-medium",
                        fmt === o
                          ? "bg-foreground text-background"
                          : "text-foreground/75 hover:bg-accent",
                      )}
                    >
                      {o}
                    </button>
                  ))}
                </div>
              )}

              {fmt === K.outs[0] && (
                <>
                  {m.kind === "verify" && (
                    <div className="flex flex-col gap-3.5 rounded-[26px] bg-muted/50 p-[22px]">
                      <VerdictPill verdict={c.verdict ?? "Supported"} big />
                      <p className={cn("leading-snug tracking-tight", sum)}>{c.sum}</p>
                      <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-2.5">
                        {(
                          [
                            ["For", c.pro ?? [], GREEN_TEXT],
                            ["Against", c.con ?? [], "text-destructive-ink"],
                          ] as const
                        ).map(([name, list, tone]) => (
                          <div
                            key={name}
                            className="flex flex-col gap-2 rounded-[18px] bg-card p-3.5"
                          >
                            <h2 className={cn("text-[13px] font-semibold", tone)}>{name}</h2>
                            {list.map(([t, cid]) => (
                              <p key={cid} className="text-[15px] leading-snug">
                                {t} {cite(cid)}
                              </p>
                            ))}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {d && c.opts && c.crit && (
                    <div className={cn("flex flex-col gap-3.5 rounded-[26px] p-[22px]", K.wash)}>
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-[26px] font-bold tracking-tight text-merged">
                          {c.opts[d.best]}
                        </span>
                        {d.close >= 0 && (
                          <span className="inline-flex h-[26px] items-center rounded-full bg-warning/16 px-2.5 text-[13px] font-semibold text-warning-ink">
                            Close call with {c.opts[d.close]}
                          </span>
                        )}
                      </span>
                      <p className={cn("leading-snug tracking-tight", sum)}>{c.sum}</p>
                      <ScoreTable opts={c.opts} crit={c.crit} best={d.best} />
                    </div>
                  )}
                  {m.kind === "review" && (
                    <div className={cn("flex flex-col gap-3 rounded-[26px] p-[22px]", K.wash)}>
                      <span className="font-mono text-sm text-warning-ink">{c.funnel}</span>
                      <p className={cn("leading-snug tracking-tight", sum)}>{c.sum}</p>
                    </div>
                  )}
                  {m.kind === "visit" && (
                    <div className={cn("flex flex-col gap-3.5 rounded-[26px] p-[22px]", K.wash)}>
                      <p className={cn("leading-snug tracking-tight", sum)}>{c.sum}</p>
                      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-2">
                        {(c.visit ?? []).map(([t, holds]) => (
                          <span
                            key={t}
                            className="flex flex-col gap-0.5 rounded-2xl bg-card px-3.5 py-3"
                          >
                            <span className="text-sm font-semibold">{t}</span>
                            <span className="text-[13px] leading-snug text-foreground/70">
                              {holds}
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {(learn || (m.kind === "compare" && !d)) && (
                    <div className={cn("rounded-[26px] p-[22px]", K.wash)}>
                      <p className={cn("leading-snug tracking-tight", sum)}>{c.sum}</p>
                    </div>
                  )}
                  {c.secs.map(([t, segs], i) => (
                    <section key={t} className="flex flex-col gap-2">
                      <h2 className="flex items-baseline gap-2.5 text-xl font-semibold tracking-tight">
                        <span className="font-mono text-[13px] font-normal text-muted-foreground">
                          {i + 1}
                        </span>
                        {t}
                      </h2>
                      <p className="text-[17px] leading-relaxed text-foreground/90">
                        {segs.map(([x, cid]) => (
                          <span key={cid}>
                            {x}
                            {cite(cid)}
                          </span>
                        ))}
                      </p>
                    </section>
                  ))}
                </>
              )}

              {fmt === "Quiz" &&
                (quizMade ? (
                  (c.quiz ?? []).map(([q, opts, ans], qi) => {
                    const key = m.id + qi
                    const pk = picked[key]
                    const shown = pk !== undefined
                    return (
                      <div key={q} className="flex flex-col gap-2">
                        <h2 className="text-[17px] leading-snug font-semibold">
                          <span className="mr-2 font-mono text-[13px] font-normal text-muted-foreground">
                            {qi + 1}
                          </span>
                          {q}
                        </h2>
                        {opts.map((o, oi) => {
                          const right = shown && oi === ans
                          const wrong = shown && pk === oi && oi !== ans
                          return (
                            <button
                              key={o}
                              type="button"
                              onClick={() => onPick(key, oi)}
                              className={cn(
                                "flex min-h-12 items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-left text-[15px]",
                                right
                                  ? "bg-primary/12 ring-[1.5px] ring-primary dark:bg-success/15 dark:ring-success"
                                  : wrong
                                    ? "bg-destructive/8 ring-[1.5px] ring-destructive/50"
                                    : "bg-muted/60 hover:bg-accent",
                              )}
                            >
                              <span className="flex-1">{o}</span>
                              {right && (
                                <span className={cn("text-[13px] font-semibold", GREEN_TEXT)}>
                                  Right
                                </span>
                              )}
                              {wrong && (
                                <span className="text-[13px] font-semibold text-destructive-ink">
                                  Not quite
                                </span>
                              )}
                            </button>
                          )
                        })}
                      </div>
                    )
                  })
                ) : making ? (
                  <span
                    className={cn(
                      "flex items-center gap-2.5 rounded-[20px] bg-primary/6 p-[18px] text-[15px] dark:bg-success/8",
                      GREEN_TEXT,
                    )}
                  >
                    <LoaderCircleIcon
                      aria-hidden
                      className="size-[18px] motion-safe:animate-spin"
                    />
                    Making the quiz
                  </span>
                ) : (
                  <div className="flex flex-col items-start gap-2.5 rounded-3xl bg-muted/50 p-[22px]">
                    <h2 className="text-lg font-semibold">Make a quiz from what was read</h2>
                    <p className="text-[15px] leading-normal text-foreground/75">
                      It uses the same sources and claims, so nothing is read again.
                    </p>
                    <PillButton dark size={44} onClick={onMakeQuiz} className="px-5 text-[15px]">
                      Make the quiz
                    </PillButton>
                  </div>
                ))}

              {fmt === "Glossary" && (
                <dl className="flex flex-col gap-0.5">
                  {(c.gloss ?? []).map(([t, says, cid]) => (
                    <div key={t} className="flex flex-col gap-1 border-b border-border py-3.5">
                      <dt className="text-[17px] font-semibold">{t}</dt>
                      <dd className="text-[15px] leading-normal text-foreground/80">
                        {says} {cite(cid)}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>

            <aside className="flex flex-col gap-3">
              <SideCard>
                <span className="flex items-baseline gap-2">
                  <h2 className="flex-1 text-[15px] font-semibold">Sources</h2>
                  <span className="font-mono text-xs text-muted-foreground">
                    {c.nsrc} sources · {c.nclaims} claims
                  </span>
                </span>
                {sources.slice(0, 4).map((s) => (
                  <SourceRow
                    key={s.t}
                    s={s}
                    onOpen={() => say(`Opens ${s.site} in your browser`)}
                  />
                ))}
                <span className="flex gap-1.5">
                  <PillButton className="bg-card" onClick={() => onSheet("sources")}>
                    See all
                  </PillButton>
                  <PillButton className="bg-card" onClick={() => onSheet("stats")}>
                    Reading stats
                  </PillButton>
                </span>
              </SideCard>
              {learn && (
                <button
                  type="button"
                  onClick={() => onSheet("missed")}
                  className="flex flex-col gap-1 rounded-[22px] bg-info/7 p-4 text-left hover:bg-info/12"
                >
                  <span className="flex items-center gap-2 text-[15px] font-semibold text-info">
                    <CircleHelpIcon aria-hidden className="size-4" />
                    Missed something?
                  </span>
                  <span className="text-sm leading-normal text-foreground/80">
                    Name what it didn’t answer, and {bot.name} reads more and rewrites it.
                  </span>
                </button>
              )}
              <SideCard>
                <h2 className="text-[15px] font-semibold">Versions</h2>
                {[...c.revs, ...revs].map(([t, when], i, all) => (
                  <span key={`${t}${i}`} className="flex items-center gap-2.5">
                    <span
                      aria-hidden
                      className={cn(
                        "size-2 shrink-0 rounded-full",
                        i === all.length - 1
                          ? "bg-primary dark:bg-success"
                          : "bg-muted-foreground/40",
                      )}
                    />
                    <span className="flex-1 text-sm">{t}</span>
                    <span className="text-xs text-muted-foreground">{when}</span>
                  </span>
                ))}
              </SideCard>
            </aside>
          </div>
        )}
      </div>
    </div>
  )
}

/** A labelled row of choices on the brief and the outline. */
function Choice({
  label,
  grid,
  role = "radiogroup",
  children,
}: {
  label: string
  grid?: boolean
  role?: "radiogroup" | "group"
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[13px] font-semibold text-foreground/70">{label}</span>
      <div
        role={role}
        aria-label={label}
        className={grid ? "grid grid-cols-2 gap-2" : "flex flex-wrap gap-1.5"}
      >
        {children}
      </div>
    </div>
  )
}

/** A chip that is picked in ink: one of several, or ticked on its own. */
function Chip({
  on,
  check,
  onClick,
  children,
}: {
  on: boolean
  check?: boolean
  onClick?: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      role={check ? "checkbox" : "radio"}
      aria-checked={on}
      onClick={onClick}
      className={cn(
        "inline-flex h-11 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium",
        on ? "bg-foreground text-background" : "bg-muted text-foreground/80 hover:bg-accent",
      )}
    >
      {children}
    </button>
  )
}

/** One source: its kind's mark, its title, and where it is and what kind it is. */
function SourceRow({
  s,
  onOpen,
  boxed,
}: {
  s: Content["src"][string]
  onOpen?: () => void
  boxed?: boolean
}) {
  const [name, Icon] = sourceKind(s.kind)
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "flex min-h-11 gap-2.5 text-left",
        boxed && "rounded-2xl bg-muted/60 px-3.5 py-3 hover:bg-accent",
      )}
    >
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <span className="flex min-w-0 flex-col gap-px">
        <span className={cn("leading-snug", boxed ? "text-[15px]" : "text-sm")}>{s.t}</span>
        <span className="text-xs text-muted-foreground">
          {s.site} · {name}
        </span>
      </span>
    </button>
  )
}

/** The sheets over a mission: a claim, sharing, Missed something?, a rewrite, stats, the menu. */
function Sheets({
  device,
  m,
  c,
  sheet,
  claimId,
  share,
  missed,
  act,
}: {
  device: Device
  m: Mission
  c: Content
  sheet: Sheet
  claimId: string
  share: Share
  missed: Missed
  act: SheetActions
}) {
  const { onSheet, onMore, onModel, onDelete, say } = act
  const { days, incl, links } = share
  const { picks: miss, text: missText } = missed
  if (!sheet) return null
  const bot = botById(m.who).name
  const close = () => onSheet(sheet === "unlink" ? "share" : "")
  const learn = m.kind === "learn"
  const isDone = m.stage === "done"

  if (sheet === "claim") {
    const cl = c.cl[claimId] ?? Object.values(c.cl)[0]
    const src = c.src[cl[1]]
    const used = c.secs
      .filter(([, segs]) => segs.some(([, cid]) => cid === claimId))
      .map(([t]) => t)
    return (
      <BackstageSheet
        device={device}
        title={`Claim ${claimId.replace("c", "")}`}
        sub="Checked on the page it came from"
        onClose={close}
      >
        <p className="text-lg leading-normal font-medium">{cl[0]}</p>
        <div className="flex flex-col gap-2 rounded-[18px] bg-muted/60 p-3.5">
          <SourceRow s={src} />
          <blockquote
            className={cn(
              "border-l-[3px] border-primary py-0.5 pl-3 text-[15px] leading-normal text-foreground/85 italic dark:border-success",
            )}
          >
            “{src.quote}”
          </blockquote>
        </div>
        <p className="text-[13px] text-muted-foreground">
          {used.length ? `Used in “${used.join("”, “")}”` : "Used in the glossary"}
        </p>
        <PillButton
          dark
          size={44}
          onClick={() => say(`Opens ${src.site} in your browser`)}
          className="self-start px-5 text-[15px]"
        >
          Open the page
        </PillButton>
      </BackstageSheet>
    )
  }

  if (sheet === "share") {
    // Only a verify mission keeps something worth sharing beside its answer: the searches it ran.
    const what = m.kind === "verify" ? "the searches" : ""
    return (
      <BackstageSheet
        device={device}
        title="Share"
        sub="A read-only page anyone with the link can open"
        onClose={close}
      >
        <Choice label="The link lasts">
          {DAYS.map((d) => (
            <Chip key={d} on={days === d} onClick={() => share.change({ set: "days", days: d })}>
              {d} {d === 1 ? "day" : "days"}
            </Chip>
          ))}
        </Choice>
        {what && (
          <button
            type="button"
            role="switch"
            aria-checked={incl}
            onClick={() => share.change({ set: "incl" })}
            className="flex min-h-[52px] items-center gap-3 rounded-2xl bg-muted/60 px-3.5 text-left"
          >
            <span className="flex-1 text-[15px]">Include {what}</span>
            <span
              aria-hidden
              className={cn(
                "relative h-[26px] w-[46px] rounded-full",
                incl ? "bg-info" : "bg-muted-foreground/40",
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 size-[22px] rounded-full bg-background motion-safe:transition-[left]",
                  incl ? "left-[22px]" : "left-0.5",
                )}
              />
            </span>
          </button>
        )}
        <PillButton
          dark
          size={44}
          onClick={() => share.change({ set: "link" })}
          className="h-12 text-[15px]"
        >
          <LinkIcon aria-hidden className="size-4" />
          Create link
        </PillButton>
        {links.length > 0 && (
          <div className="flex flex-col gap-2">
            <h3 className="mt-1 text-[13px] font-semibold text-foreground/70">
              Links you’ve shared
            </h3>
            {links.map((l) => (
              <span
                key={l.id}
                className="flex items-center gap-2 rounded-2xl bg-muted/60 py-2.5 pr-2 pl-3.5"
              >
                <span className="flex flex-1 flex-col gap-px">
                  <span className="text-[15px] font-medium">
                    Link for {l.days} {l.days === 1 ? "day" : "days"}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Made {l.made} · {l.left}
                  </span>
                </span>
                <PillButton size={44} className="bg-card" onClick={() => say("Link copied")}>
                  Copy
                </PillButton>
                <button
                  type="button"
                  aria-label="Delete this link"
                  onClick={() => share.change({ set: "unlink", id: l.id })}
                  className="inline-flex size-11 items-center justify-center rounded-full bg-card text-destructive-ink hover:bg-accent"
                >
                  <Trash2Icon aria-hidden className="size-[15px]" />
                </button>
              </span>
            ))}
          </div>
        )}
      </BackstageSheet>
    )
  }

  if (sheet === "missed") {
    const sugg = MISSED[m.id] ?? MISSED_DEFAULT
    const n = sugg.filter((_, i) => miss[i]).length + (missText.trim() ? 1 : 0)
    return (
      <BackstageSheet device={device} title="Missed something?" sub={m.title} onClose={close}>
        <p className="text-[15px] leading-normal text-foreground/80">
          Pick what it should have covered. {bot} reads more for these and writes a new version. The
          current one stays until then.
        </p>
        {sugg.map((t, i) => {
          const on = Boolean(miss[i])
          return (
            <button
              key={t}
              type="button"
              role="checkbox"
              aria-checked={on}
              onClick={() => {
                if (!on && n >= MISSED_ROOM) {
                  say(`Room for ${MISSED_ROOM} questions at a time`)
                  return
                }
                missed.change({ picks: { ...miss, [i]: !on } })
              }}
              className={cn(
                "flex min-h-[52px] items-center gap-3 rounded-2xl px-3.5 py-2 text-left",
                on ? "bg-info/8 ring-[1.5px] ring-info" : "bg-muted/60",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "inline-flex size-[22px] shrink-0 items-center justify-center rounded-[7px] text-background",
                  on ? "bg-info" : "bg-background ring-[1.5px] ring-border ring-inset",
                )}
              >
                {on && <CheckIcon aria-hidden className="size-[13px]" strokeWidth={3} />}
              </span>
              <span className="flex-1 text-[15px] leading-snug">{t}</span>
            </button>
          )
        })}
        <SheetField label="What didn’t it answer?">
          <textarea
            rows={2}
            placeholder="In your own words"
            value={missText}
            onChange={(e) => missed.change({ text: e.target.value })}
            className={cn(INPUT, "h-auto resize-none py-3 leading-snug")}
          />
        </SheetField>
        <span className="flex items-center gap-2.5">
          <span
            className={cn(
              "flex-1 font-mono text-[13px]",
              n > MISSED_ROOM ? "text-destructive-ink" : "text-muted-foreground",
            )}
          >
            {n} of {MISSED_ROOM}
          </span>
          <PillButton
            dark
            size={44}
            className="h-12 px-5 text-[15px]"
            onClick={() => {
              if (!n) say("Pick a question, or type one")
              else if (n > MISSED_ROOM)
                say(`There’s room for ${MISSED_ROOM} at a time. Untick one.`)
              else onMore(n)
            }}
          >
            Research these
          </PillButton>
        </span>
      </BackstageSheet>
    )
  }

  if (sheet === "models") {
    const rows: [string, string, string][] = [["own", `${bot}’s model`, "Used now"], ...MODELS]
    return (
      <BackstageSheet
        device={device}
        title="Rewrite with another model"
        sub="Same sources and claims, written again"
        onClose={close}
      >
        <div role="radiogroup" aria-label="Model" className="flex flex-col gap-2">
          {rows.map(([id, name, where], i) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={i === 0}
              onClick={() => (i === 0 ? onSheet("") : onModel(name))}
              className={cn(
                "flex min-h-14 items-center gap-3 rounded-2xl px-3.5 py-2 text-left",
                i === 0
                  ? "bg-muted/60 ring-[1.5px] ring-foreground"
                  : "ring-1 ring-border hover:bg-accent",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "size-5 shrink-0 rounded-full border-foreground",
                  i === 0 ? "border-[5px]" : "border-[1.5px]",
                )}
              />
              <span className="flex flex-1 flex-col gap-px">
                <span className="text-[15px] font-medium">{name}</span>
                <span className="text-[13px] text-muted-foreground">{where}</span>
              </span>
            </button>
          ))}
        </div>
      </BackstageSheet>
    )
  }

  if (sheet === "stats")
    return (
      <BackstageSheet device={device} title="Reading stats" sub={m.title} onClose={close}>
        <div className="grid grid-cols-2 gap-2">
          {c.stats.map(([k, v]) => (
            <span key={k} className="flex flex-col gap-0.5 rounded-2xl bg-muted/60 p-3.5">
              <span className="text-[26px] font-semibold tracking-tight">{v}</span>
              <span className="text-[13px] text-foreground/70">{k}</span>
            </span>
          ))}
        </div>
      </BackstageSheet>
    )

  if (sheet === "sources")
    return (
      <BackstageSheet device={device} title={`${c.nsrc} sources`} sub={m.title} onClose={close}>
        {Object.values(c.src).map((s) => (
          <SourceRow key={s.t} s={s} boxed onOpen={() => say(`Opens ${s.site} in your browser`)} />
        ))}
      </BackstageSheet>
    )

  if (sheet === "menu")
    return (
      <BackstageSheet device={device} title={m.title} onClose={close}>
        <div className="flex flex-col">
          {isDone && (
            <>
              <SheetRow icon={Share2Icon} title="Share" onClick={() => onSheet("share")} />
              <SheetRow
                icon={CopyIcon}
                title="Copy as Markdown"
                onClick={() => {
                  onSheet("")
                  say("Copied as Markdown")
                }}
              />
              <SheetRow
                icon={ChartColumnIcon}
                title="Reading stats"
                onClick={() => onSheet("stats")}
              />
              {/* The plugin reads for more and rewrites only a Learn & understand mission. */}
              {learn && (
                <SheetRow
                  icon={CircleHelpIcon}
                  title="Missed something?"
                  onClick={() => onSheet("missed")}
                />
              )}
              {learn && (
                <SheetRow
                  icon={RotateCcwIcon}
                  title="Rewrite with another model"
                  onClick={() => onSheet("models")}
                />
              )}
            </>
          )}
          <SheetRow icon={Trash2Icon} title="Delete" danger onClick={() => onSheet("delete")} />
        </div>
      </BackstageSheet>
    )

  const unlinking = sheet === "unlink"
  return (
    <ConfirmSheet
      device={device}
      title={unlinking ? "Delete this link?" : "Delete this mission?"}
      line={
        unlinking
          ? "Anyone who has it can no longer open the mission."
          : "Its sources, claims and everything written from them go too."
      }
      yes="Delete"
      no="Keep it"
      danger
      onYes={unlinking ? () => share.change({ set: "unlinked" }) : onDelete}
      onClose={close}
    />
  )
}
