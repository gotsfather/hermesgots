/**
 * Search's own parts: the words lit in the colour of the bot that said them, the row that narrows by
 * bot and by kind, a found row, and the look at one before it opens. `search-takes.tsx` draws the
 * two other ways to lay out what was found.
 */
import {
  ArrowRightIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  CornerDownLeftIcon,
  HistoryIcon,
  SearchXIcon,
  XIcon,
} from "lucide-react"
import { useEffect, useRef, type ReactNode } from "react"

import { cn } from "@/lib/utils"
import { botById, type Bot } from "./bots"
import { HUB_CLASS, hubStyle } from "./coin"
import { CoinFace } from "./coin-face"
import {
  LAST_OPEN,
  RECENT_WORDS,
  SEARCH_KINDS,
  hitsOf,
  lineOf,
  litRanges,
  narrowed,
  rowId,
  sayer,
  thingById,
  unheard,
  type Answer,
  type Destination,
  type Findable,
  type Found,
  type Hit,
  type Narrowing,
  type SearchKind,
} from "./search-data"
import { Button } from "./ui/button"
import { EmptyState } from "./work-marks"

/** A text with the typed words lit, in the colour of the bot the text belongs to. */
export function Lit({ text, words }: { text: string; words: readonly string[] }) {
  const parts: ReactNode[] = []
  let from = 0
  for (const [a, b] of litRanges(text, words)) {
    parts.push(
      text.slice(from, a),
      <mark
        key={a}
        className="rounded-[4px] bg-(--hub-soft) box-decoration-clone px-0.5 font-semibold text-(--hub-fg)"
      >
        {text.slice(a, b)}
      </mark>,
    )
    from = b
  }
  return (
    <>
      {parts}
      {text.slice(from)}
    </>
  )
}

// ---------------------------------------------------------------------------------------------
// Narrowing: who, then what
// ---------------------------------------------------------------------------------------------

/**
 * A bot in the narrowing row. Its ring turns while its host is still looking, it greys when the host
 * is away, and once the host answers it wears how much was found. Pressing it keeps only its things.
 */
function BotFilter({
  bot,
  answer,
  count,
  picked,
  faded,
  onPick,
}: {
  bot: Bot
  answer: Answer
  count: number
  picked: boolean
  faded: boolean
  onPick: () => void
}) {
  const says =
    answer === "asking"
      ? "still looking"
      : answer === "away"
        ? `offline, ${count} by name`
        : `${count} found`
  return (
    <button
      type="button"
      aria-pressed={picked}
      aria-label={`${bot.name}, ${says}`}
      onClick={onPick}
      style={hubStyle(bot.face.hue, answer === "away")}
      className={cn(
        HUB_CLASS,
        "relative inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-background transition-opacity focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        picked && "bg-(--hub-soft) ring-2 ring-(--hub) ring-inset",
        faded && "opacity-40",
      )}
    >
      <CoinFace
        coin={bot}
        size={38}
        state={answer === "asking" ? "busy" : answer === "away" ? "offline" : "idle"}
      />
      {count > 0 && (
        <span
          aria-hidden
          className="absolute right-0 bottom-0 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-foreground px-1 text-[11px] leading-none font-semibold text-background tabular-nums ring-2 ring-background"
        >
          {count}
        </span>
      )}
    </button>
  )
}

/** One row to narrow by: the bots, then the kinds that were found. Pressing a pick again drops it. */
export function NarrowRow({
  bots,
  answers,
  found,
  value,
  onChange,
  className,
}: {
  bots: Bot[]
  answers: Record<string, Answer>
  found: Found
  value: Narrowing
  onChange: (next: Narrowing) => void
  className?: string
}) {
  const hits = hitsOf(found)
  // Each side counts what the other leaves, so no pick leads to an empty list.
  const ofBot = (id: string) => narrowed(hits, { bot: id, kind: value.kind }).length
  const kinds = (Object.keys(SEARCH_KINDS) as SearchKind[]).filter(
    (k) => k === value.kind || narrowed(hits, { bot: value.bot, kind: k }).length > 0,
  )
  // With many bots, only the ones still looking or with something to show.
  const shown =
    bots.length > 6
      ? bots.filter((b) => b.id === value.bot || answers[b.id] === "asking" || ofBot(b.id) > 0)
      : bots
  return (
    <div
      role="toolbar"
      aria-label="Narrow"
      className={cn(
        "flex [scrollbar-width:none] items-center gap-1.5 overflow-x-auto overscroll-x-contain",
        className,
      )}
    >
      {bots.length > 1 &&
        shown.map((b) => {
          const answer = answers[b.id] ?? "in"
          const count = ofBot(b.id)
          return (
            <BotFilter
              key={b.id}
              bot={b}
              answer={answer}
              count={count}
              picked={value.bot === b.id}
              faded={
                value.bot !== b.id &&
                (Boolean(value.bot) || (answer !== "asking" && hits.length > 0 && count === 0))
              }
              onPick={() => onChange({ ...value, bot: value.bot === b.id ? undefined : b.id })}
            />
          )
        })}
      {bots.length > 1 && kinds.length > 0 && (
        <span aria-hidden className="mx-1 h-6 w-px shrink-0 bg-border" />
      )}
      {kinds.map((k) => {
        const { name, icon: Icon } = SEARCH_KINDS[k]
        const on = value.kind === k
        return (
          <button
            key={k}
            type="button"
            aria-pressed={on}
            onClick={() => onChange({ ...value, kind: on ? undefined : k })}
            className="group/kind inline-flex h-11 shrink-0 items-center focus-visible:outline-none"
          >
            <span
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium whitespace-nowrap group-focus-visible/kind:ring-2 group-focus-visible/kind:ring-ring",
                on
                  ? "bg-foreground text-background"
                  : "bg-muted text-foreground/80 group-hover/kind:bg-accent",
              )}
            >
              <Icon aria-hidden className="size-4" />
              {name}
              <span className={cn("tabular-nums", on ? "opacity-70" : "text-muted-foreground")}>
                {narrowed(hits, { bot: value.bot, kind: k }).length}
              </span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------------------------

const ROW =
  "flex min-h-14 w-full items-center gap-3 rounded-[18px] px-2.5 py-2 text-left hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"

/** Whose it is and what it is: the bot's face with the kind on its corner, or the kind alone. */
export function ThingMark({
  thing,
  faces,
  size = 40,
}: {
  thing: Findable
  faces: boolean
  size?: number
}) {
  const Icon = SEARCH_KINDS[thing.kind].icon
  if (!faces)
    return (
      <span
        aria-hidden
        style={{ width: size, height: size }}
        className="inline-flex shrink-0 items-center justify-center rounded-[14px] bg-(--hub-soft) text-(--hub-fg)"
      >
        <Icon className="size-5" />
      </span>
    )
  return (
    <span aria-hidden className="relative inline-flex shrink-0">
      <CoinFace coin={botById(thing.bot)} size={size} cue={false} />
      <span className="absolute -right-1 -bottom-1 inline-flex size-5 items-center justify-center rounded-full bg-foreground text-background ring-2 ring-background">
        <Icon className="size-3" />
      </span>
    </span>
  )
}

export function Key({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-md bg-background px-1.5 font-mono text-[11px] whitespace-nowrap text-muted-foreground ring-1 ring-border">
      {children}
    </kbd>
  )
}

/** One thing found. By name it is a title and its line; from inside, the words are the row. */
export function HitRow({
  hit,
  words,
  faces,
  active,
  onOpen,
  onOver,
}: {
  hit: Hit
  words: readonly string[]
  /** More than one bot is searched, so a row says whose it is. */
  faces: boolean
  active?: boolean
  onOpen: () => void
  onOver?: () => void
}) {
  const { thing, said, by } = hit
  const inside = by === "inside"
  const bot = botById(thing.bot)
  const who = sayer(said)
  return (
    <button
      type="button"
      id={rowId(thing.id)}
      role="option"
      aria-selected={Boolean(active)}
      tabIndex={-1}
      onClick={onOpen}
      onPointerMove={onOver}
      style={hubStyle(bot.face.hue)}
      className={cn(HUB_CLASS, ROW, inside && "items-start", active && "bg-accent")}
    >
      <span className={cn("inline-flex", inside && "pt-0.5")}>
        <ThingMark thing={thing} faces={faces} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span
            className={cn(
              "min-w-0 flex-1 truncate",
              inside ? "text-[13px] text-muted-foreground" : "font-medium",
            )}
          >
            <Lit text={thing.title} words={inside ? [] : words} />
          </span>
          <span className="shrink-0 text-xs text-muted-foreground">{thing.when}</span>
        </span>
        <span
          className={cn(
            inside
              ? "line-clamp-2 text-[15px] leading-[21px]"
              : "block truncate text-sm text-muted-foreground",
          )}
        >
          {who && <span className="font-medium text-muted-foreground">{who} </span>}
          <Lit text={lineOf(hit)} words={inside ? words : []} />
        </span>
      </span>
      {active ? (
        <span className="self-center">
          <Key>
            <CornerDownLeftIcon aria-label="Enter" className="size-3" />
          </Key>
        </span>
      ) : (
        hit.count > 1 && (
          <span
            aria-label={`${hit.count} places`}
            className="inline-flex h-6 min-w-6 shrink-0 items-center justify-center self-center rounded-full bg-(--hub-soft) px-1.5 text-xs font-semibold text-(--hub-fg) tabular-nums"
          >
            {hit.count}
          </span>
        )
      )}
    </button>
  )
}

/** Somewhere to go: a place, a bot, a setting. */
export function GoRow({
  to,
  words,
  active,
  onOpen,
  onOver,
}: {
  to: Destination
  words: readonly string[]
  active?: boolean
  onOpen: () => void
  onOver?: () => void
}) {
  const Icon = to.icon
  return (
    <button
      type="button"
      id={rowId(to.id)}
      role="option"
      aria-selected={Boolean(active)}
      tabIndex={-1}
      onClick={onOpen}
      onPointerMove={onOver}
      style={to.bot && hubStyle(to.bot.face.hue)}
      className={cn(to.bot && HUB_CLASS, ROW, active && "bg-accent")}
    >
      {to.bot ? (
        <CoinFace coin={to.bot} size={40} cue={false} />
      ) : (
        Icon && (
          <span
            aria-hidden
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-foreground text-background"
          >
            <Icon className="size-5" />
          </span>
        )
      )}
      <span className="min-w-0 flex-1 truncate font-medium">
        <Lit text={to.name} words={words} />
      </span>
      <span className="shrink-0 text-xs text-muted-foreground">{to.what}</span>
      {active ? (
        <Key>
          <CornerDownLeftIcon aria-label="Enter" className="size-3" />
        </Key>
      ) : (
        <ArrowRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      )}
    </button>
  )
}

export function GroupHead({ children }: { children: ReactNode }) {
  return (
    <p className="px-2.5 pt-3 pb-1 text-[13px] font-semibold text-muted-foreground">{children}</p>
  )
}

// ---------------------------------------------------------------------------------------------
// Before typing, nothing found, and what couldn't be looked through
// ---------------------------------------------------------------------------------------------

/** Before typing: what was open last, and what was asked before. */
export function Before({
  faces,
  bots,
  onOpen,
  onWords,
}: {
  faces: boolean
  bots: Bot[]
  onOpen: (id: string) => void
  onWords: (words: string) => void
}) {
  const last = LAST_OPEN.map(thingById).filter((t) => bots.some((b) => b.id === t.bot))
  return (
    <div className="flex flex-col">
      <GroupHead>Last open</GroupHead>
      {last.map((thing) => (
        <button
          key={thing.id}
          type="button"
          onClick={() => onOpen(thing.id)}
          style={hubStyle(botById(thing.bot).face.hue)}
          className={cn(HUB_CLASS, ROW)}
        >
          <ThingMark thing={thing} faces={faces} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{thing.title}</span>
            <span className="block truncate text-sm text-muted-foreground">{thing.line}</span>
          </span>
          <span className="shrink-0 self-start pt-1 text-xs text-muted-foreground">
            {thing.when}
          </span>
        </button>
      ))}
      <GroupHead>Searched before</GroupHead>
      <div className="flex flex-wrap gap-x-2 px-2.5 pb-1">
        {RECENT_WORDS.map((words) => (
          <button
            key={words}
            type="button"
            onClick={() => onWords(words)}
            className="group/words inline-flex h-11 items-center focus-visible:outline-none"
          >
            <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-muted px-3 text-sm font-medium whitespace-nowrap group-hover/words:bg-accent group-focus-visible/words:ring-2 group-focus-visible/words:ring-ring">
              <HistoryIcon aria-hidden className="size-4 text-muted-foreground" />
              {words}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

const names = (bots: Bot[]) =>
  bots.length < 3
    ? bots.map((b) => b.name).join(" and ")
    : `${bots
        .slice(0, -1)
        .map((b) => b.name)
        .join(", ")} and ${bots[bots.length - 1].name}`

/** What the results leave out, one line a host, so a missing thing is never read as not there. */
export function Unheard({ bots, answers }: { bots: Bot[]; answers: Record<string, Answer> }) {
  const hosts = unheard(bots, answers)
  if (!hosts.length) return null
  const all =
    hosts.every((h) => h.why === "away") && hosts.flatMap((h) => h.bots).length === bots.length
  return (
    <div role="status" className="flex flex-col gap-2 px-2.5 pt-4 pb-2 text-sm">
      {all ? (
        <p className="text-muted-foreground">
          You’re offline. Only names and what this device kept.
        </p>
      ) : (
        hosts.map((h) => (
          <p key={h.host} className="flex items-center gap-2.5 text-muted-foreground">
            <span aria-hidden className="flex shrink-0 -space-x-2">
              {h.bots.map((b) => (
                <CoinFace
                  key={b.id}
                  coin={b}
                  size={24}
                  cue={false}
                  state={h.why === "away" ? "offline" : "idle"}
                />
              ))}
            </span>
            <span className="min-w-0 flex-1">
              {h.why === "away"
                ? `${h.host} is offline. Only names from ${names(h.bots)}.`
                : `${h.host} needs a newer Gots plugin. Only names from ${names(h.bots)}.`}
            </span>
          </p>
        ))
      )}
    </div>
  )
}

/** Nothing found: say so, drop the narrowing if there is one, or have a bot look its own way. */
export function Nothing({
  query,
  narrowing,
  asks,
  onWiden,
  onAsk,
}: {
  query: string
  narrowing: Narrowing
  asks: Bot
  onWiden: () => void
  onAsk: () => void
}) {
  const where = [
    narrowing.kind && SEARCH_KINDS[narrowing.kind].name,
    narrowing.bot && botById(narrowing.bot).name,
  ].filter(Boolean)
  return (
    <EmptyState
      icon={<SearchXIcon aria-hidden />}
      action={
        <div className="flex flex-col items-center gap-2">
          {where.length > 0 && (
            <Button variant="secondary" className="h-11 px-5 whitespace-nowrap" onClick={onWiden}>
              Search everything
            </Button>
          )}
          <Button
            className={cn(
              HUB_CLASS,
              "h-11 gap-2 bg-(--hub) pr-5 pl-2 whitespace-nowrap hover:bg-(--hub)/85",
            )}
            style={hubStyle(asks.face.hue)}
            onClick={onAsk}
          >
            <CoinFace coin={asks} size={28} cue={false} />
            Ask {asks.name} to look
          </Button>
        </div>
      }
    >
      Nothing for “{query}”{where.length > 0 && ` in ${where.join(" with ")}`}
    </EmptyState>
  )
}

// ---------------------------------------------------------------------------------------------
// A look before opening, and stepping through what was found once it is open
// ---------------------------------------------------------------------------------------------

/** The hit the arrow keys stand on, with what was said round it: a desktop's right half. */
export function Peek({
  hit,
  words,
  onOpen,
}: {
  hit: Hit
  words: readonly string[]
  onOpen: () => void
}) {
  const { thing, said } = hit
  const bot = botById(thing.bot)
  const lines = thing.said ?? []
  const at = Math.max(0, said ? lines.indexOf(said) : 0)
  // The host answers a found message with the one before it and the one after.
  const round = lines.slice(Math.max(0, at - 1), at + 2)
  const kind = SEARCH_KINDS[thing.kind]
  return (
    <aside
      aria-label={`A look at ${thing.title}`}
      style={hubStyle(bot.face.hue)}
      className={cn(
        HUB_CLASS,
        "flex min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain p-5",
      )}
    >
      <header className="flex flex-col gap-3">
        <ThingMark thing={thing} faces size={52} />
        <div>
          <h2 className="text-[19px] leading-snug font-semibold tracking-tight text-balance">
            {thing.title}
          </h2>
          <p className="text-[13px] text-muted-foreground">
            {[kind.one, bot.name, thing.when].join(" · ")}
          </p>
        </div>
      </header>
      {thing.bars && <Bars bars={thing.bars} />}
      <div className="flex flex-1 flex-col gap-2.5">
        {round.length ? (
          round.map((line) => {
            const mine = line.by === "me"
            const hot = litRanges(line.text, words).length > 0
            return (
              <p
                key={line.text}
                className={cn(
                  "max-w-[92%] text-[15px] leading-[22px]",
                  mine && "self-end rounded-[18px] bg-muted px-3.5 py-2",
                  !hot && "opacity-60",
                )}
              >
                {!mine && sayer(line) && (
                  <span className="block text-xs font-semibold text-(--hub-fg)">{sayer(line)}</span>
                )}
                <Lit text={line.text} words={words} />
              </p>
            )
          })
        ) : (
          <p className="text-[15px] text-muted-foreground">{thing.line}</p>
        )}
      </div>
      <Button
        className="h-11 w-full bg-(--hub) whitespace-nowrap hover:bg-(--hub)/85"
        onClick={onOpen}
      >
        Open
      </Button>
    </aside>
  )
}

/** A canvas as its own bars, in its bot's colour. */
export function Bars({ bars, className }: { bars: number[]; className?: string }) {
  const most = Math.max(...bars)
  return (
    <span
      aria-hidden
      className={cn("flex h-24 items-end gap-1.5 rounded-2xl bg-(--hub-soft) px-4 pt-4", className)}
    >
      {bars.map((v, i) => (
        <span
          key={i}
          className="flex-1 rounded-t-md bg-(--hub)"
          style={{ height: `${(v / most) * 100}%` }}
        />
      ))}
    </span>
  )
}

/** Over the box of a chat opened from search: which of its found messages this is, and the next. */
export function FoundBar({
  words,
  at,
  of,
  onStep,
  onClose,
}: {
  words: string
  at: number
  of: number
  onStep: (by: number) => void
  onClose: () => void
}) {
  const button =
    "inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&_svg]:size-5"
  return (
    <div
      role="group"
      aria-label={`Found “${words}”`}
      className="mx-auto flex h-12 w-full max-w-[420px] items-center rounded-full bg-background/85 pr-0.5 pl-4 shadow-sm ring-1 ring-border backdrop-blur-md"
    >
      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{words}</span>
      <span aria-live="polite" className="px-2 text-sm text-muted-foreground tabular-nums">
        {at + 1} of {of}
      </span>
      <button type="button" aria-label="Earlier" className={button} onClick={() => onStep(-1)}>
        <ChevronUpIcon />
      </button>
      <button type="button" aria-label="Later" className={button} onClick={() => onStep(1)}>
        <ChevronDownIcon />
      </button>
      <button type="button" aria-label="Stop finding" className={button} onClick={onClose}>
        <XIcon />
      </button>
    </div>
  )
}

/**
 * Lights words in a page that is already drawn, whatever drew it: the browser paints the ranges
 * (`::highlight(found)` in `src/index.css`), so a reply's Markdown is left as it is. `at` is the
 * child of the page whose words are the ones stood on. A browser without it lights nothing.
 */
export function LitPage({
  words,
  at,
  children,
}: {
  words: readonly string[]
  at?: number
  children: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  const typed = words.join(" ")
  useEffect(() => {
    const page = box.current?.firstElementChild
    const now = at === undefined ? undefined : page?.children[at]
    now?.scrollIntoView?.({ block: "center" })
    if (!page || typeof Highlight === "undefined" || !CSS.highlights) return
    const all = new Highlight()
    const here = new Highlight()
    here.priority = 1
    const walk = document.createTreeWalker(page, NodeFilter.SHOW_TEXT)
    for (let node = walk.nextNode(); node; node = walk.nextNode())
      for (const [a, b] of litRanges(node.nodeValue ?? "", typed.split(" ").filter(Boolean))) {
        const range = document.createRange()
        range.setStart(node, a)
        range.setEnd(node, b)
        ;(now?.contains(node) ? here : all).add(range)
      }
    CSS.highlights.set("found", all)
    CSS.highlights.set("found-now", here)
    return () => {
      CSS.highlights.delete("found")
      CSS.highlights.delete("found-now")
    }
  }, [typed, at])
  return <div ref={box}>{children}</div>
}
