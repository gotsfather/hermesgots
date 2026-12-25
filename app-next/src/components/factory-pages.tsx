/**
 * The Factory's own pages: one item from its issue to its merge, the settings that say how far it
 * may go, the inbox, the scorecard, and what it proposes to do better.
 */
import {
  BellRingIcon,
  BotIcon,
  CircleDotIcon,
  CloudIcon,
  CopyIcon,
  GaugeIcon,
  GitMergeIcon,
  HandIcon,
  KanbanIcon,
  LockIcon,
  MessageCircleQuestionIcon,
  PlayIcon,
  RadioIcon,
  RefreshCwIcon,
  ScissorsIcon,
  ShieldCheckIcon,
  SparklesIcon,
  SquareStackIcon,
  Undo2Icon,
  UserIcon,
  WalletIcon,
  type LucideIcon,
} from "lucide-react"
import { useState, type ReactNode } from "react"

import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"
import {
  AGREED,
  ALL_STOPS,
  BY_PROJECT,
  FIRST_STOPS,
  INBOX,
  ITEM_PAGES,
  LACKS,
  LACK_ITEMS,
  PRACTICE,
  PROJECTS,
  PROPOSALS,
  PROPOSAL_DIFF,
  PROTECTED,
  SCORE,
  TRIED,
  WEEKS,
  projectOf,
  type ItemPage,
  type ItemStart,
  type Suggestion,
} from "./factory-data"
import {
  AgreeStrip,
  Block,
  Card,
  CountBars,
  ItemLine,
  Meter,
  OpenRow,
  ProjectCoin,
  Proof,
  Ref,
  Rows,
  Stepper,
  Steps,
  Verdict,
  WeekBars,
} from "./factory-parts"
import { Acts, INPUT, PageSheet, PillButton, SheetField, type Act } from "./page-frame"
import { useDevice } from "./responsive"
import { EmptyState, FilterChips, GREEN_SOFT, GREEN_TEXT, LineDiff, toneText } from "./work-marks"

type Say = (t: string) => void

/** A page's icon in a row, on its own plate. */
function Plate({ icon: Icon, tone }: { icon: LucideIcon; tone?: "info" | "danger" | "green" }) {
  return (
    <span
      className={cn(
        "inline-flex size-10 shrink-0 items-center justify-center rounded-xl",
        tone === "info"
          ? "bg-info/10 text-info"
          : tone === "danger"
            ? "bg-destructive/10 text-destructive-ink"
            : tone === "green"
              ? cn(GREEN_SOFT, GREEN_TEXT)
              : "bg-muted text-muted-foreground",
      )}
    >
      <Icon aria-hidden className="size-5" />
    </span>
  )
}

/** Side by side on a desktop, one under the other below it. */
function Split({ aside, children }: { aside: ReactNode; children: ReactNode }) {
  const desktop = useDevice() === "desktop"
  return (
    <div className={cn("grid gap-7", desktop && "grid-cols-[minmax(0,1fr)_320px]")}>
      <div className="flex min-w-0 flex-col gap-7">{children}</div>
      <div className="flex min-w-0 flex-col gap-7">{aside}</div>
    </div>
  )
}

/* ---------- One item ---------- */

export function ItemView({ start, onSay }: { start: ItemStart; onSay: Say }) {
  const page: ItemPage = ITEM_PAGES[start]
  const w = page.work
  const first = start === "item" || start === "stalled"
  return (
    <div className="flex flex-col gap-7">
      <ItemLine stops={first ? FIRST_STOPS : ALL_STOPS} at={page.at} tone={page.tone} />
      <Split
        aside={
          <>
            <Block title="Details">
              <Rows>
                {page.facts.map((f) =>
                  f.say ? (
                    <OpenRow
                      key={f.k}
                      title={f.k}
                      end={<span className="text-[15px] text-muted-foreground">{f.v}</span>}
                      onClick={() => onSay(f.say ?? "")}
                    />
                  ) : (
                    <OpenRow
                      key={f.k}
                      title={f.k}
                      end={
                        <span className="text-[15px] text-muted-foreground tabular-nums">
                          {f.v}
                        </span>
                      }
                    />
                  ),
                )}
                {w.diff && (
                  <OpenRow title="Size" end={<LineDiff {...w.diff} className="text-[13px]" />} />
                )}
              </Rows>
            </Block>
          </>
        }
      >
        <Verdict
          tone={page.tone}
          headline={page.headline}
          line={page.line}
          acts={page.acts.map((a) => ({ t: a.t, dark: a.dark, go: () => onSay(a.say) }))}
        />
        {page.outside && (
          <Block title={`${page.outside.who} wrote`}>
            <Card>
              <p className="text-[15px] leading-relaxed whitespace-pre-line">{page.outside.text}</p>
            </Card>
          </Block>
        )}
        {page.proof && (
          <Block title="Proof">
            <Proof rows={page.proof} />
          </Block>
        )}
        <Block title={start === "comments" ? "Comments" : "What happened"}>
          <Steps steps={page.steps} />
        </Block>
      </Split>
    </div>
  )
}

/* ---------- Switched off, and settings ---------- */

/** The place before anything is switched on: what it does, in one drawn line, and one button. */
export function OffView({ onStart }: { onStart: () => void }) {
  const stops: { icon: LucideIcon; t: string }[] = [
    { icon: CircleDotIcon, t: "You label an issue" },
    { icon: BotIcon, t: "Hermes builds it" },
    { icon: GitMergeIcon, t: "You merge" },
  ]
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-9 py-10 text-center">
      <ol className="grid w-full grid-cols-3">
        {stops.map((s, i) => (
          <li key={s.t} className="relative flex flex-col items-center gap-3 px-1">
            {i > 0 && (
              <span aria-hidden className="absolute top-7 right-1/2 h-[3px] w-full bg-border" />
            )}
            <span
              className={cn(
                "relative z-10 inline-flex size-14 items-center justify-center rounded-full ring-8 ring-background",
                i === 1
                  ? cn("bg-primary text-background dark:bg-success")
                  : "bg-muted text-foreground",
              )}
            >
              <s.icon aria-hidden className="size-6" />
            </span>
            <span className="text-sm font-medium text-balance">{s.t}</span>
          </li>
        ))}
      </ol>
      <h2 className="text-[26px] leading-tight font-semibold tracking-tight text-balance">
        Issues in, pull requests out
      </h2>
      <PillButton dark size={48} className="px-7 text-base" onClick={onStart}>
        Pick a project
      </PillButton>
    </div>
  )
}

export function SettingsView({
  phase,
  onGo,
  onSay,
}: {
  phase: number
  onGo: (view: "events" | "rules" | "sources") => void
  onSay: Say
}) {
  const [on, setOn] = useState<string[]>(phase > 1 ? PROJECTS.map((p) => p.id) : ["gots"])
  const [each, setEach] = useState<Record<string, number>>(
    Object.fromEntries(PROJECTS.map((p) => [p.id, p.atOnce])),
  )
  const [all, setAll] = useState(3)
  const [usage, setUsage] = useState(80)
  return (
    <div className="flex w-full max-w-[720px] flex-col gap-7">
      <Block title="Projects">
        <Rows>
          {PROJECTS.map((p) => {
            const live = on.includes(p.id)
            return (
              <div key={p.id}>
                <label className="flex min-h-[60px] items-center gap-3 px-4 py-2.5">
                  <ProjectCoin id={p.id} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-medium">{p.name}</span>
                    <span className="block truncate font-mono text-xs text-muted-foreground">
                      {p.repo}
                    </span>
                  </span>
                  <Switch
                    checked={live}
                    aria-label={p.name}
                    onCheckedChange={(next) => {
                      setOn(next ? [...on, p.id] : on.filter((x) => x !== p.id))
                      onSay(next ? `${p.name} is on` : `${p.name} is off. Running work finishes.`)
                    }}
                  />
                </label>
                {live && (
                  <div className="flex items-center justify-between gap-3 py-1 pr-4 pb-2.5 pl-[68px]">
                    <span className="text-sm text-muted-foreground">At once</span>
                    <Stepper
                      label={`${p.name} at once`}
                      value={each[p.id]}
                      min={1}
                      max={5}
                      onChange={(v) => setEach({ ...each, [p.id]: v })}
                    />
                  </div>
                )}
              </div>
            )
          })}
        </Rows>
      </Block>
      <Block title="Limits">
        <Rows>
          <OpenRow
            lead={<Plate icon={SquareStackIcon} />}
            title="At once, in all"
            end={<Stepper label="At once, in all" value={all} min={1} max={10} onChange={setAll} />}
          />
          <OpenRow
            lead={<Plate icon={GaugeIcon} />}
            title="Stop at"
            sub="of your weekly usage"
            end={
              <Stepper
                label="Stop at"
                value={usage}
                min={50}
                max={100}
                step={10}
                unit="%"
                onChange={setUsage}
              />
            }
          />
        </Rows>
      </Block>
      {phase > 1 && (
        <Block title="How far it goes">
          <Rows>
            <OpenRow
              lead={<Plate icon={RadioIcon} tone="green" />}
              title="Hears changes"
              sub="Live"
              subTone="green"
              onClick={() => onGo("events")}
            />
            {phase > 3 && (
              <OpenRow
                lead={<Plate icon={GitMergeIcon} />}
                title="Merging"
                sub="You merge"
                onClick={() => onGo("rules")}
              />
            )}
            {phase > 4 && (
              <OpenRow
                lead={<Plate icon={KanbanIcon} />}
                title="Sources"
                sub="GitHub, Jira, Linear"
                onClick={() => onGo("sources")}
              />
            )}
          </Rows>
        </Block>
      )}
    </div>
  )
}

/* ---------- How it hears about changes ---------- */

const HEARD = [
  { t: "New comment on #429", at: "2 min" },
  { t: "Checks failed on #433", at: "9 min" },
  { t: "#412 labelled Ready", at: "14 min" },
  { t: "#425 merged", at: "2h" },
]

export function EventsView({
  down,
  onSetup,
  onSay,
}: {
  down?: boolean
  onSetup: () => void
  onSay: Say
}) {
  return (
    <div className="flex w-full max-w-[720px] flex-col gap-7">
      <Verdict
        tone={down ? "danger" : "green"}
        headline={down ? "GitHub can’t reach your host" : "Live"}
        line={
          down
            ? "Nothing is lost. It looks every 3 minutes until this works."
            : "GitHub tells your host the moment something changes."
        }
        acts={
          down
            ? [
                { t: "Try again", dark: true, go: () => onSay("Asked GitHub to send a test") },
                { t: "Change how", go: onSetup },
              ]
            : [
                { t: "Send a test", dark: true, go: () => onSay("The test arrived in 0.4 s") },
                { t: "Change how", go: onSetup },
              ]
        }
      />
      <Block title={down ? "Last heard" : "Heard lately"}>
        <Rows>
          {(down ? HEARD.slice(3) : HEARD).map((e) => (
            <OpenRow
              key={e.t}
              title={e.t}
              end={<span className="text-xs text-muted-foreground tabular-nums">{e.at}</span>}
            />
          ))}
          <OpenRow
            lead={<Plate icon={RefreshCwIcon} />}
            title="Safety check"
            sub={down ? "Every 3 minutes" : "Every 30 minutes, in case one is missed"}
          />
        </Rows>
      </Block>
    </div>
  )
}

const WAYS = [
  {
    id: "tunnel",
    icon: CloudIcon,
    t: "Through a tunnel",
    sub: "Live. Tailscale or Cloudflare opens one address.",
  },
  {
    id: "open",
    icon: BellRingIcon,
    t: "Straight to your host",
    sub: "Live. Your host needs a public address.",
  },
  {
    id: "look",
    icon: RefreshCwIcon,
    t: "Keep looking",
    sub: "Every 3 minutes. Nothing to set up.",
  },
] as const

export function EventsSheet({ onClose, onSay }: { onClose: () => void; onSay: Say }) {
  const [way, setWay] = useState<string>("tunnel")
  return (
    <PageSheet
      title="How should it hear?"
      onClose={onClose}
      foot={
        <PillButton
          dark
          wide
          onClick={() => {
            onClose()
            onSay(
              way === "look" ? "It looks every 3 minutes" : "Waiting for GitHub’s first message",
            )
          }}
        >
          {way === "look" ? "Use this" : "Connect GitHub"}
        </PillButton>
      }
    >
      <Choices label="How it hears" value={way} onChange={setWay} rows={WAYS} />
    </PageSheet>
  )
}

/** One choice of a few, each with its icon and a line. */
function Choices({
  label,
  value,
  rows,
  onChange,
}: {
  label: string
  value: string
  rows: readonly { id: string; icon: LucideIcon; t: string; sub: string; locked?: boolean }[]
  onChange: (id: string) => void
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-col gap-2.5 p-0.5">
      {rows.map((r) => {
        const on = r.id === value
        return (
          <button
            key={r.id}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={r.locked}
            onClick={() => onChange(r.id)}
            className={cn(
              "flex min-h-[72px] items-center gap-3 rounded-3xl bg-card p-4 text-left",
              on ? "ring-2 ring-foreground" : "ring-1 ring-border",
              !r.locked && "hover:bg-accent",
            )}
          >
            <Plate icon={r.locked ? LockIcon : r.icon} />
            <span className="min-w-0 flex-1">
              <span
                className={cn(
                  "block text-[15px] font-semibold",
                  r.locked && "text-muted-foreground",
                )}
              >
                {r.t}
              </span>
              <span className="block text-[13px] text-muted-foreground">{r.sub}</span>
            </span>
            <span
              aria-hidden
              className={cn(
                "size-5 shrink-0 rounded-full",
                on ? "border-[6px] border-foreground" : "border-2 border-muted-foreground/40",
              )}
            />
          </button>
        )
      })}
    </div>
  )
}

/* ---------- Merging ---------- */

export function RulesView({ onPractice, onSay }: { onPractice: () => void; onSay: Say }) {
  const [who, setWho] = useState("you")
  const [lines, setLines] = useState(200)
  const [kept, setKept] = useState<string[]>([...PROTECTED])
  return (
    <div className="flex w-full max-w-[720px] flex-col gap-7">
      <Block title="Who merges">
        <Choices
          label="Who merges"
          value={who}
          onChange={setWho}
          rows={[
            { id: "you", icon: UserIcon, t: "You merge", sub: "It stops at Your review" },
            {
              id: "ok",
              icon: HandIcon,
              t: "You say OK, it merges",
              sub: "It waits for the checks, then merges",
            },
            {
              id: "low",
              icon: SparklesIcon,
              t: "Low-risk work merges itself",
              sub: "Opens at 19 of 20 practice calls",
              locked: true,
            },
          ]}
        />
      </Block>
      <Block title="Practice calls">
        <Rows>
          <OpenRow
            lead={<Plate icon={ShieldCheckIcon} tone="green" />}
            title="17 of 20 matched yours"
            sub="It guesses, you decide"
            onClick={onPractice}
          />
        </Rows>
      </Block>
      <Block title="Low risk means">
        <Rows>
          <OpenRow
            title="Lines, at most"
            end={
              <Stepper
                label="Lines, at most"
                value={lines}
                min={50}
                max={400}
                step={50}
                onChange={setLines}
              />
            }
          />
          <OpenRow
            title="Every check passed"
            end={<LockIcon aria-label="Always" className="size-4 text-muted-foreground" />}
          />
          <OpenRow
            title="A second bot reviewed it"
            end={<LockIcon aria-label="Always" className="size-4 text-muted-foreground" />}
          />
        </Rows>
      </Block>
      <Block title="Always yours">
        <div className="flex flex-wrap gap-2">
          {PROTECTED.map((p) => {
            const on = kept.includes(p)
            return (
              <button
                key={p}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setKept(on ? kept.filter((x) => x !== p) : [...kept, p])
                  if (on) onSay(`${p} is no longer held for you`)
                }}
                className={cn(
                  "inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-medium whitespace-nowrap",
                  on ? "bg-foreground text-background" : "bg-muted text-muted-foreground",
                )}
              >
                <LockIcon aria-hidden className="size-3.5" />
                {p}
              </button>
            )
          })}
        </div>
      </Block>
    </div>
  )
}

const CALL = { merge: "Merge", change: "Change it", hold: "Hold" } as const

export function PracticeView() {
  const right = AGREED.filter(Boolean).length
  return (
    <div className="flex w-full max-w-[720px] flex-col gap-7">
      <Card className="flex flex-col gap-4 p-5">
        <div className="flex items-baseline gap-2.5">
          <span className="text-[44px] leading-none font-semibold tracking-tight tabular-nums">
            {right}
          </span>
          <span className="text-[17px] text-muted-foreground">
            of {AGREED.length} matched yours
          </span>
        </div>
        <AgreeStrip calls={AGREED} />
        <p className="text-sm text-muted-foreground">
          2 more and it can merge low-risk work itself.
        </p>
      </Card>
      <Block title="Latest">
        <Rows>
          {PRACTICE.map((p) => {
            const same = (p.it === "merge") === (p.you === "merge")
            return (
              <OpenRow
                key={p.pr}
                title={p.title}
                sub={`It: ${CALL[p.it]} · You: ${CALL[p.you]}`}
                end={
                  <span
                    className={cn("text-[13px] font-semibold", toneText(same ? "green" : "danger"))}
                  >
                    {same ? "Matched" : "Missed"}
                  </span>
                }
              />
            )
          })}
        </Rows>
      </Block>
    </div>
  )
}

/* ---------- Sources ---------- */

export function SourcesView({
  broken,
  onConnect,
  onSay,
}: {
  broken?: boolean
  onConnect: () => void
  onSay: Say
}) {
  const [trust, setTrust] = useState(true)
  return (
    <div className="flex w-full max-w-[720px] flex-col gap-7">
      {broken && (
        <Verdict
          tone="danger"
          headline="Jira signed you out"
          line="2 items keep going. Nothing new comes in."
          acts={[{ t: "Sign in again", dark: true, go: onConnect }]}
        />
      )}
      <Block title="Where work comes from">
        <Rows>
          <OpenRow
            lead={<Plate icon={CircleDotIcon} tone="green" />}
            title="GitHub"
            sub="3 repositories · label ready-for-agent"
            onClick={() => onSay("Opens GitHub’s settings here")}
          />
          <OpenRow
            lead={<Plate icon={KanbanIcon} tone={broken ? "danger" : "green"} />}
            title="Jira"
            sub={broken ? "Signed out 20 min ago" : "Project HOME · column Ready"}
            subTone={broken ? "danger" : undefined}
            onClick={onConnect}
          />
          <OpenRow
            lead={<Plate icon={SquareStackIcon} />}
            title="Linear"
            sub="Not connected"
            end={
              <PillButton size={38} onClick={() => onSay("Opens Linear’s sign-in")}>
                Connect
              </PillButton>
            }
          />
        </Rows>
      </Block>
      <Block title="People outside your team">
        <Rows>
          <label className="flex min-h-[60px] items-center gap-3 px-4 py-2.5">
            <Plate icon={ShieldCheckIcon} />
            <span className="min-w-0 flex-1 text-[15px] font-medium">Hold until I’ve read it</span>
            <Switch
              checked={trust}
              onCheckedChange={setTrust}
              aria-label="Hold until I’ve read it"
            />
          </label>
        </Rows>
      </Block>
    </div>
  )
}

export function ConnectSheet({ onClose, onSay }: { onClose: () => void; onSay: Say }) {
  const [project, setProject] = useState("HOME")
  const [column, setColumn] = useState("ready")
  return (
    <PageSheet
      title="Jira"
      sub="home.atlassian.net"
      onClose={onClose}
      foot={
        <PillButton
          dark
          wide
          onClick={() => {
            onClose()
            onSay("Jira is on. 3 items are in the inbox.")
          }}
        >
          Turn on
        </PillButton>
      }
    >
      <SheetField label="Jira project">
        <input className={INPUT} value={project} onChange={(e) => setProject(e.target.value)} />
      </SheetField>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Take work from</span>
        <FilterChips
          label="Take work from"
          value={column}
          onChange={setColumn}
          items={[
            { key: "backlog", name: "Backlog" },
            { key: "ready", name: "Ready" },
            { key: "todo", name: "To do" },
          ]}
        />
      </div>
      <Block title="It keeps Jira in step">
        <Rows>
          {[
            ["Building", "In progress"],
            ["Your review", "In review"],
            ["Merged", "Done"],
          ].map(([here, there]) => (
            <OpenRow
              key={here}
              title={here}
              end={<span className="text-[15px] text-muted-foreground">{there}</span>}
            />
          ))}
        </Rows>
      </Block>
    </PageSheet>
  )
}

/* ---------- The inbox ---------- */

const PICK: Record<
  Suggestion["pick"],
  { icon: LucideIcon; t: string; did: string; tone?: "info" | "green" }
> = {
  start: { icon: PlayIcon, t: "Start", did: "is in Ready", tone: "green" },
  split: { icon: ScissorsIcon, t: "Split", did: "is now 4 smaller items" },
  ask: { icon: MessageCircleQuestionIcon, t: "Ask", did: "has your question on it" },
  twin: { icon: CopyIcon, t: "Close", did: "is closed as a copy" },
  read: { icon: ShieldCheckIcon, t: "Read", did: "", tone: "info" },
}

export function InboxView({ onRead, onSay }: { onRead: () => void; onSay: Say }) {
  const desktop = useDevice() === "desktop"
  const [left, setLeft] = useState(INBOX)
  const drop = (s: Suggestion, words: string) => {
    setLeft((all) => all.filter((x) => x.id !== s.id))
    onSay(words)
  }
  if (!left.length)
    return (
      <EmptyState icon={<CircleDotIcon aria-hidden />} className="py-16">
        Inbox clear
      </EmptyState>
    )
  return (
    <ul className="flex w-full max-w-[820px] flex-col gap-3">
      {left.map((s) => {
        const p = PICK[s.pick]
        const act = () => (s.pick === "read" ? onRead() : drop(s, `${s.ref} ${p.did}`))
        const acts: Act[] = [
          { t: p.t, dark: true, label: `${p.t}: ${s.title}`, go: act },
          { t: "Skip", label: `Skip: ${s.title}`, go: () => drop(s, `Skipped ${s.ref}`) },
        ]
        return (
          <li
            key={s.id}
            className={cn(
              "flex gap-3 rounded-3xl bg-card p-4 ring-1",
              s.pick === "read" ? "ring-info/35" : "ring-border",
              desktop ? "items-center" : "flex-col",
            )}
          >
            <span className="flex min-w-0 flex-1 items-start gap-3">
              <Plate icon={p.icon} tone={p.tone} />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex items-center gap-2">
                  <Ref source={s.source}>{s.ref}</Ref>
                  <ProjectCoin id={s.project} size={18} />
                </span>
                <span className="text-[17px] leading-snug font-semibold text-pretty">
                  {s.title}
                </span>
                <span className="text-sm text-muted-foreground">{s.why}</span>
              </span>
            </span>
            <Acts size={desktop ? 38 : 44} acts={acts} />
          </li>
        )
      })}
    </ul>
  )
}

/* ---------- The scorecard ---------- */

const RANGES = [
  { key: "month", name: "This month" },
  { key: "quarter", name: "3 months" },
  { key: "all", name: "All time" },
] as const

export function ScoreView({
  early,
  over,
  onLack,
  onSay,
}: {
  /** Too little finished work to call a trend. */
  early?: boolean
  /** The month's budget is used up. */
  over?: boolean
  onLack: () => void
  onSay: Say
}) {
  const phone = useDevice() === "phone"
  const [range, setRange] = useState<(typeof RANGES)[number]["key"]>("month")
  const tiles = early
    ? [
        { k: "Finished", v: "2", sub: "of 3 started" },
        { k: "Cost so far", v: "$3.10", sub: "all work" },
        { k: "Your touches", v: "5", sub: "in all" },
        { k: "Undone later", v: "0", sub: "of 2 merged" },
      ]
    : SCORE
  return (
    <div className="flex flex-col gap-7">
      {over && (
        <Verdict
          tone="info"
          headline="December’s budget is used"
          line="2 items finish. New work waits for January."
          acts={[
            { t: "Add $20", dark: true, go: () => onSay("December’s budget is now $80") },
            { t: "Leave it", go: () => onSay("New work starts on 1 January") },
          ]}
        />
      )}
      {!early && (
        <FilterChips label="Period" items={[...RANGES]} value={range} onChange={setRange} />
      )}
      <dl className={cn("grid gap-3", phone ? "grid-cols-2" : "grid-cols-4")}>
        {tiles.map((t) => (
          <Card key={t.k} className="flex flex-col gap-1">
            <dt className="text-[13px] font-medium text-muted-foreground">{t.k}</dt>
            <dd className="flex flex-col gap-1">
              <span className="flex flex-wrap items-baseline gap-x-2">
                <span
                  className={cn(
                    "leading-none font-semibold tracking-tight",
                    phone ? "text-[30px]" : "text-[36px]",
                  )}
                >
                  {t.v}
                </span>
                {"better" in t && t.better && (
                  <span className={cn("text-[13px] font-semibold", GREEN_TEXT)}>{t.better}</span>
                )}
              </span>
              <span className="text-[13px] text-muted-foreground">{t.sub}</span>
            </dd>
          </Card>
        ))}
      </dl>
      {early ? (
        <Card className="flex flex-col gap-3 p-5">
          <span className="text-[17px] font-semibold">Trends start at 10 finished items</span>
          <Meter label="Finished items" value={2} max={10} />
          <span className="text-sm text-muted-foreground">8 to go</span>
        </Card>
      ) : (
        <div className={cn("grid gap-7", !phone && "grid-cols-2")}>
          <Block title="Merged each week">
            <Card>
              <WeekBars weeks={WEEKS} />
            </Card>
          </Block>
          <Block title="Where it gets stuck">
            <Card className="py-2.5">
              <CountBars rows={LACKS} onOpen={onLack} />
            </Card>
          </Block>
          <Block title="By project">
            <Card className="flex flex-col gap-4">
              {BY_PROJECT.map((b) => (
                <div key={b.id} className="flex items-center gap-3">
                  <ProjectCoin id={b.id} size={28} />
                  <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <span className="flex justify-between gap-3 text-sm">
                      <span className="truncate">{projectOf(b.id).name}</span>
                      <span className="text-muted-foreground tabular-nums">
                        {b.done} of {b.of}
                      </span>
                    </span>
                    <Meter label={`${projectOf(b.id).name} finished`} value={b.done} max={b.of} />
                  </span>
                </div>
              ))}
            </Card>
          </Block>
          <Block title="December’s budget">
            <Card className="flex flex-col gap-3">
              <span className="flex items-baseline gap-2">
                <span className="text-[26px] leading-none font-semibold tabular-nums">
                  {over ? "$60" : "$42"}
                </span>
                <span className="text-sm text-muted-foreground">of $60</span>
              </span>
              <Meter
                label="December’s budget"
                value={over ? 60 : 42}
                max={60}
                tone={over ? "info" : "green"}
              />
              <PillButton
                size={44}
                className="self-start"
                onClick={() => onSay("Opens the budget")}
              >
                <WalletIcon aria-hidden className="size-4" />
                Change
              </PillButton>
            </Card>
          </Block>
        </div>
      )}
    </div>
  )
}

/** The items behind one reason, and the change that would settle it. */
export function LackView({ onFix, onSay }: { onFix?: () => void; onSay: Say }) {
  return (
    <div className="flex w-full max-w-[720px] flex-col gap-7">
      <Verdict
        tone="info"
        headline="4 items needed a server it couldn’t start"
        line="$8.63 spent before it gave up."
        acts={[
          {
            t: "Fix the cause",
            dark: true,
            go: onFix ?? (() => onSay("Opens a session to fix it")),
          },
          { t: "Try all 4 again", go: () => onSay("4 items are back in Ready") },
        ]}
      />
      <Block title="The items">
        <Rows>
          {LACK_ITEMS.map((i) => (
            <OpenRow
              key={i.ref}
              title={i.title}
              sub={i.ref}
              end={<span className="text-sm text-muted-foreground tabular-nums">{i.cost}</span>}
              onClick={() => onSay(`Opens ${i.ref}`)}
            />
          ))}
        </Rows>
      </Block>
    </div>
  )
}

/* ---------- Getting better ---------- */

export function ImproveView({
  empty,
  onOpen,
  onTried,
}: {
  empty?: boolean
  onOpen: () => void
  onTried: () => void
}) {
  const [top, ...rest] = PROPOSALS
  if (empty)
    return (
      <EmptyState
        icon={<SparklesIcon aria-hidden />}
        className="py-16"
        action={
          <PillButton size={44} onClick={onTried}>
            See what it tried
          </PillButton>
        }
      >
        Nothing worth changing this week
      </EmptyState>
    )
  return (
    <Split
      aside={
        <>
          <Block title="After that">
            <Rows>
              {rest.map((p) => (
                <OpenRow key={p.id} title={p.title} sub={p.why} onClick={onOpen} />
              ))}
            </Rows>
          </Block>
          <Rows>
            <OpenRow
              lead={<Plate icon={Undo2Icon} />}
              title="What it tried"
              sub="1 kept, 1 undone"
              onClick={onTried}
            />
          </Rows>
        </>
      }
    >
      <section className="flex flex-col gap-5 rounded-3xl bg-merged/10 p-5 md:p-7">
        <span className="inline-flex size-11 items-center justify-center rounded-full bg-merged text-background">
          <SparklesIcon aria-hidden className="size-5" />
        </span>
        <div>
          <h2 className="text-[26px] leading-tight font-semibold tracking-tight text-balance">
            {top.title}
          </h2>
          <p className="mt-1.5 text-[15px] text-foreground/80">{top.why}</p>
        </div>
        <Acts size={44} acts={[{ t: "See the change", dark: true, go: onOpen }]} />
      </section>
    </Split>
  )
}

export function ProposalView({ onSay }: { onSay: Say }) {
  const p = PROPOSALS[0]
  return (
    <Split
      aside={
        <Block title="Why">
          <Rows>
            {LACK_ITEMS.map((i) => (
              <OpenRow
                key={i.ref}
                title={i.title}
                sub={i.ref}
                onClick={() => onSay(`Opens ${i.ref}`)}
              />
            ))}
          </Rows>
        </Block>
      }
    >
      <Verdict
        tone="merged"
        headline={p.title}
        line="One change, measured over the next 10 items."
        acts={[
          { t: "Open pull request", dark: true, go: () => onSay("Opened #434. You merge it.") },
          { t: "No thanks", go: () => onSay("Dropped. It won’t suggest this again.") },
        ]}
      />
      <Block title={p.file}>
        <pre className="overflow-hidden rounded-3xl bg-card py-3 font-mono text-[13px] leading-relaxed ring-1 ring-border">
          {PROPOSAL_DIFF.map((l) => (
            <span
              key={l.t}
              className={cn(
                "block px-4 [overflow-wrap:anywhere] whitespace-pre-wrap",
                l.kind === "add" ? cn(GREEN_SOFT, GREEN_TEXT) : "text-muted-foreground",
              )}
            >
              {l.kind === "add" ? "+ " : "  "}
              {l.t}
            </span>
          ))}
        </pre>
      </Block>
    </Split>
  )
}

const VERDICT = {
  kept: { t: "Kept", tone: "green" },
  undone: { t: "Undone", tone: "danger" },
  early: { t: "Too early", tone: "muted" },
} as const

export function TriedView() {
  return (
    <ul className="flex w-full max-w-[720px] flex-col gap-3">
      {TRIED.map((t) => {
        const v = VERDICT[t.verdict]
        const top = Math.max(t.before, t.after)
        return (
          <li key={t.id}>
            <Card className="flex flex-col gap-3.5">
              <div className="flex items-start justify-between gap-3">
                <span className="text-[17px] leading-snug font-semibold text-pretty">
                  {t.title}
                </span>
                <span
                  className={cn("shrink-0 text-[13px] leading-6 font-semibold", toneText(v.tone))}
                >
                  {v.t}
                </span>
              </div>
              <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 text-[13px]">
                <span className="col-span-3 text-muted-foreground">{t.what}</span>
                {(
                  [
                    ["Before", t.before, "bg-muted-foreground/40"],
                    [
                      "After",
                      t.after,
                      t.verdict === "kept"
                        ? "bg-success"
                        : t.verdict === "undone"
                          ? "bg-destructive"
                          : "bg-foreground/60",
                    ],
                  ] as const
                ).map(([k, n, fill]) => (
                  <div key={k} className="contents">
                    <span>{k}</span>
                    <span
                      aria-hidden
                      className={cn("h-2.5 rounded-full", fill)}
                      style={{ width: `${(n / top) * 100}%` }}
                    />
                    <span className="text-right font-semibold tabular-nums">{n}</span>
                  </div>
                ))}
              </div>
            </Card>
          </li>
        )
      })}
    </ul>
  )
}
