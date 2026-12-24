/**
 * The marketplace's pages past its home: one listing, read in full, and what the bot has added. A
 * listing's own words are the page; its facts stand in a strip on a phone and beside the words on a
 * wide screen, where there is room for both.
 */
import { ArrowLeftIcon, CheckIcon, FileCodeIcon, FileTextIcon, PlusIcon } from "lucide-react"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"
import type { Bot } from "./bots"
import { FloatButton } from "./float-button"
import { KIND_NAME, type Audit, type MarketItem, type MarketKind } from "./market-item"
import { Cover, ItemIcon, Vouched, type AddState } from "./market-parts"
import { Markdown } from "./markdown"
import { BackButton } from "./page-frame"
import { useDevice } from "./responsive"
import { Skeleton } from "./skeleton"
import { Spinner } from "./ui/spinner"
import { Switch } from "./ui/switch"

/** A phone page's floating Back. */
export function MarketBar({ onBack }: { onBack: () => void }) {
  return (
    <div className="flex px-3 pt-[calc(var(--safe-top)+0.5rem)]">
      <FloatButton aria-label="Back" onClick={onBack} className="pointer-events-auto">
        <ArrowLeftIcon />
      </FloatButton>
    </div>
  )
}

/** The page's one action: Add, a spinner while the host works, then who has it. */
export function AddAction({
  bot,
  state,
  wide,
  onAdd,
}: {
  bot: Bot
  state: AddState
  /** Fills a phone's foot. */
  wide?: boolean
  onAdd: () => void
}) {
  const size = wide ? "h-13 w-full text-base" : "h-11 px-5 text-[15px]"
  if (state === "added")
    return (
      <span
        className={cn(
          "inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-muted font-semibold whitespace-nowrap",
          size,
        )}
      >
        <CheckIcon className="size-5" aria-hidden />
        {bot.name} has it
      </span>
    )
  return (
    <button
      type="button"
      disabled={state === "adding"}
      onClick={onAdd}
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-(--hub) font-semibold whitespace-nowrap text-primary-foreground",
        wide && "shadow-lg",
        size,
      )}
    >
      {state === "adding" ? <Spinner className="size-5" /> : null}
      {state === "adding" ? "Adding…" : `Add to ${bot.name}`}
    </button>
  )
}

const passed = (audits: Audit[]) => audits.filter((a) => a.status === "pass").length

/** The facts a listing leads with, as many as its source gives: a big word over a small one. */
function leadFacts(item: MarketItem): { value: string; label: string }[] {
  const facts: { value: string; label: string }[] = []
  if (item.installs) facts.push({ value: item.installs, label: "installs" })
  if (item.audits)
    facts.push({ value: `${passed(item.audits)} of ${item.audits.length}`, label: "audits passed" })
  if (item.tools)
    facts.push({
      value: String(item.tools.length),
      label: item.tools.length === 1 ? "tool" : "tools",
    })
  if (item.files)
    facts.push({
      value: String(item.files.length),
      label: item.files.length === 1 ? "file" : "files",
    })
  if (item.vouched && facts.length < 3) facts.push({ value: item.vouched, label: "by Hermes" })
  return facts.slice(0, 3)
}

function FactStrip({ item }: { item: MarketItem }) {
  return (
    <dl className="flex divide-x divide-border">
      {leadFacts(item).map((fact) => (
        <div
          key={fact.label}
          className="flex min-w-0 flex-1 flex-col-reverse items-center px-2 text-center"
        >
          <dt className="w-full truncate text-xs text-muted-foreground">{fact.label}</dt>
          <dd className="w-full truncate text-[17px] font-semibold">{fact.value}</dd>
        </div>
      ))}
    </dl>
  )
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h2 className="text-sm font-semibold text-muted-foreground">{title}</h2>
      {children}
    </section>
  )
}

const DOT = { pass: "bg-success", warn: "bg-warning", fail: "bg-destructive" } as const
const SAID = { pass: "Pass", warn: "Warning", fail: "Fail" } as const

/** Everything a listing says about itself besides its words. */
function Details({ item }: { item: MarketItem }) {
  const lines: [string, string][] = []
  if (item.address) lines.push(["Address", item.address])
  if (item.runs) lines.push(["Runs", item.runs])
  if (item.signIn) lines.push(["Signs in with", item.signIn])
  if (item.brings) lines.push(["Brings", item.brings])
  if (item.needs) lines.push(["Asks for", item.needs.map((need) => need.label).join(", ")])
  if (item.version) lines.push(["Version", item.version])
  if (item.requires) lines.push(["Needs", `Hermes ${item.requires} or newer`])
  return (
    <div className="flex flex-col gap-6">
      {item.issues && (
        <Part title="Known problems">
          <ul className="flex flex-col gap-1.5 text-[15px]">
            {item.issues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        </Part>
      )}
      {lines.length > 0 && (
        <dl className="flex flex-col gap-3">
          {lines.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-[13px] text-muted-foreground">{label}</dt>
              <dd className="text-[15px] break-words">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {item.tools && (
        <Part title="Tools">
          <ul className="flex flex-col gap-1.5 font-code text-[13px]">
            {item.tools.map((tool) => (
              <li key={tool} className="truncate">
                {tool}
              </li>
            ))}
          </ul>
        </Part>
      )}
      {item.audits && (
        <Part title="Audits">
          <ul className="flex flex-col">
            {item.audits.map((audit) => (
              <li key={audit.provider} className="flex min-h-9 items-center gap-2.5 text-[15px]">
                <span aria-hidden className={cn("size-2 rounded-full", DOT[audit.status])} />
                <span className="min-w-0 flex-1 truncate">{audit.provider}</span>
                <span className="text-[13px] text-muted-foreground">{SAID[audit.status]}</span>
              </li>
            ))}
          </ul>
        </Part>
      )}
      {item.files && (
        <Part title="Files">
          <ul className="flex flex-col">
            {item.files.map((file) => {
              const Icon = file.endsWith(".md") ? FileTextIcon : FileCodeIcon
              return (
                <li key={file} className="flex min-h-9 items-center gap-2.5">
                  <Icon className="size-4.5 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="min-w-0 flex-1 truncate font-code text-[13px]">{file}</span>
                </li>
              )
            })}
          </ul>
        </Part>
      )}
    </div>
  )
}

/** What it does as a sentence of its own; one cut short ends in its own dots. */
const sentence = (does: string) => (/[.!?…]$/.test(does) ? does : `${does}.`)

/** One listing in full. */
export function ItemPage({
  item,
  reading,
  failure,
  bot,
  state,
  onBack,
  onAdd,
  onRemove,
}: {
  item: MarketItem
  /** Its words are still on the way; the rest is what its row had. */
  reading?: boolean
  /** Why its words couldn't be read. */
  failure?: ReactNode
  bot: Bot
  state: AddState
  onBack: () => void
  onAdd: () => void
  onRemove?: () => void
}) {
  const wide = useDevice() !== "phone"
  const by = item.by ? `${KIND_NAME[item.kind]} by ${item.by}` : KIND_NAME[item.kind]
  const name = (
    <div className="min-w-0 flex-1">
      <h1 className="flex min-w-0 items-center gap-2 text-[26px] leading-tight font-semibold tracking-tight">
        <span className="min-w-0 text-balance break-words">{item.name}</span>
        <Vouched item={item} className="size-5" />
      </h1>
      <p className="truncate text-sm text-muted-foreground">{by}</p>
    </div>
  )
  // A listing with no file of its own to read has its publisher's description instead.
  const said = item.text ?? item.about
  // The file is wrapped where its author's editor wrapped it, so a line's end is only a space here.
  const words = said ? (
    <Markdown text={said} className="text-base leading-[1.65] [&_:is(p,li)]:whitespace-normal" />
  ) : reading ? (
    <Skeleton count={3} label="Reading it" />
  ) : null
  const remove = onRemove && state === "added" && (
    <button
      type="button"
      onClick={onRemove}
      className="-mx-4 h-11 self-start rounded-full px-4 text-[15px] font-medium whitespace-nowrap text-destructive-ink hover:bg-destructive/10"
    >
      Remove from {bot.name}
    </button>
  )
  if (!wide)
    return (
      <article className="flex flex-col gap-6 pt-3">
        {item.cover && <Cover item={item} />}
        <header className="flex items-center gap-4">
          {!item.cover && <ItemIcon item={item} size={64} />}
          {name}
        </header>
        {item.does && <p className="text-[17px] leading-snug">{sentence(item.does)}</p>}
        {leadFacts(item).length > 0 && <FactStrip item={item} />}
        {failure}
        {words}
        <Details item={item} />
        {remove}
      </article>
    )
  return (
    <article className="flex flex-col gap-8">
      <div className="-mb-4 -ml-3">
        <BackButton to="Marketplace" onClick={onBack} />
      </div>
      <header className="flex items-center gap-5">
        {!item.cover && <ItemIcon item={item} size={80} />}
        {name}
        <AddAction bot={bot} state={state} onAdd={onAdd} />
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)_240px] items-start gap-12">
        <div className="flex max-w-[672px] flex-col gap-6">
          {item.cover && <Cover item={item} />}
          {item.does && <p className="text-xl leading-snug">{sentence(item.does)}</p>}
          {failure}
          {words}
        </div>
        <aside className="sticky top-8 flex flex-col gap-6">
          {item.installs && (
            <p>
              <span className="block text-2xl font-semibold">{item.installs}</span>
              <span className="text-[13px] text-muted-foreground">installs on skills.sh</span>
            </p>
          )}
          <Details item={item} />
          {remove}
        </aside>
      </div>
    </article>
  )
}

const KINDS: { kind: MarketKind; title: string }[] = [
  { kind: "skill", title: "Skills" },
  { kind: "mcp", title: "MCP servers" },
  { kind: "plugin", title: "Plugins" },
]

/** Something the bot has, with its switch. */
export interface AddedRow {
  /** Two of one listing can stand side by side, so a row is known by what the bot calls it. */
  key: string
  item: MarketItem
  on: boolean
  /** What is wrong with it, in place of what it does. */
  trouble?: string
  saving?: boolean
}

/** Something that stopped on a step only the reader can take. */
export interface WaitingRow {
  key: string
  item: MarketItem
  /** What it waits for. */
  line: string
  action: string
  onAct: () => void
}

/** What the bot has from here, what waits on the reader first, each with its switch. */
export function AddedList({
  rows,
  waiting,
  onOpen,
  onSwitch,
}: {
  rows: AddedRow[]
  waiting: WaitingRow[]
  onOpen: (item: MarketItem) => void
  onSwitch: (row: AddedRow, on: boolean) => void
}) {
  const open = (item: MarketItem, sub: string, trouble?: boolean) => (
    <button
      type="button"
      onClick={() => onOpen(item)}
      className="flex min-h-15 min-w-0 flex-1 items-center gap-3.5 rounded-2xl px-2 py-2 text-left hover:bg-accent"
    >
      <ItemIcon item={item} size={44} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{item.name}</span>
        <span
          className={cn(
            "block truncate text-sm",
            trouble ? "text-destructive-ink" : "text-muted-foreground",
          )}
        >
          {sub}
        </span>
      </span>
    </button>
  )
  return (
    <div className="flex flex-col gap-7">
      {waiting.length > 0 && (
        <section>
          <h2 className="flex min-h-11 items-center gap-2 text-lg font-semibold">
            <span aria-hidden className="size-2 rounded-full bg-info" />
            Needs you
          </h2>
          {waiting.map((row) => (
            <div key={row.key} className="-mx-2 flex items-center gap-3">
              {open(row.item, row.line)}
              <button
                type="button"
                onClick={row.onAct}
                className="mr-2 h-11 shrink-0 rounded-full bg-(--hub) px-5 text-[15px] font-semibold whitespace-nowrap text-primary-foreground"
              >
                {row.action}
              </button>
            </div>
          ))}
        </section>
      )}
      {KINDS.map(({ kind, title }) => {
        const some = rows.filter((row) => row.item.kind === kind)
        if (!some.length) return null
        return (
          <section key={kind}>
            <h2 className="flex min-h-11 items-center text-lg font-semibold">{title}</h2>
            {some.map((row) => (
              <div key={row.key} className="-mx-2 flex items-center gap-3">
                {open(row.item, row.trouble ?? row.item.does, Boolean(row.trouble))}
                <Switch
                  checked={row.on}
                  disabled={row.saving}
                  onCheckedChange={(on) => onSwitch(row, on)}
                  aria-label={`Use ${row.item.name}`}
                  className="mr-2 data-checked:bg-(--hub)"
                />
              </div>
            ))}
          </section>
        )
      })}
    </div>
  )
}

/** The way to a server no source lists. */
export function OwnServer({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="-mx-2 flex min-h-15 items-center gap-3.5 rounded-2xl px-2 py-2 text-left hover:bg-accent"
    >
      <span
        aria-hidden
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl border-[1.5px] border-dashed border-input text-muted-foreground"
      >
        <PlusIcon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">Add your own server</span>
        <span className="block truncate text-sm text-muted-foreground">
          An address or a command
        </span>
      </span>
    </button>
  )
}
