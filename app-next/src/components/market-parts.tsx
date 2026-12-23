/**
 * The marketplace's pieces: the bar, the kind tabs, a listing's row and its tier, the sheet that
 * shows one listing, Hermes's scan verdict, and the forms that ask for a server's values or take
 * a server of your own. The screen that puts them together is `market-screen.tsx`.
 */
import {
  ArrowLeftIcon,
  BlocksIcon,
  CheckIcon,
  ChevronDownIcon,
  CloudIcon,
  PlugIcon,
  PlusIcon,
  ServerIcon,
  SparklesIcon,
  type LucideIcon,
} from "lucide-react"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"
import type { Bot } from "./bots"
import { CoinFace } from "./coin-face"
import { FloatButton } from "./float-button"
import { KIND_WORDS, runsWords, type MarketItem, type MarketKind, type Tier } from "./market-data"
import { BackButton } from "./page-frame"
import { useDevice } from "./responsive"
import { SheetHead } from "./sheets"
import { Input } from "./ui/input"

const KIND_ICON: Record<MarketKind, LucideIcon> = {
  skills: SparklesIcon,
  mcp: PlugIcon,
  plugins: BlocksIcon,
}

/** Back, the page's title, and the bot what is added lands on. */
export function MarketBar({ bot, onBack }: { bot: Bot; onBack: () => void }) {
  const wide = useDevice() !== "phone"
  return (
    <div className="flex min-h-14 items-center gap-2">
      {wide ? (
        <BackButton to="Profile" onClick={onBack} />
      ) : (
        <FloatButton aria-label="Back" onClick={onBack}>
          <ArrowLeftIcon />
        </FloatButton>
      )}
      <h1 className="min-w-0 flex-1 truncate px-1 text-[26px] leading-tight font-semibold tracking-tight">
        Marketplace
      </h1>
      <span className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-(--hub-soft) pr-3 pl-1 text-sm font-medium whitespace-nowrap text-(--hub-fg)">
        <CoinFace coin={bot} size={28} label="" cue={false} />
        {bot.name}
      </span>
    </div>
  )
}

/** Skills, MCP servers and Plugins, as one segmented control. */
export function KindTabs({
  kind,
  onKind,
}: {
  kind: MarketKind
  onKind: (kind: MarketKind) => void
}) {
  const phone = useDevice() === "phone"
  return (
    <div
      role="tablist"
      aria-label="What to add"
      className={cn("flex gap-0.5 rounded-full bg-muted p-1", phone ? "w-full" : "self-start")}
    >
      {(Object.keys(KIND_WORDS) as MarketKind[]).map((k) => (
        <button
          type="button"
          key={k}
          role="tab"
          aria-selected={kind === k}
          onClick={() => onKind(k)}
          className={cn(
            "h-11 rounded-full px-4 text-sm font-semibold whitespace-nowrap",
            phone && "min-w-0 flex-1 px-1",
            kind === k ? "bg-foreground text-background" : "text-muted-foreground hover:bg-accent",
          )}
        >
          {KIND_WORDS[k]}
        </button>
      ))}
    </div>
  )
}

const TIER_WORDS: Record<Tier, string> = {
  official: "Official",
  verified: "Verified",
  trusted: "Trusted",
  community: "Community",
}

/** Hermes's word for how far a listing is vouched for. Community carries no mark. */
export function TierMark({ tier }: { tier?: Tier }) {
  if (!tier || tier === "community") return null
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center rounded-full px-2 text-[11px] font-semibold whitespace-nowrap",
        tier === "official" ? "bg-(--hub-soft) text-(--hub-fg)" : "bg-info/12 text-info-ink",
      )}
    >
      {TIER_WORDS[tier]}
    </span>
  )
}

/** A listing's picture: its first letter on a tinted tile, since few sources carry an icon. */
export function ItemTile({ item, size = 40 }: { item: MarketItem; size?: number }) {
  const Icon = KIND_ICON[item.kind]
  return (
    <span
      aria-hidden
      style={{ width: size, height: size }}
      className="inline-flex shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground"
    >
      {item.kind === "skills" ? (
        <Icon className="size-4.5" />
      ) : (
        <span className="text-base font-semibold">{item.name.slice(0, 1)}</span>
      )}
    </span>
  )
}

/** One listing: its tile, name and tier, its line, and Add or Added at its end. */
export function MarketRow({
  item,
  adding,
  onOpen,
  onAdd,
}: {
  item: MarketItem
  adding?: boolean
  onOpen: () => void
  onAdd: () => void
}) {
  const facts = (
    item.kind === "mcp"
      ? [runsWords(item), item.line]
      : [item.line, item.installs && `${item.installs} installs`, item.brings?.join(", ")]
  )
    .filter(Boolean)
    .join(" · ")
  return (
    <div className="flex min-h-[64px] items-center gap-3 pr-2 pl-4">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left"
      >
        <ItemTile item={item} />
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate text-base">{item.name}</span>
            <TierMark tier={item.tier} />
          </span>
          <span className="block truncate text-[13px] text-muted-foreground">{facts}</span>
        </span>
      </button>
      <AddButton added={item.added} adding={adding} name={item.name} onAdd={onAdd} />
    </div>
  )
}

/** A row's Add: a pill to press, a quiet Added once the host has it. */
export function AddButton({
  added,
  adding,
  name,
  onAdd,
}: {
  added?: boolean
  adding?: boolean
  name: string
  onAdd: () => void
}) {
  if (added)
    return (
      <span className="inline-flex h-11 shrink-0 items-center gap-1 px-2 text-[13px] whitespace-nowrap text-muted-foreground">
        <CheckIcon className="size-4" aria-hidden />
        Added
      </span>
    )
  return (
    <button
      type="button"
      aria-label={`Add ${name}`}
      disabled={adding}
      onClick={onAdd}
      className="inline-flex h-11 shrink-0 items-center rounded-full px-1"
    >
      <span className="inline-flex h-8 items-center rounded-full bg-(--hub-soft) px-3.5 text-sm font-semibold whitespace-nowrap text-(--hub-fg)">
        {adding ? "Adding…" : "Add"}
      </span>
    </button>
  )
}

/** A captioned card of rows, with Show more under it where the source has more. */
export function MarketGroup({
  title,
  aside,
  more,
  children,
}: {
  title: string
  aside?: ReactNode
  more?: boolean
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex min-h-6 items-center justify-between gap-2 px-5">
        <h2 className="text-sm font-semibold text-muted-foreground">{title}</h2>
        {aside}
      </div>
      <div className="divide-y divide-border overflow-hidden rounded-[20px] bg-card ring-1 ring-border">
        {children}
        {more && (
          <button
            type="button"
            className="flex h-12 w-full items-center justify-center text-sm font-medium whitespace-nowrap text-(--hub-fg) hover:bg-accent"
          >
            Show more
          </button>
        )}
      </div>
    </section>
  )
}

/** The plugin catalogue's shelf, as one pill that opens the list of shelves. */
export function CategoryPill({ category, onClick }: { category: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-8 items-center gap-1 rounded-full bg-muted px-3 text-[13px] font-medium whitespace-nowrap text-foreground hover:bg-accent"
    >
      {category === "All" ? "All shelves" : category}
      <ChevronDownIcon className="size-3.5" aria-hidden />
    </button>
  )
}

/** The row that leads to a server of your own. */
export function OwnServerRow({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[60px] w-full items-center gap-3 px-4 py-2 text-left hover:bg-accent"
    >
      <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-(--hub-soft) text-(--hub-fg)">
        <PlusIcon className="size-4.5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1 truncate text-base text-(--hub-fg)">Add your own server</span>
    </button>
  )
}

/** A fact a sheet states: a muted label over its value. */
function Fact({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="flex min-h-12 items-center gap-3 px-4 py-2">
      <Icon className="size-4.5 shrink-0 text-muted-foreground" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] text-muted-foreground">{label}</span>
        <span className="block truncate text-sm">{value}</span>
      </span>
    </div>
  )
}

const AUDIT_DOT = { pass: "bg-success", warn: "bg-warning", fail: "bg-destructive" } as const
const AUDIT_WORDS = { pass: "Pass", warn: "Warn", fail: "Fail" } as const

/** One listing in full, with its one action at the foot. */
export function ItemSheetBody({
  item,
  bot,
  onClose,
  onAdd,
}: {
  item: MarketItem
  bot: Bot
  onClose: () => void
  onAdd: () => void
}) {
  const where =
    item.source === "skills.sh"
      ? "skills.sh"
      : item.source === "registry"
        ? "MCP Registry"
        : item.source === "hermes"
          ? "Hermes"
          : "Hermes plugins"
  return (
    <>
      <SheetHead title={item.name} sub={`${item.line} · ${where}`} onClose={onClose} />
      <div className="flex flex-wrap items-center gap-2 px-1">
        <TierMark tier={item.tier} />
        {item.installs && (
          <span className="text-[13px] text-muted-foreground">{item.installs} installs</span>
        )}
      </div>
      {item.description && <p className="px-1 text-[15px]">{item.description}</p>}
      {(item.runs || item.brings || item.needs || item.signIn || item.requires) && (
        <div className="divide-y divide-border overflow-hidden rounded-[20px] bg-card ring-1 ring-border">
          {item.runs && (
            <Fact
              icon={"remote" in item.runs ? CloudIcon : ServerIcon}
              label="Runs"
              value={
                "remote" in item.runs
                  ? item.runs.remote
                  : `On ${bot.name}’s host, from ${item.runs.host}`
              }
            />
          )}
          {item.brings && <Fact icon={BlocksIcon} label="Brings" value={item.brings.join(", ")} />}
          {item.needs && (
            <Fact
              icon={PlugIcon}
              label="Asks for"
              value={item.needs.map((n) => n.label).join(", ")}
            />
          )}
          {item.signIn && (
            <Fact icon={PlugIcon} label="Asks for" value="A sign-in, once it’s added" />
          )}
          {item.requires && (
            <Fact icon={ServerIcon} label="Needs" value={`Hermes ${item.requires} or newer`} />
          )}
        </div>
      )}
      {item.audits && (
        <section className="flex flex-col gap-2">
          <h3 className="px-1 text-sm font-semibold text-muted-foreground">Security audits</h3>
          <div className="divide-y divide-border overflow-hidden rounded-[20px] bg-card ring-1 ring-border">
            {item.audits.map((a) => (
              <div key={a.provider} className="flex min-h-11 items-center gap-3 px-4">
                <span aria-hidden className={cn("size-2 rounded-full", AUDIT_DOT[a.status])} />
                <span className="min-w-0 flex-1 truncate text-sm">{a.provider}</span>
                <span className="text-[13px] text-muted-foreground">{AUDIT_WORDS[a.status]}</span>
              </div>
            ))}
          </div>
        </section>
      )}
      {item.file && (
        <pre className="max-h-44 overflow-hidden rounded-2xl bg-muted p-3 font-mono text-[12px] leading-relaxed whitespace-pre-wrap text-muted-foreground">
          {item.file}
        </pre>
      )}
      <div className="pt-1">
        {item.added ? (
          <p className="flex h-12 items-center justify-center gap-1.5 text-sm text-muted-foreground">
            <CheckIcon className="size-4" aria-hidden />
            {bot.name} has it
          </p>
        ) : (
          <SheetButton onClick={onAdd}>Add to {bot.name}</SheetButton>
        )}
      </div>
    </>
  )
}

/** A sheet's one full-width action, in the bot's colour. */
export function SheetButton({
  children,
  disabled,
  quiet,
  onClick,
}: {
  children: ReactNode
  disabled?: boolean
  quiet?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "h-12 w-full truncate rounded-full px-4 font-semibold whitespace-nowrap disabled:opacity-50",
        quiet ? "bg-muted text-foreground hover:bg-accent" : "bg-(--hub) text-primary-foreground",
      )}
    >
      {children}
    </button>
  )
}

/** What Hermes's own scan found as it added a skill: findings to weigh, or a refusal. */
export function ScanBody({
  item,
  findings,
  refused,
  onClose,
  onAnyway,
}: {
  item: MarketItem
  findings?: string[]
  refused?: string
  onClose: () => void
  onAnyway: () => void
}) {
  return (
    <>
      <SheetHead
        title={
          refused ? `Hermes won’t add ${item.name}` : `Hermes found ${findings?.length} things`
        }
        sub={item.line}
        onClose={onClose}
      />
      {refused ? (
        <p className="rounded-2xl bg-destructive/10 p-3 font-mono text-[13px] text-destructive-ink">
          {refused}
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-[20px] bg-card ring-1 ring-border">
          {findings?.map((f) => (
            <li key={f} className="flex min-h-12 items-center gap-3 px-4 py-2 text-sm">
              <span aria-hidden className="size-2 shrink-0 rounded-full bg-warning" />
              {f}
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2 pt-1">
        {refused ? (
          <SheetButton quiet onClick={onClose}>
            Close
          </SheetButton>
        ) : (
          <>
            <SheetButton quiet onClick={onClose}>
              Cancel
            </SheetButton>
            <SheetButton onClick={onAnyway}>Add anyway</SheetButton>
          </>
        )}
      </div>
    </>
  )
}

/** One labelled field of a form, in the edit screens' filled pill. */
export function FormField({
  label,
  value,
  placeholder,
  secret,
  mono,
}: {
  label: string
  value?: string
  placeholder?: string
  secret?: boolean
  mono?: boolean
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="px-4 text-[13px] text-muted-foreground">{label}</span>
      <Input
        type={secret ? "password" : "text"}
        defaultValue={value}
        placeholder={placeholder}
        className={cn("h-12 rounded-full bg-muted px-4 text-base", mono && "font-mono text-[15px]")}
      />
    </label>
  )
}

/** A two- or three-way choice inside a form. */
export function FormChoice<T extends string>({
  label,
  choices,
  value,
  onChange,
}: {
  label: string
  choices: { id: T; words: string }[]
  value: T
  onChange: (id: T) => void
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="px-4 text-[13px] text-muted-foreground">{label}</span>
      <div role="radiogroup" aria-label={label} className="flex gap-0.5 rounded-full bg-muted p-1">
        {choices.map((c) => (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={value === c.id}
            onClick={() => onChange(c.id)}
            className={cn(
              "h-10 min-w-0 flex-1 rounded-full px-2 text-sm font-semibold whitespace-nowrap",
              value === c.id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground",
            )}
          >
            {c.words}
          </button>
        ))}
      </div>
    </div>
  )
}
