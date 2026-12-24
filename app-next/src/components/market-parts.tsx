/**
 * The marketplace's browsing pieces: a listing's picture, its row and its Add, a shelf, the
 * catalogue's covers, the tabs, and the pill that opens what the bot already has. Rows stand on the
 * page itself, with no card round them, and a shelf takes as many columns as its own width holds.
 */
import { BadgeCheckIcon, CheckIcon, ChevronRightIcon, PlusIcon } from "lucide-react"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"
import { KIND_NAME, type MarketItem, type MarketTab, type Shelf, type Tint } from "./market-item"
import { MARKET_MARKS, type MarketMark } from "./market-marks"
import { usePicture } from "./market-picture"
import { Spinner } from "./ui/spinner"

const TINTS: Record<Tint, string> = {
  green: "bg-(--chart-1)/16 text-(--chart-1)",
  orange: "bg-(--chart-2)/16 text-(--chart-2)",
  blue: "bg-(--chart-3)/16 text-(--chart-3)",
  violet: "bg-(--chart-4)/16 text-(--chart-4)",
  teal: "bg-(--chart-5)/16 text-(--chart-5)",
}

/** Whether a brand's colour is light enough that its mark is drawn dark on it. */
function isLight(hex: string) {
  const [r, g, b] = [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16))
  return (r * 299 + g * 587 + b * 114) / 1000 > 165
}

/** A listing's picture: its brand's mark, else the one the host found, else a glyph on a tint. */
export function ItemIcon({
  item,
  size = 48,
  className,
}: {
  item: MarketItem
  size?: number
  className?: string
}) {
  const mark: MarketMark | undefined = item.mark && MARKET_MARKS[item.mark]
  const Glyph = item.glyph ?? PlusIcon
  const picture = usePicture(item)
  return (
    <span
      aria-hidden
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden",
        "after:absolute after:inset-0 after:rounded-[inherit] after:ring-1 after:ring-foreground/10 after:ring-inset",
        !mark && (picture ? "bg-white" : TINTS[item.tint ?? "blue"]),
        className,
      )}
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.27,
        ...(mark && { backgroundColor: mark.hex, color: isLight(mark.hex) ? "#000" : "#fff" }),
      }}
    >
      {mark ? (
        <svg viewBox="0 0 24 24" fill="currentColor" style={{ width: size * 0.54 }}>
          <path d={mark.path} />
        </svg>
      ) : picture ? (
        <img src={picture} alt="" className="size-full object-cover" />
      ) : (
        <Glyph style={{ width: size * 0.5, height: size * 0.5 }} strokeWidth={1.75} />
      )}
    </span>
  )
}

/** The tick beside a name that Hermes or its catalogue vouches for. */
export function Vouched({ item, className }: { item: MarketItem; className?: string }) {
  if (!item.vouched) return null
  return (
    <BadgeCheckIcon
      role="img"
      aria-label={item.vouched}
      className={cn("size-4 shrink-0 text-info-ink", className)}
    />
  )
}

export type AddState = "open" | "adding" | "added"

/** A row's Add: a plus, a spinner while the host adds it, then a tick. */
export function AddButton({
  item,
  state,
  onAdd,
}: {
  item: MarketItem
  state: AddState
  onAdd: () => void
}) {
  if (state === "added")
    return (
      <span className="inline-flex size-11 shrink-0 items-center justify-center text-muted-foreground">
        <CheckIcon role="img" aria-label="Added" className="size-5" />
      </span>
    )
  return (
    <button
      type="button"
      aria-label={state === "adding" ? `Adding ${item.name}` : `Add ${item.name}`}
      disabled={state === "adding"}
      onClick={onAdd}
      className="group/add inline-flex size-11 shrink-0 items-center justify-center rounded-full"
    >
      <span className="inline-flex size-9 items-center justify-center rounded-full bg-muted group-hover/add:bg-accent">
        {state === "adding" ? <Spinner className="size-4.5" /> : <PlusIcon className="size-5" />}
      </span>
    </button>
  )
}

/**
 * One listing on the page: its picture, then two lines, its name and what it does. Under its
 * cover, which is its picture, it has no other, and what it does may take a second line.
 */
export function MarketRow({
  item,
  mixed,
  covered,
  state,
  onOpen,
  onAdd,
}: {
  item: MarketItem
  /** The list holds more than one kind, so the name is followed by which this is. */
  mixed?: boolean
  /** It stands under its cover. */
  covered?: boolean
  state: AddState
  onOpen: () => void
  onAdd: () => void
}) {
  return (
    <div className="-mr-1 -ml-2 flex min-w-0 items-center gap-1">
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          "flex min-h-15 min-w-0 flex-1 gap-3.5 rounded-2xl px-2 py-2 text-left hover:bg-accent",
          covered ? "items-start" : "items-center",
        )}
      >
        {!covered && <ItemIcon item={item} size={44} />}
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-medium">{item.name}</span>
            <Vouched item={item} />
            {mixed && (
              <span className="shrink-0 text-xs text-muted-foreground">{KIND_NAME[item.kind]}</span>
            )}
          </span>
          <span
            className={cn(
              "text-sm leading-snug text-muted-foreground",
              covered ? "line-clamp-2" : "block truncate",
            )}
          >
            {item.does}
          </span>
        </span>
      </button>
      <AddButton item={item} state={state} onAdd={onAdd} />
    </div>
  )
}

/** Rows in as many columns as their own width holds: one on a phone, two, then three. */
export function RowGrid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-x-8 gap-y-0.5 @min-[640px]:grid-cols-2 @min-[1000px]:grid-cols-3">
      {children}
    </div>
  )
}

/** A shelf: its name, which opens the whole of it, over its first few listings. */
export function ShelfBlock({
  shelf,
  onOpen,
  row,
}: {
  shelf: Shelf
  onOpen: () => void
  row: (item: MarketItem) => ReactNode
}) {
  return (
    <section className="flex flex-col gap-1">
      <h2>
        <button
          type="button"
          onClick={onOpen}
          className="-mx-2 inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-lg font-semibold whitespace-nowrap hover:bg-accent"
        >
          {shelf.title}
          <ChevronRightIcon className="size-4.5 text-muted-foreground" aria-hidden />
        </button>
      </h2>
      {/* A phone's shelf stops at four; the wider ones fill their rows with six. */}
      <div className="[&>div>*:nth-child(n+5)]:hidden @min-[640px]:[&>div>*:nth-child(n+5)]:flex">
        <RowGrid>{shelf.items.map(row)}</RowGrid>
      </div>
    </section>
  )
}

/** The catalogue's own picture of a plugin, 2:1. It keeps its room while it loads or if it can't. */
export function Cover({ item, className }: { item: MarketItem; className?: string }) {
  const src = usePicture(item, true)
  return (
    <span
      className={cn(
        "relative block aspect-[2/1] w-full overflow-hidden rounded-3xl bg-terminal",
        className,
      )}
    >
      {src && <img src={src} alt="" className="absolute inset-0 size-full object-cover" />}
    </span>
  )
}

/** Hermes's picks: a phone shows one, a wider page two or three, each picture over its row. */
export function CoverPicks({
  items,
  onOpen,
  row,
}: {
  items: MarketItem[]
  onOpen: (item: MarketItem) => void
  row: (item: MarketItem) => ReactNode
}) {
  return (
    <div className="grid grid-cols-1 gap-x-8 @min-[640px]:grid-cols-2 @min-[1000px]:grid-cols-3">
      {items.map((item, at) => (
        <div
          key={item.id}
          className={cn(
            "min-w-0 flex-col gap-1",
            at === 0 ? "flex" : at === 1 ? "hidden @min-[640px]:flex" : "hidden @min-[1000px]:flex",
          )}
        >
          <button type="button" aria-label={`Open ${item.name}`} onClick={() => onOpen(item)}>
            <Cover item={item} />
          </button>
          {row(item)}
        </div>
      ))}
    </div>
  )
}

const TABS: { id: MarketTab; name: string }[] = [
  { id: "discover", name: "Discover" },
  { id: "skills", name: "Skills" },
  { id: "mcp", name: "MCP" },
  { id: "plugins", name: "Plugins" },
]

/** Discover, then one tab a kind: plain words, with a plate under the one that is open. */
export function MarketTabs({
  tabs,
  tab,
  onTab,
}: {
  /** The ones the host can fill. */
  tabs: readonly MarketTab[]
  tab: MarketTab
  onTab: (tab: MarketTab) => void
}) {
  return (
    <div role="tablist" aria-label="Marketplace" className="-mx-1 flex gap-0.5">
      {TABS.filter((one) => tabs.includes(one.id)).map((one) => (
        <button
          key={one.id}
          type="button"
          role="tab"
          aria-selected={tab === one.id}
          onClick={() => onTab(one.id)}
          className={cn(
            "h-11 rounded-full px-4 text-[15px] font-medium whitespace-nowrap",
            tab === one.id
              ? "bg-(--hub-soft) text-(--hub-fg)"
              : "text-muted-foreground hover:bg-accent",
          )}
        >
          {one.name}
        </button>
      ))}
    </div>
  )
}

/** What the bot already has, as a few pictures and a count, with a dot while one waits on you. */
export function AddedPill({
  items,
  waits,
  bare,
  onClick,
}: {
  items: MarketItem[]
  waits: boolean
  /** The count alone, where the pictures don't fit beside a phone's title. */
  bare?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-muted pr-4 text-sm font-medium whitespace-nowrap hover:bg-accent",
        bare ? "pl-4" : "pl-2.5",
      )}
    >
      {!bare && (
        <span className="flex -space-x-1.5">
          {items.slice(0, 3).map((item) => (
            <ItemIcon key={item.id} item={item} size={26} className="ring-2 ring-muted" />
          ))}
        </span>
      )}
      {items.length} added
      {waits && <span role="img" aria-label="Needs you" className="size-2 rounded-full bg-info" />}
    </button>
  )
}
