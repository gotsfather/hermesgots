/**
 * Settings › Developer › Speed test, as drawn: the latest test's figures compared provider by
 * provider, the form that starts a new one, the earlier tests, and a contestant's sessions in a
 * sheet. Everything it shows comes from the props; `speed-test-settings.tsx` reads the host.
 */
import {
  BotIcon,
  CheckIcon,
  CircleAlertIcon,
  ListOrderedIcon,
  MinusIcon,
  PlusIcon,
  TimerIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react"
import type { ReactNode } from "react"

import type { ModelMenu } from "@/chat-next/api"
import { SettingsRow, SettingsSection } from "@/components/profile-parts"
import { ProviderMark } from "@/components/provider-marks"
import { Segmented } from "@/components/segmented"
import { BottomSheet } from "@/components/sheets"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import type { ModelChoice } from "@/lib/db"
import {
  formatCost,
  leader,
  MAX_CONTESTANTS,
  MAX_RUNS,
  METRICS,
  passLeader,
  providerName,
  SESSION_WORDS,
  sessionCount,
  sessionLine,
  stateWords,
  type SpeedContestant,
  type SpeedDraft,
  type SpeedSession,
  type SpeedTest,
  testTitle,
  type Spread,
} from "@/lib/speed-test"
import { momentWords } from "@/lib/format"
import { cn } from "@/lib/utils"

const MODES = [
  { value: "one", label: "One at a time" },
  { value: "side", label: "Side by side" },
] as const

const MOMENT: Intl.DateTimeFormatOptions = {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** One row of a figure: the provider, a bar to scale and the number, with its range beside it. */
function FigureRow({
  menu,
  contestant,
  share,
  value,
  range,
  best,
}: {
  menu: ModelMenu | null | undefined
  contestant: SpeedContestant
  /** The bar's length against the longest, 0 to 1; none draws no bar. */
  share?: number
  value: string
  range?: string
  best: boolean
}) {
  const name = providerName(menu, contestant.provider)
  return (
    <div
      data-speed-row
      className="grid grid-cols-[minmax(0,7.5rem)_1fr_6.25rem] items-center gap-3 py-1.5"
    >
      <span className="flex min-w-0 items-center gap-2">
        <ProviderMark slug={contestant.provider} name={name} className="size-4 shrink-0" />
        <span className="truncate text-sm">{name}</span>
      </span>
      <span className="h-2 rounded-full bg-muted" aria-hidden>
        {share !== undefined && (
          <span
            className="block h-2 rounded-full bg-muted-foreground/60"
            style={{ width: `${Math.max(4, Math.round(share * 100))}%` }}
          />
        )}
      </span>
      <span className="flex flex-col items-end text-right leading-tight">
        <span className={cn("text-sm tabular-nums", best && "font-semibold")}>
          {value}
          {best && <span className="sr-only"> (best)</span>}
        </span>
        {range && (
          <span className="text-[11px] whitespace-nowrap text-muted-foreground tabular-nums">
            {range}
          </span>
        )}
      </span>
    </div>
  )
}

function Figure({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col px-4 py-3">
      <h4 className="pb-1 text-[13px] font-semibold text-muted-foreground">{title}</h4>
      {children}
    </div>
  )
}

const rangeWords = (spread: Spread, words: (n: number) => string) =>
  spread.n > 1 && spread.min !== spread.max
    ? `${words(spread.min)}–${words(spread.max)}`
    : undefined

/** A test's figures, compared provider by provider, and a row per contestant for its sessions. */
export function SpeedResults({
  test,
  menu,
  title,
  onSessions,
  onStop,
  stopping,
  onRemove,
}: {
  test: SpeedTest
  menu: ModelMenu | null | undefined
  /** The caption above the card; none inside a sheet that names the test itself. */
  title?: string
  onSessions: (contestant: number) => void
  onStop?: () => void
  stopping?: boolean
  onRemove?: () => void
}) {
  const { contestants } = test
  const passBest = passLeader(contestants)
  const costs = contestants.map((one) => one.summary.cost_usd)
  const anyCost = costs.some((one) => one != null)
  const maxCost = Math.max(0, ...costs.map((one) => one ?? 0))
  return (
    <div className="flex flex-col gap-3" data-speed-test={test.state}>
      <SettingsSection title={title ?? ""} aside={stateWords(test)}>
        {test.state === "running" && (
          <div className="px-4 pt-4">
            <div
              role="progressbar"
              aria-label="Sessions done"
              aria-valuemin={0}
              aria-valuemax={test.total}
              aria-valuenow={test.done}
              className="h-1.5 overflow-hidden rounded-full bg-muted"
            >
              <span
                className="block h-1.5 rounded-full bg-primary transition-[width] motion-reduce:transition-none"
                style={{ width: `${(test.done / Math.max(1, test.total)) * 100}%` }}
              />
            </div>
          </div>
        )}
        <Figure title="Passed">
          {contestants.map((one, i) => (
            <FigureRow
              key={i}
              menu={menu}
              contestant={one}
              share={test.runs ? one.summary.passed / test.runs : undefined}
              value={`${one.summary.passed} of ${one.summary.done}`}
              best={passBest === i}
            />
          ))}
        </Figure>
        {METRICS.map((metric) => {
          const spreads = contestants.map((one) => one.summary[metric.id])
          if (spreads.every((one) => !one)) return null
          const top = Math.max(...spreads.map((one) => one?.median ?? 0))
          const best = leader(contestants, metric.id, metric.better)
          return (
            <Figure key={metric.id} title={metric.title}>
              {contestants.map((one, i) => {
                const spread = spreads[i]
                return (
                  <FigureRow
                    key={i}
                    menu={menu}
                    contestant={one}
                    share={spread && top ? spread.median / top : undefined}
                    value={spread ? metric.words(spread.median) : "–"}
                    range={spread ? rangeWords(spread, metric.words) : undefined}
                    best={best === i}
                  />
                )
              })}
            </Figure>
          )
        })}
        {anyCost && (
          <Figure title="Cost">
            {contestants.map((one, i) => (
              <FigureRow
                key={i}
                menu={menu}
                contestant={one}
                share={
                  one.summary.cost_usd != null && maxCost
                    ? one.summary.cost_usd / maxCost
                    : undefined
                }
                value={one.summary.cost_usd != null ? formatCost(one.summary.cost_usd) : "–"}
                best={false}
              />
            ))}
          </Figure>
        )}
      </SettingsSection>
      <SettingsSection title="Sessions">
        {contestants.map((one, i) => {
          const name = providerName(menu, one.provider)
          const notes = [
            `${one.summary.done} of ${test.runs} done`,
            one.summary.fell_back ? `${one.summary.fell_back} fell back` : "",
            one.summary.served_as.length ? `served as ${one.summary.served_as.join(", ")}` : "",
          ].filter(Boolean)
          return (
            <ContestantRow
              key={i}
              provider={one.provider}
              name={name}
              model={one.model}
              line={notes.join(" · ")}
              onClick={() => onSessions(i)}
            />
          )
        })}
      </SettingsSection>
      {(onStop || onRemove) && (
        <div className="flex justify-center gap-2">
          {onStop && test.state === "running" && (
            <Button variant="secondary" className="h-11 px-5" onClick={onStop} disabled={stopping}>
              {stopping && <Spinner />}
              Stop test
            </Button>
          )}
          {onRemove && test.state !== "running" && (
            <Button variant="ghost" className="h-11 px-5 text-destructive-ink" onClick={onRemove}>
              <Trash2Icon aria-hidden />
              Delete test
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

/** A provider and model as one row: its mark, the model, the provider under it. */
function ContestantRow({
  provider,
  name,
  model,
  line,
  onClick,
  end,
}: {
  provider: string
  name: string
  model: string
  line?: string
  onClick?: () => void
  end?: ReactNode
}) {
  const body = (
    <>
      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted">
        <ProviderMark slug={provider} name={name} className="size-4.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base">{model}</span>
        <span className="block truncate text-[13px] text-muted-foreground">
          {line ? `${name} · ${line}` : name}
        </span>
      </span>
    </>
  )
  if (!onClick)
    return (
      <div className="flex min-h-[60px] items-center gap-3 py-2 pr-2 pl-4">
        {body}
        {end}
      </div>
    )
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[60px] w-full items-center gap-3 px-4 py-2 text-left hover:bg-accent"
    >
      {body}
    </button>
  )
}

function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  onChange: (n: number) => void
}) {
  const button =
    "inline-flex size-11 items-center justify-center rounded-full hover:bg-accent disabled:opacity-40 disabled:hover:bg-transparent"
  return (
    <span className="flex items-center gap-1" role="group" aria-label={label}>
      <button
        type="button"
        aria-label="Fewer"
        className={button}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
      >
        <MinusIcon className="size-4" aria-hidden />
      </button>
      <span className="w-6 text-center text-base tabular-nums" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        aria-label="More"
        className={button}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
      >
        <PlusIcon className="size-4" aria-hidden />
      </button>
    </span>
  )
}

/** The form that starts a test: who runs it, the contestants, how many sessions, the order. */
export function SpeedForm({
  draft,
  menu,
  suggestions,
  bot,
  onBot,
  onDraft,
  onAdd,
  onStart,
  starting,
  busy,
  error,
}: {
  draft: SpeedDraft
  menu: ModelMenu | null | undefined
  /** The first contestant's model on the host's other providers. */
  suggestions: ModelChoice[]
  /** The bot whose host runs the test, named where there is more than one to pick from. */
  bot?: string
  onBot?: () => void
  onDraft: (draft: SpeedDraft) => void
  onAdd: () => void
  onStart: () => void
  starting?: boolean
  /** A test is running already: one runs at a time. */
  busy?: boolean
  error?: string
}) {
  const full = draft.contestants.length >= MAX_CONTESTANTS
  const count = sessionCount(draft)
  const set = (change: Partial<SpeedDraft>) => onDraft({ ...draft, ...change })
  return (
    <div className="flex flex-col gap-3">
      <SettingsSection
        title="New test"
        aside={count ? plural(count, "session", "sessions") : undefined}
      >
        {bot && onBot && <SettingsRow icon={BotIcon} title="Bot" value={bot} onClick={onBot} />}
        {draft.contestants.map((one, i) => (
          <ContestantRow
            key={`${one.provider}\n${one.model}`}
            provider={one.provider}
            name={providerName(menu, one.provider)}
            model={one.model}
            end={
              <button
                type="button"
                aria-label={`Remove ${providerName(menu, one.provider)}`}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
                onClick={() => set({ contestants: draft.contestants.filter((_, at) => at !== i) })}
              >
                <XIcon className="size-4" aria-hidden />
              </button>
            }
          />
        ))}
        {!full &&
          suggestions.map((one) => (
            <SettingsRow
              key={`${one.provider}\n${one.model}`}
              icon={PlusIcon}
              title={`Add ${providerName(menu, one.provider)}`}
              sub={one.model}
              onClick={() => set({ contestants: [...draft.contestants, one] })}
            />
          ))}
        {!full && (
          <SettingsRow
            icon={PlusIcon}
            title={draft.contestants.length ? "Add another" : "Add a model"}
            onClick={onAdd}
          />
        )}
        <SettingsRow
          icon={ListOrderedIcon}
          title="Sessions each"
          end={
            <Stepper
              label="Sessions each"
              value={draft.runs}
              min={1}
              max={MAX_RUNS}
              onChange={(runs) => set({ runs })}
            />
          }
        />
        <div className="px-4 py-3">
          <Segmented
            label="Order"
            options={MODES}
            value={draft.mode}
            onChange={(mode) => set({ mode })}
          />
        </div>
      </SettingsSection>
      {error && (
        <p role="alert" className="flex items-center gap-2 px-5 text-[13px] text-destructive-ink">
          <CircleAlertIcon className="size-4 shrink-0" aria-hidden />
          {error}
        </p>
      )}
      <Button
        className="h-11 self-center px-6"
        disabled={!draft.contestants.length || starting || busy}
        onClick={onStart}
      >
        {starting ? <Spinner /> : <TimerIcon aria-hidden />}
        Start test
      </Button>
    </div>
  )
}

/** The earlier tests, newest first, each opening its figures. */
export function SpeedHistory({
  tests,
  menu,
  onOpen,
}: {
  tests: SpeedTest[]
  menu: ModelMenu | null | undefined
  onOpen: (id: string) => void
}) {
  if (!tests.length) return null
  return (
    <SettingsSection title="Earlier">
      {tests.map((test) => (
        <SettingsRow
          key={test.id}
          icon={TimerIcon}
          title={testTitle(test, menu)}
          value={`${momentWords(test.created_at * 1000, undefined, MOMENT)} · ${stateWords(test)}`}
          onClick={() => onOpen(test.id)}
        />
      ))}
    </SettingsSection>
  )
}

const SESSION_MARK: Partial<Record<SpeedSession["state"], ReactNode>> = {
  passed: <CheckIcon className="size-4 text-success-ink" aria-hidden />,
  failed: <XIcon className="size-4 text-destructive-ink" aria-hidden />,
  error: <CircleAlertIcon className="size-4 text-destructive-ink" aria-hidden />,
  running: <Spinner />,
  checking: <Spinner />,
}

/** One contestant's sessions, in the order they ran, each with its figures or why it failed. */
export function SessionsSheet({
  contestant,
  menu,
  onClose,
}: {
  contestant: SpeedContestant
  menu: ModelMenu | null | undefined
  onClose: () => void
}) {
  const name = providerName(menu, contestant.provider)
  return (
    <BottomSheet label={`${name} sessions`} onClose={onClose}>
      <p className="truncate px-1 text-lg font-semibold">{contestant.model}</p>
      <p className="-mt-2 truncate px-1 pb-2 text-[13px] text-muted-foreground">{name}</p>
      {(contestant.sessions ?? []).map((one) => {
        const why = one.state === "failed" ? one.check?.split("\n")[0] : one.error
        return (
          <div key={one.n} data-session={one.state} className="flex gap-3 rounded-2xl px-2 py-2.5">
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted text-sm tabular-nums">
              {one.n}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-sm font-medium">
                {SESSION_MARK[one.state]}
                {SESSION_WORDS[one.state]}
                {one.fell_back && (
                  <span className="text-[13px] font-normal text-warning-ink">· fell back</span>
                )}
              </span>
              {sessionLine(one) && (
                <span className="block text-[13px] text-muted-foreground tabular-nums">
                  {sessionLine(one)}
                </span>
              )}
              {why && (
                <span className="mt-0.5 block text-[13px] break-words text-destructive-ink">
                  {why}
                </span>
              )}
            </span>
          </div>
        )
      })}
    </BottomSheet>
  )
}

/** The page's whole drawing, for the screen and its stories alike. */
export function SpeedTestView({
  unsupported,
  latest,
  earlier,
  menu,
  form,
  onSessions,
  onStop,
  stopping,
  onRemove,
  onOpen,
}: {
  /** Why this bot's host can't run a test, said in place of the page. */
  unsupported?: string
  latest?: SpeedTest
  earlier: SpeedTest[]
  menu: ModelMenu | null | undefined
  form: ReactNode
  onSessions: (test: SpeedTest, contestant: number) => void
  onStop: () => void
  stopping?: boolean
  onRemove?: () => void
  onOpen: (id: string) => void
}) {
  if (unsupported)
    return (
      <SettingsSection title="">
        <SettingsRow icon={TimerIcon} title="Speed test" sub={unsupported} />
      </SettingsSection>
    )
  return (
    <>
      {latest && (
        <SpeedResults
          test={latest}
          menu={menu}
          title="Latest"
          onSessions={(i) => onSessions(latest, i)}
          onStop={onStop}
          stopping={stopping}
          onRemove={onRemove}
        />
      )}
      {form}
      <SpeedHistory tests={earlier} menu={menu} onOpen={onOpen} />
    </>
  )
}
