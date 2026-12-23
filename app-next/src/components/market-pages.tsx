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
import { KIND_NAME, type Audit, type MarketItem, type MarketKind } from "./market-data"
import { Cover, ItemIcon, Vouched, type AddState } from "./market-parts"
import { Markdown } from "./markdown"
import { BackButton } from "./page-frame"
import { useDevice } from "./responsive"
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
  if (item.tools) facts.push({ value: String(item.tools.length), label: "tools" })
  if (item.files) facts.push({ value: String(item.files.length), label: "files" })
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
  if (item.signIn) lines.push(["Signs in with", item.signIn])
  if (item.brings) lines.push(["Brings", item.brings])
  if (item.needs) lines.push(["Asks for", item.needs.map((need) => need.label).join(", ")])
  if (item.version) lines.push(["Version", item.version])
  if (item.requires) lines.push(["Needs", `Hermes ${item.requires} or newer`])
  return (
    <div className="flex flex-col gap-6">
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

/** One listing in full. */
export function ItemPage({
  item,
  bot,
  state,
  onBack,
  onAdd,
}: {
  item: MarketItem
  bot: Bot
  state: AddState
  onBack: () => void
  onAdd: () => void
}) {
  const wide = useDevice() !== "phone"
  const by = `${KIND_NAME[item.kind]} by ${item.by}`
  const name = (
    <div className="min-w-0 flex-1">
      <h1 className="flex min-w-0 items-center gap-2 text-[26px] leading-tight font-semibold tracking-tight">
        <span className="min-w-0 text-balance break-words">{item.name}</span>
        <Vouched item={item} className="size-5" />
      </h1>
      <p className="truncate text-sm text-muted-foreground">{by}</p>
    </div>
  )
  const words = item.text ? (
    <Markdown text={item.text} className="text-base leading-[1.65]" />
  ) : null
  if (!wide)
    return (
      <article className="flex flex-col gap-6 pt-3">
        {item.cover && <Cover item={item} />}
        <header className="flex items-center gap-4">
          {!item.cover && <ItemIcon item={item} size={64} />}
          {name}
        </header>
        <p className="text-[17px] leading-snug">{item.does}.</p>
        {leadFacts(item).length > 0 && <FactStrip item={item} />}
        {words}
        <Details item={item} />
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
          <p className="text-xl leading-snug">{item.does}.</p>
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

/** What the bot has from here, what waits on a sign-in first, each with its switch. */
export function AddedList({
  items,
  waiting,
  off,
  onOpen,
  onSwitch,
  onSignIn,
}: {
  items: MarketItem[]
  waiting?: MarketItem
  off: string[]
  onOpen: (item: MarketItem) => void
  onSwitch: (item: MarketItem, on: boolean) => void
  onSignIn: (item: MarketItem) => void
}) {
  const open = (item: MarketItem, sub: string) => (
    <button
      type="button"
      onClick={() => onOpen(item)}
      className="flex min-h-15 min-w-0 flex-1 items-center gap-3.5 rounded-2xl px-2 py-2 text-left hover:bg-accent"
    >
      <ItemIcon item={item} size={44} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{item.name}</span>
        <span className="block truncate text-sm text-muted-foreground">{sub}</span>
      </span>
    </button>
  )
  return (
    <div className="flex flex-col gap-7">
      {waiting && (
        <section>
          <h2 className="flex min-h-11 items-center gap-2 text-lg font-semibold">
            <span aria-hidden className="size-2 rounded-full bg-info" />
            Needs you
          </h2>
          <div className="-mx-2 flex items-center gap-3">
            {open(waiting, "Waiting for you to sign in")}
            <button
              type="button"
              onClick={() => onSignIn(waiting)}
              className="mr-2 h-11 shrink-0 rounded-full bg-(--hub) px-5 text-[15px] font-semibold whitespace-nowrap text-primary-foreground"
            >
              Sign in
            </button>
          </div>
        </section>
      )}
      {KINDS.map(({ kind, title }) => {
        const some = items.filter((item) => item.kind === kind)
        if (!some.length) return null
        return (
          <section key={kind}>
            <h2 className="flex min-h-11 items-center text-lg font-semibold">{title}</h2>
            {some.map((item) => (
              <div key={item.id} className="-mx-2 flex items-center gap-3">
                {open(item, item.does)}
                <Switch
                  checked={!off.includes(item.id)}
                  onCheckedChange={(on) => onSwitch(item, on)}
                  aria-label={`Use ${item.name}`}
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
