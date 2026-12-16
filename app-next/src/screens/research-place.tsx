/**
 * Research, with a real bot: its host's missions (`plugin/research.py`). The home opens on the ask
 * box, then what needs you (a brief or an outline you can pass right on its card, or a mission that
 * stopped), then what is being read, then the finished missions by week. A mission's page waits at
 * its two gates with a form for its kind, follows the reading with the newest claims, and once
 * delivered leads with the answer, every sentence carrying the claim it came from.
 *
 * What the host can't do stays hidden: a kind it doesn't run (`research_compare` and the rest) says
 * so when you start one, Missed something? needs `research_followup`, rewriting
 * `research_rewrite`, and another model for it the host's `research.writers.model`. A visit's map,
 * pictures and the places of its points aren't drawn yet. Share links live on this device only.
 * The shapes are `lib/research-plan.ts`'s, the routes `lib/research-host.ts`'s, sharing
 * `lib/research-share.ts`'s.
 */
import { useLiveQuery } from "dexie-react-hooks"
import { TelescopeIcon } from "lucide-react"
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from "react"

import { BotCoin } from "@/components/bot-coin"
import type { Bot } from "@/components/bots"
import { ModelChooser } from "@/components/model-picker"
import { HomeTitle, SectionHead } from "@/components/page-frame"
import { Presence } from "@/components/presence"
import { useDevice } from "@/components/responsive"
import { BriefForm, ScopeForm } from "@/components/research-forms"
import {
  KINDS,
  KIND_ORDER,
  STAGES,
  WORKING,
  isNeed,
  meterOf,
  previewOf,
  sourceKind,
  stageAt,
  stageFill,
  type FeedItem,
  type ShareLink,
} from "@/components/research-data"
import {
  MissionPage,
  Sheets,
  type MissedState,
  type ShareChange,
  type Sheet,
} from "@/components/research-pages"
import {
  AskCard,
  LibraryCard,
  NeedCard,
  WorkCard,
  type ResearchAct,
} from "@/components/research-parts"
import { BottomSheet } from "@/components/sheets"
import { EmptyState, FilterChips, LeadLine, type Tone } from "@/components/work-marks"
import { db } from "@/lib/db"
import { HOST_WORK_MS, LIST_MS, READ_TIMEOUT_MS } from "@/lib/freshness"
import { dayWords } from "@/lib/meeting-plan"
import { openLink } from "@/lib/open-link"
import { usePluginInfo, type HostConnection } from "@/lib/plugin-info"
import { words as said } from "@/lib/profile-words"
import {
  RESEARCH_FEATURES as F,
  act as step,
  askMore,
  listMissions,
  makeFormat,
  readMission,
  removeMission,
  rewrite,
  startMission,
} from "@/lib/research-host"
import {
  KIND_FEATURE,
  SECTIONS,
  briefBody,
  briefDraftOf,
  briefProblem,
  cardOf,
  contentOf,
  formatName,
  formatOf,
  isWorking,
  markdownOf,
  missedRoom,
  scopeBody,
  scopeDraftOf,
  scopeProblem,
  siteOf,
  typeOf,
  type BriefDraft,
  type Choice,
  type HostMission,
  type Kind,
  type Mission,
  type ScopeDraft,
  type Source,
} from "@/lib/research-plan"
import {
  deleteShare,
  expiresLine,
  shareMission,
  takeDownShares,
  useMissionShares,
  type ShareDays,
} from "@/lib/research-share"
import { tell } from "@/lib/tell"
import { useMinute } from "@/lib/use-minute"
import { useModelMenu } from "@/lib/use-model-menu"
import { cn } from "@/lib/utils"

export interface ResearchPlaceOptions {
  onScreen: boolean
  /** The mission whose page is open, by its id. */
  open?: string
  /** Opens a mission's page, or the home with none. */
  onOpen: (id: string | undefined) => void
  /** Opens the bot's profile, from the face on a mission's page. */
  onProfile: () => void
  /** Words to put in the box, from another place (Shelf's "Research more"). You still start it. */
  fill?: { words: string; at: number }
}

const CHIPS: { key: "all" | Kind; name: string }[] = [
  { key: "all", name: "All" },
  ...KIND_ORDER.map((k) => ({ key: k, name: KINDS[k].short })),
]

const SECTION_NAMES: Record<(typeof SECTIONS)[number], string> = {
  centre: "The centre",
  places: "Places to visit",
  food: "Food",
  stay: "Where to stay",
}

const KIND_NAMES: Record<Kind, string> = {
  learn: "Learn",
  compare: "Compare",
  verify: "Fact-check",
  review: "Literature review",
  visit: "Visit",
}

/** What a brief card shows of the brief, for each kind. */
function factsOf(m: HostMission): [string, string][] {
  if (m.type === "compare")
    return [
      ["Deciding", m.goal],
      ["Options", m.options.map((o) => o.name).join(" · ")],
    ]
  if (m.type === "verify")
    return [
      ["Claim", m.restatement],
      ["Parts", String(m.parts.length)],
    ]
  if (m.type === "literature")
    return [
      ["Question", m.goal],
      ...(m.review?.field ? [["Field", m.review.field] as [string, string]] : []),
    ]
  if (m.type === "visit")
    return [
      ["Place", m.visit?.place.name ?? ""],
      ["Covers", (m.visit?.covers ?? []).map((s) => SECTION_NAMES[s]).join(" · ")],
    ]
  return [
    ["Goal", m.goal],
    ["Written as", `${formatName(m.format)} · ${m.depth === "deep" ? "Deep" : "Overview"}`],
    ["For", m.audience],
  ]
}

/** What an outline card lists of the plan, for each kind. */
function planOf(m: HostMission): string[] {
  if (m.type === "compare") return m.options.map((o) => o.name)
  if (m.type === "verify") return m.parts.map((p) => p.text)
  if (m.type === "literature") return m.review?.queries ?? []
  if (m.type === "visit") return (m.visit?.covers ?? []).map((s) => SECTION_NAMES[s])
  return m.outline
}

/** The newest claims a reading has found, each with where it came from, for its page. */
function feedFrom(m: HostMission): FeedItem[] {
  const ledger = m.ledger
  if (!ledger) return []
  const byId = new Map(ledger.sources.map((s) => [s.id, s]))
  return ledger.claims
    .slice(-4)
    .reverse()
    .map((c) => {
      const s = byId.get(c.source)
      return [c.text, s ? s.title || siteOf(s.url) : "", s?.kind ?? "articles"]
    })
}

export function useResearchPlace(bot: Bot, options: ResearchPlaceOptions) {
  const { onScreen, open, onOpen, onProfile, fill } = options
  const device = useDevice()
  const phone = device === "phone"
  const profile = useLiveQuery(() => db.profiles.get(bot.id), [bot.id])
  const baseUrl = profile?.baseUrl
  const apiKey = profile?.apiKey
  const host = useMemo<HostConnection | undefined>(
    () => (baseUrl !== undefined && apiKey !== undefined ? { baseUrl, apiKey } : undefined),
    [baseUrl, apiKey],
  )
  const info = usePluginInfo(onScreen ? host : undefined)
  const has = (feature: string) => Boolean(info?.features.includes(feature))
  const offered = has(F.research)
  const ready = info?.research?.ready !== false
  const now = useMinute()
  const read = useMissions(host, onScreen && offered, open)
  const listed = read.missions

  const [sheet, setSheet] = useState<Sheet>("")
  const [chooser, setChooser] = useState(false)
  const [claimId, setClaimId] = useState("")
  const [tab, setTab] = useState("")
  const [picked, setPicked] = useState<Record<string, number>>({})
  const [kind, setKind] = useState<Kind>("learn")
  const [ask, setAsk] = useState("")
  // Words handed over from another place go in the box once, as they arrive.
  const [filled, setFilled] = useState(fill?.at)
  if (fill && fill.at !== filled) {
    setFilled(fill.at)
    setAsk(fill.words)
  }
  const [chip, setChip] = useState<"all" | Kind>("all")
  const [busy, setBusy] = useState(false)
  const [brief, setBrief] = useState<{ id: string; d: BriefDraft }>()
  const [scope, setScope] = useState<{ id: string; d: ScopeDraft }>()
  const [missed, setMissed] = useState<MissedState>({ picks: {}, text: "" })
  const [sharing, setSharing] = useState({ days: 7 as ShareDays, incl: false, unlink: "" })
  const [linking, setLinking] = useState(false)

  const full = (m: HostMission) => read.details[m.id] ?? m
  const all = (listed ?? []).map(full)
  const current = open ? all.find((m) => m.id === open) : undefined
  // A page whose mission is gone, deleted here or elsewhere, goes back to the home.
  const gone = Boolean(open && listed && !current)
  const leave = useEffectEvent(() => onOpen(undefined))
  useEffect(() => {
    if (gone && onScreen) leave()
  }, [gone, onScreen])

  const shares = useMissionShares(current?.stage === "delivered" ? current.id : undefined)
  const models = useModelMenu(host, onScreen && chooser)

  // --- acting on a mission ------------------------------------------------------------------
  const write = async (go: () => Promise<HostMission | undefined | void>, done?: string) => {
    if (busy) return false
    setBusy(true)
    try {
      const value = await go()
      if (value) read.put(value)
      if (done) tell(done)
      read.reread()
      return true
    } catch (error) {
      tell.error(said(error, `Couldn’t reach ${bot.host}`))
      return false
    } finally {
      setBusy(false)
    }
  }

  const begin = () => {
    const q = ask.trim()
    if (!host) return
    if (!q) return tell("Type what you want to find out")
    if (!ready) return tell(`${bot.name} can’t research yet: ${info?.research?.reason ?? ""}`)
    if (!has(KIND_FEATURE[kind]))
      return tell(
        `${bot.name}’s host doesn’t run ${KIND_NAMES[kind]} research yet. Update its Gots plugin.`,
      )
    void write(async () => {
      const made = await startMission(host, q, typeOf(kind))
      setAsk("")
      setChip("all")
      return made
    }, `${bot.name} is drafting a brief`)
  }
  const confirmBrief = (m: HostMission, d: BriefDraft) => {
    if (!host) return
    const problem = briefProblem(m.type, d)
    if (problem) return tell(problem)
    void write(
      () => step(host, m.id, "brief", briefBody(m.type, d)),
      `Brief confirmed. ${bot.name} is drafting the outline.`,
    ).then((ok) => ok && setBrief(undefined))
  }
  const startReading = (m: HostMission, d: ScopeDraft) => {
    if (!host) return
    const problem = scopeProblem(m, d)
    if (problem) return tell(problem)
    void write(
      () => step(host, m.id, "start", scopeBody(m, d)),
      "Reading started. A push tells you when it’s ready.",
    ).then((ok) => ok && setScope(undefined))
  }
  const backToBrief = (m: HostMission) => host && void write(() => step(host, m.id, "edit"))
  const tryAgain = (m: HostMission) =>
    host &&
    void write(
      () => step(host, m.id, "retry"),
      m.found ? `Trying again with the ${m.found} sources already read` : "Trying again",
    )
  const make = (m: HostMission, name: string) =>
    host &&
    void write(
      () => makeFormat(host, m.id, formatOf(name)),
      `Making the ${name.toLowerCase()} from what was read`,
    )
  const more = (m: HostMission, questions: string[]) => {
    if (!host) return
    setSheet("")
    void write(() => askMore(host, m.id, questions)).then((ok) => {
      if (!ok) return
      setMissed({ picks: {}, text: "" })
      const n = questions.length
      tell(
        `Researching ${n} more ${n === 1 ? "question" : "questions"}. This version stays until the new one is ready.`,
      )
    })
  }
  const writeAgain = (m: HostMission, pick: Choice | undefined) => {
    if (!host) return
    setChooser(false)
    void write(
      () => rewrite(host, m.id, pick),
      `Writing it again with ${pick ? pick.model : `${bot.name}’s own model`}, from the same sources`,
    )
  }
  const deleteIt = (m: HostMission) => {
    if (!host) return
    setSheet("")
    void write(
      async () => {
        await removeMission(host, m.id)
        await takeDownShares(m.id)
        read.drop(m.id)
      },
      `Deleted “${m.title || "the mission"}”`,
    )
    if (open === m.id) onOpen(undefined)
  }
  const copy = (text: string, done: string) =>
    void navigator.clipboard.writeText(text).then(
      () => tell(done),
      () => tell.error("Couldn’t copy it"),
    )
  const openSource = (s: Source) => (s.url ? openLink(s.url) : tell("This source has no page"))

  const changeShare = (m: HostMission, c: ShareChange) => {
    if (c.set === "days") setSharing({ ...sharing, days: c.days as ShareDays })
    else if (c.set === "incl") setSharing({ ...sharing, incl: !sharing.incl })
    else if (c.set === "unlink") {
      setSharing({ ...sharing, unlink: c.id })
      setSheet("unlink")
    } else if (c.set === "unlinked") {
      const row = (shares ?? []).find((r) => r.id === sharing.unlink)
      setSheet("share")
      if (row)
        void deleteShare(row).then(
          () => tell("Link deleted"),
          (error: unknown) => tell.error(said(error, "Couldn’t delete the link")),
        )
    } else if (host && !linking) {
      setLinking(true)
      shareMission(
        host,
        bot.id,
        m.id,
        {
          preferences: m.type === "visit" && sharing.incl,
          searches: m.type === "verify" && sharing.incl,
        },
        sharing.days,
      )
        .then((row) => copy(row.link, "Link made and copied"))
        .catch((error: unknown) => tell.error(said(error, "Couldn’t make the link")))
        .finally(() => setLinking(false))
    }
  }

  // --- the home -----------------------------------------------------------------------------
  const cards = all.map((m) => ({ h: m, m: cardOf(m, bot.id, now) }))
  const needs = cards.filter(({ m }) => isNeed(m.stage))
  const working = cards.filter(({ m }) => WORKING.includes(m.stage))
  const done = cards.filter(({ m }) => m.stage === "done")
  const shown = done.filter(({ m }) => chip === "all" || m.kind === chip)
  const groups = (
    [
      ["week", "This week"],
      ["earlier", "Earlier"],
    ] as const
  )
    .map(([g, name]) => ({ name, cards: shown.filter(({ m }) => m.group === g) }))
    .filter((g) => g.cards.length)

  const lead: { t: string; tone?: Tone }[] = !all.length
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

  const needActs = (h: HostMission, m: Mission): ResearchAct[] => {
    const openIt = () => onOpen(h.id)
    if (m.stage === "brief") {
      const d = briefDraftOf(h)
      const ok = !briefProblem(h.type, d)
      return ok
        ? [
            {
              t: "Confirm brief",
              dark: true,
              label: `Confirm the brief for ${m.title}`,
              go: () => confirmBrief(h, d),
            },
            { t: "Edit", label: `Edit the brief for ${m.title}`, go: openIt },
          ]
        : [{ t: "Finish the brief", dark: true, go: openIt }]
    }
    if (m.stage === "scope") {
      const d = scopeDraftOf(h)
      return !scopeProblem(h, d)
        ? [
            { t: "Start reading", dark: true, go: () => startReading(h, d) },
            { t: "Edit", label: `Edit the outline for ${m.title}`, go: openIt },
          ]
        : [{ t: "Finish the outline", dark: true, go: openIt }]
    }
    return [
      { t: "Try again", dark: true, label: `Try ${m.title} again`, go: () => tryAgain(h) },
      { t: "Open", label: `Open ${m.title}`, go: openIt },
    ]
  }

  const missing =
    info === null ? (
      <p className="text-[15px] text-muted-foreground">Couldn’t reach {bot.host}</p>
    ) : info && !offered ? (
      <EmptyState icon={<TelescopeIcon aria-hidden className="size-8" />}>
        {bot.name}’s host doesn’t have Research yet. Update its Gots plugin to have it read the web
        and write up what it finds, with a source on every sentence.
      </EmptyState>
    ) : undefined

  const cols = device === "desktop" ? "grid-cols-2" : "grid-cols-1"
  const home = (
    <div
      className={cn(
        "flex flex-col gap-6",
        phone ? "pb-6" : "mx-auto w-full max-w-[1120px] px-7 pt-7 pb-8",
      )}
    >
      <HomeTitle title="Research">
        {offered && listed ? (
          <LeadLine parts={lead} />
        ) : offered && read.failed ? (
          <p className="text-[15px] text-muted-foreground">Couldn’t reach {bot.host}</p>
        ) : null}
      </HomeTitle>
      {missing ?? (
        <>
          <AskCard
            value={ask}
            kind={kind}
            note={
              ready
                ? `${bot.name} reads nothing until you’ve checked its brief`
                : `${bot.name} can’t research yet: ${info?.research?.reason ?? ""}`
            }
            onChange={setAsk}
            onKind={setKind}
            onStart={begin}
            onSoon={(t) => tell(`${t} is coming soon`)}
          />
          {needs.length > 0 && (
            <section aria-label="Needs you" className="flex flex-col gap-2.5">
              <SectionHead name="Needs you" count={needs.length} dot="bg-info" tone="info" />
              <div className={cn("grid items-start gap-3", cols)}>
                {needs.map(({ h, m }) => (
                  <NeedCard
                    key={m.id}
                    need={m.stage as "brief" | "scope" | "failed"}
                    kind={m.kind}
                    title={m.title}
                    sub={m.at}
                    facts={m.stage === "brief" ? factsOf(h).filter(([, v]) => v) : undefined}
                    outline={m.stage === "scope" ? planOf(h) : undefined}
                    looks={
                      m.stage === "scope" && h.type !== "literature"
                        ? h.sources.map((k) => sourceKind(k)[0])
                        : undefined
                    }
                    error={m.stage === "failed" ? m.error : undefined}
                    acts={needActs(h, m)}
                    onOpen={() => onOpen(m.id)}
                  />
                ))}
              </div>
            </section>
          )}
          {working.length > 0 && (
            <section aria-label="Being researched" className="flex flex-col gap-2.5">
              <SectionHead
                name="Being researched"
                count={working.length}
                dot="bg-primary dark:bg-success"
                tone="green"
              />
              <div className={cn("grid gap-2.5", cols)}>
                {working.map(({ m }) => {
                  const at = stageAt(m)
                  return (
                    <WorkCard
                      key={m.id}
                      kind={m.kind}
                      title={m.title}
                      sub={m.at}
                      meter={meterOf(m)}
                      steps={STAGES.map((t, i) => ({
                        t,
                        fill: stageFill(m),
                        now: i === at,
                        done: i < at,
                      }))}
                      onOpen={() => onOpen(m.id)}
                    />
                  )
                })}
              </div>
            </section>
          )}
          <section aria-label="Finished research" className="flex flex-col gap-3.5">
            {done.length > 0 && (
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
                  {g.cards.map(({ h, m }) => {
                    const c = contentOf(h, now)
                    return (
                      <LibraryCard
                        key={m.id}
                        kind={m.kind}
                        title={m.title}
                        sum={c.sum}
                        line={previewOf(m, c, h.formats.includes("quiz"))}
                        meta={`${m.at} · ${c.nsrc} sources`}
                        verdict={m.kind === "verify" ? c.verdict : undefined}
                        onOpen={() => onOpen(m.id)}
                      />
                    )
                  })}
                </div>
              </div>
            ))}
            {listed && !groups.length && (
              <div className="flex flex-col items-center gap-2 rounded-3xl bg-muted/50 px-5 py-10 text-center">
                <h2 className="text-xl font-semibold">
                  {done.length ? "Nothing of this kind yet" : "No finished research yet"}
                </h2>
                <p className="max-w-[460px] text-[15px] leading-normal text-pretty text-foreground/75">
                  {done.length
                    ? "Pick another kind above."
                    : `Ask something above. ${bot.name} writes it up with a source on every sentence.`}
                </p>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )

  // --- one mission --------------------------------------------------------------------------
  const x = current
  const xm = x ? cardOf(x, bot.id, now) : undefined
  const xc = x ? contentOf(x, now) : undefined
  const learn = x?.type === "learn"
  const canMiss =
    Boolean(x && learn && x.stage === "delivered" && x.followups !== undefined) && has(F.followup)
  const canRewrite = Boolean(x && learn && x.stage === "delivered") && has(F.rewrite)
  const inHand = x?.pending
    ? x.pending === "followup"
      ? "Reading for your questions. This version stays until the new one is ready."
      : "Writing it again. This version stays until the new one is ready."
    : ""
  const briefDraft = x && brief?.id === x.id ? brief.d : x ? briefDraftOf(x) : undefined
  const scopeDraft = x && scope?.id === x.id ? scope.d : x ? scopeDraftOf(x) : undefined
  const form: ReactNode =
    x && xm?.stage === "brief" && briefDraft ? (
      <BriefForm
        m={x}
        bot={bot.name}
        draft={briefDraft}
        busy={busy}
        onDraft={(change) => setBrief({ id: x.id, d: { ...briefDraft, ...change } })}
        onConfirm={() => confirmBrief(x, briefDraft)}
      />
    ) : x && xm?.stage === "scope" && scopeDraft ? (
      <ScopeForm
        m={x}
        bot={bot.name}
        draft={scopeDraft}
        busy={busy}
        onDraft={(change) => setScope({ id: x.id, d: { ...scopeDraft, ...change } })}
        onStart={() => startReading(x, scopeDraft)}
        onBrief={() => backToBrief(x)}
      />
    ) : undefined

  const page = x && xm && xc && (
    <MissionPage
      m={xm}
      c={xc}
      who=""
      coin={bot}
      view={{
        tab,
        revs: [],
        made: learn ? x.formats.map(formatName) : [KINDS[xm.kind].outs[0]],
        making: x.making ? formatName(x.making) : "",
        picked,
        feed: x.stage === "reading" ? feedFrom(x) : undefined,
        missed: canMiss,
        form,
        busy: inHand,
      }}
      act={{
        onTab: setTab,
        onPick: (k, i) => setPicked({ ...picked, [k]: i }),
        onMake: (name) => make(x, name),
        onSource: openSource,
        onProfile,
        onBack: () => {
          setSheet("")
          setTab("")
          onOpen(undefined)
        },
        onSheet: (s) => (s === "models" ? setChooser(true) : setSheet(s)),
        onClaim: (id) => {
          setClaimId(id)
          setSheet("claim")
        },
        onPatch: () => undefined,
        onBrief: () => undefined,
        onScope: () => undefined,
        onRetry: () => tryAgain(x),
        say: tell,
      }}
    />
  )

  const body = !host ? null : open && !x && !gone ? null : x ? page : home

  // --- sheets -------------------------------------------------------------------------------
  const own = models.menu?.model
  const anyModel = info?.research?.models !== false
  const over = (
    <>
      {x && xm && xc && (
        <Sheets
          m={xm}
          c={xc}
          sheet={sheet}
          claimId={claimId}
          coin={bot}
          share={{
            days: sharing.days,
            incl: sharing.incl,
            include:
              x.type === "verify"
                ? "the searches"
                : x.type === "visit"
                  ? "your diets, budget and notes"
                  : "",
            links: (shares ?? []).map((r): ShareLink => ({
              id: r.id,
              days: r.days,
              made: dayWords(r.createdAt, now).toLowerCase(),
              left: expiresLine(r.expiresAt),
            })),
            making: linking,
            change: (c) => changeShare(x, c),
            copy: (l) => {
              const row = (shares ?? []).find((r) => r.id === l.id)
              if (row) copy(row.link, "Link copied")
            },
          }}
          missed={{
            ...missed,
            on: canMiss && !x.pending,
            sugg: x.suggestions,
            room: missedRoom(x),
            change: (change) => setMissed((was) => ({ ...was, ...change })),
          }}
          models={[]}
          rewrite={canRewrite && !x.pending}
          act={{
            onSheet: (s) => {
              if (s === "models") {
                setSheet("")
                setChooser(true)
              } else setSheet(s)
            },
            onCopy: () => {
              setSheet("")
              copy(markdownOf(x, xc), "Copied as Markdown")
            },
            onSource: openSource,
            onMore: (questions) => more(x, questions),
            onModel: () => undefined,
            onDelete: () => deleteIt(x),
            say: tell,
          }}
        />
      )}
      <Presence>
        {chooser && x && (
          <BottomSheet
            label="Rewrite with another model"
            onClose={() => setChooser(false)}
            className="h-[min(640px,85dvh)]"
          >
            <ModelChooser
              botName={bot.name}
              face={<BotCoin face={bot.face} label={bot.name} size={32} still />}
              title="Rewrite with another model"
              none={{
                title: `${bot.name}’s own model`,
                line: anyModel
                  ? "Same sources and claims, written again"
                  : `Its Gots plugin rewrites with ${bot.name}’s own model only`,
              }}
              menu={
                anyModel
                  ? models.menu
                  : models.menu && { model: own, provider: models.menu.provider, providers: [] }
              }
              catalog={models.catalog}
              recent={models.own ? [models.own] : []}
              onPick={(pick) => writeAgain(x, pick)}
              onRefresh={models.refresh}
              onClose={() => setChooser(false)}
            />
          </BottomSheet>
        )}
      </Presence>
    </>
  )

  return {
    body,
    over,
    dock: undefined,
    wide: "scroll" as const,
    /** Missions that wait on the person, for the sidebar's line. */
    needs: needs.length,
    /** Missions being read or written. */
    working: working.length,
  }
}

interface Held {
  key: string
  missions?: HostMission[]
  details: Record<string, HostMission>
  unavailable: string
  failed?: boolean
}

/** What each host last said, so coming back to Research draws at once. */
const heldByHost = new Map<string, Held>()

/**
 * The bot's missions, read while Research shows: once a minute, and every few seconds while one is
 * being worked on. A delivered mission, or the one open, is read on its own (with its ledger and
 * what it came back with) once, and again when the host says it changed.
 */
function useMissions(
  host: HostConnection | undefined,
  onScreen: boolean,
  open: string | undefined,
) {
  const key = host ? `${host.baseUrl}\n${host.apiKey}` : ""
  const [held, setHeldState] = useState<Held | undefined>(() => heldByHost.get(key))
  const setHeld = (change: (was: Held) => Held) =>
    setHeldState((was) => {
      const base =
        was?.key === key ? was : (heldByHost.get(key) ?? { key, details: {}, unavailable: "" })
      const next = change(base)
      heldByHost.set(key, next)
      return next
    })
  const [round, setRound] = useState(0)
  const mine = held?.key === key ? held : heldByHost.get(key)
  const busy = (mine?.missions ?? []).some((m) => isWorking(m) || Boolean(m.pending))
  const reading = useRef(false)
  const step = useEffectEvent(async () => {
    if (!host || reading.current) return
    reading.current = true
    try {
      const list = await listMissions(host, AbortSignal.timeout(READ_TIMEOUT_MS))
      const details = mine?.details ?? {}
      const stale = list.missions.filter(
        (m) =>
          (m.stage === "delivered" || m.id === open) && details[m.id]?.updatedAt !== m.updatedAt,
      )
      const fresh: Record<string, HostMission> = {}
      for (let i = 0; i < stale.length; i += 4) {
        const reads = await Promise.allSettled(
          stale
            .slice(i, i + 4)
            .map((m) => readMission(host, m.id, AbortSignal.timeout(READ_TIMEOUT_MS))),
        )
        for (const r of reads) if (r.status === "fulfilled") fresh[r.value.id] = r.value
      }
      setHeld((was) => ({
        ...was,
        missions: list.missions,
        unavailable: list.unavailable,
        details: { ...was.details, ...fresh },
        failed: false,
      }))
    } catch {
      setHeld((was) => ({ ...was, failed: true }))
    } finally {
      reading.current = false
    }
  })
  useEffect(() => {
    if (!host || !onScreen) return
    let gone = false
    let timer: number | undefined
    const tick = async () => {
      if (document.visibilityState === "visible") await step()
      if (!gone) timer = window.setTimeout(() => void tick(), busy ? HOST_WORK_MS : LIST_MS)
    }
    void tick()
    return () => {
      gone = true
      window.clearTimeout(timer)
    }
  }, [host, key, onScreen, busy, round, open])
  return {
    missions: mine?.missions,
    details: mine?.details ?? {},
    unavailable: mine?.unavailable ?? "",
    failed: Boolean(mine?.failed),
    reread: () => setRound((n) => n + 1),
    /** A mission as the host just answered with it: the list keeps its old stamp, so it's read again. */
    put: (m: HostMission) =>
      setHeld((was) => ({
        ...was,
        missions: was.missions?.some((z) => z.id === m.id)
          ? was.missions.map((z) => (z.id === m.id ? { ...m, updatedAt: z.updatedAt } : z))
          : [m, ...(was.missions ?? [])],
        // Kept beside what was read, but stamped as old, so the next round reads it whole again.
        details: {
          ...was.details,
          [m.id]: { ...was.details[m.id], ...m, updatedAt: was.details[m.id]?.updatedAt ?? -1 },
        },
      })),
    drop: (id: string) =>
      setHeld((was) => ({ ...was, missions: was.missions?.filter((m) => m.id !== id) })),
  }
}
