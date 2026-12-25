/**
 * Two other ways to lay out what a search found, for the owner to weigh against the list in
 * `search-screen.tsx`: by the day it happened, and each thing drawn as itself. The field, the row
 * that narrows and the states are the same in all three. The takes not picked go.
 */
import { PlayIcon, TerminalIcon } from "lucide-react"
import { useRef } from "react"

import { cn } from "@/lib/utils"
import { botById } from "./bots"
import { HUB_CLASS, hubStyle } from "./coin"
import { CoinFace } from "./coin-face"
import { SEARCH_KINDS, dayName, lineOf, rowId, sayer, type Findable, type Hit } from "./search-data"
import { Bars, HitRow, Lit } from "./search-parts"

interface TakeProps {
  hits: Hit[]
  words: readonly string[]
  faces: boolean
  active?: string
  onOpen: (thing: Findable) => void
  onOver?: (id: string) => void
}

const DAYS = 14

/** By day: a strip of the last two weeks, each bar as tall as what was found, over one timeline. */
export function DayTake({ hits, words, faces, active, onOpen, onOver }: TakeProps) {
  const list = useRef<HTMLDivElement>(null)
  const rows = [...hits].sort((a, b) => a.thing.day - b.thing.day)
  const groups = [...new Set(rows.map((h) => dayName(h.thing.day)))]
  const on = (day: number) => rows.filter((h) => h.thing.day === day)
  const most = Math.max(1, ...Array.from({ length: DAYS }, (_, d) => on(d).length))
  const jump = (day: number) =>
    list.current
      ?.querySelector(`#${rowId(on(day)[0].thing.id)}`)
      ?.scrollIntoView?.({ block: "center", behavior: "smooth" })
  return (
    <div ref={list} className="flex flex-col">
      <div className="px-2.5 pt-3 pb-1">
        <div className="flex h-16 items-end gap-1">
          {Array.from({ length: DAYS }, (_, i) => DAYS - 1 - i).map((day) => {
            const found = on(day)
            const tint = found.length ? botById(found[0].thing.bot).face.hue : undefined
            return (
              <button
                key={day}
                type="button"
                disabled={!found.length}
                aria-label={`${day === 0 ? "Today" : day === 1 ? "Yesterday" : `${day} days ago`}, ${found.length} found`}
                onClick={() => jump(day)}
                style={tint === undefined ? undefined : hubStyle(tint)}
                className={cn(
                  tint !== undefined && HUB_CLASS,
                  "flex h-full min-w-0 flex-1 items-end focus-visible:rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                )}
              >
                <span
                  className={cn("w-full rounded-md", found.length ? "bg-(--hub)" : "bg-muted")}
                  style={{ height: found.length ? `${30 + (found.length / most) * 70}%` : 6 }}
                />
              </button>
            )
          })}
        </div>
        <p className="flex justify-between pt-1 text-xs text-muted-foreground">
          <span>11 Dec</span>
          <span>Today</span>
        </p>
      </div>
      {groups.map((g) => (
        <section key={g} aria-label={g} className="relative">
          <span aria-hidden className="absolute top-9 bottom-1 left-[29px] w-0.5 bg-border" />
          <h3 className="sticky top-0 z-10 w-fit rounded-full bg-background/90 px-2.5 pt-3 pb-1 text-[13px] font-semibold text-muted-foreground backdrop-blur-sm">
            {g}
          </h3>
          <div className="relative flex flex-col">
            {rows
              .filter((h) => dayName(h.thing.day) === g)
              .map((hit) => (
                <HitRow
                  key={hit.thing.id}
                  hit={hit}
                  words={words}
                  faces={faces}
                  active={active === hit.thing.id}
                  onOpen={() => onOpen(hit.thing)}
                  onOver={onOver && (() => onOver(hit.thing.id))}
                />
              ))}
          </div>
        </section>
      ))}
    </div>
  )
}

/** A meeting's sound as bars, made from its words, with the found moment marked. */
function Sound({ text }: { text: string }) {
  const bars = Array.from(
    { length: 28 },
    (_, i) => 24 + ((text.charCodeAt(i % text.length) * (i + 7)) % 70),
  )
  return (
    <span aria-hidden className="flex h-12 items-center gap-[3px]">
      {bars.map((h, i) => (
        <span
          key={i}
          className={cn("flex-1 rounded-full", i > 10 && i < 16 ? "bg-(--hub)" : "bg-(--hub)/25")}
          style={{ height: `${h}%` }}
        />
      ))}
    </span>
  )
}

/** One thing drawn as itself: a bubble, a sound, a terminal, a verdict, a page, a clock. */
function Tile({
  hit,
  words,
  faces,
  active,
  onOpen,
  onOver,
}: Omit<TakeProps, "hits" | "active" | "onOpen" | "onOver"> & {
  hit: Hit
  active: boolean
  onOpen: () => void
  onOver?: () => void
}) {
  const { thing } = hit
  const bot = botById(thing.bot)
  const Icon = SEARCH_KINDS[thing.kind].icon
  const words1 = <Lit text={lineOf(hit)} words={words} />
  const name = <Lit text={thing.title} words={words} />
  const body = () => {
    switch (thing.kind) {
      case "meeting":
        return (
          <>
            <Sound text={thing.title} />
            <span className="text-2xl font-semibold tracking-tight tabular-nums">
              {hit.said?.at ?? "32 min"}
            </span>
            <span className="text-[15px] leading-[21px]">{words1}</span>
          </>
        )
      case "canvas":
        return <Bars bars={thing.bars ?? [2, 3, 2, 4]} className="-mx-4 -mt-4 rounded-none" />
      case "research":
        return (
          <span className="text-[19px] leading-snug font-semibold tracking-tight text-balance">
            {name}
          </span>
        )
      case "routine":
        return (
          <span className="text-3xl font-semibold tracking-tight tabular-nums">
            {thing.line.match(/\d\d:\d\d/)?.[0]}
          </span>
        )
      case "shelf":
        return (
          <>
            <span className="-mx-4 -mt-4 flex h-24 items-center justify-center bg-(--hub) text-background">
              <PlayIcon aria-hidden className="size-9 fill-current" />
            </span>
            <span className="text-[15px] leading-[21px]">{words1}</span>
          </>
        )
      case "code":
        return (
          <span className="flex items-start gap-2 rounded-2xl bg-terminal p-3 font-mono text-[12px] leading-[18px] text-terminal-foreground">
            <TerminalIcon aria-hidden className="mt-0.5 size-3.5 shrink-0 text-terminal-prompt" />
            <span className="min-w-0 break-words">{thing.said?.[0]?.text ?? thing.line}</span>
          </span>
        )
      default:
        return (
          <span className="rounded-[18px] rounded-bl-md bg-(--hub-soft) px-3.5 py-2.5 text-[15px] leading-[21px]">
            {sayer(hit.said) && (
              <span className="block text-xs font-semibold text-(--hub-fg)">{sayer(hit.said)}</span>
            )}
            {words1}
          </span>
        )
    }
  }
  return (
    <button
      type="button"
      id={rowId(thing.id)}
      role="option"
      aria-selected={active}
      tabIndex={-1}
      onClick={onOpen}
      onPointerMove={onOver}
      style={hubStyle(bot.face.hue)}
      className={cn(
        HUB_CLASS,
        "mb-3 flex w-full break-inside-avoid flex-col gap-2.5 overflow-hidden rounded-3xl bg-card p-4 text-left ring-1 ring-border focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        active && "ring-2 ring-(--hub)",
      )}
    >
      {body()}
      <span className="flex items-center gap-2">
        {faces ? (
          <CoinFace coin={bot} size={24} cue={false} />
        ) : (
          <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium">
            {thing.kind === "research" ? SEARCH_KINDS.research.one : name}
          </span>
          <span className="block truncate text-xs text-muted-foreground">{thing.when}</span>
        </span>
      </span>
    </button>
  )
}

/** At a glance: each thing as what it is, packed into columns. */
export function GlanceTake({
  hits,
  words,
  faces,
  active,
  onOpen,
  onOver,
  columns,
}: TakeProps & { columns: number }) {
  return (
    <div className="gap-3 px-1.5 pt-3" style={{ columnCount: columns }}>
      {hits.map((hit) => (
        <Tile
          key={hit.thing.id}
          hit={hit}
          words={words}
          faces={faces}
          active={active === hit.thing.id}
          onOpen={() => onOpen(hit.thing)}
          onOver={onOver && (() => onOver(hit.thing.id))}
        />
      ))}
    </div>
  )
}
