/**
 * The pieces of the Projects board: a project's card on the home, a card in one of the board's lanes,
 * a lane with its head, and a tile in Made lately. A card that needs you wears a blue edge; a working
 * card a spinner; a resting or finished one fades.
 */
import {
  AudioLinesIcon,
  CheckIcon,
  CircleDotIcon,
  FileTextIcon,
  GitBranchIcon,
  PinIcon,
  XIcon,
} from "lucide-react"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"
import { botById } from "./bots"
import { CoinFace } from "./coin-face"
import { PillButton, SectionHead } from "./backstage"
import type { LaneCardData, Project } from "./projects-data"
import { FlowPill, GREEN_TEXT, LetterCoin } from "./work-marks"

/** One project on the home: its Coin, name and goal, what it is doing, and its latest news. */
export function ProjectCard({
  project,
  pinned,
  face,
  cloning,
  onOpen,
  onCancel,
}: {
  project: Project
  pinned?: boolean
  /** A super agent's card wears the face of the bot that worked on it last. */
  face?: boolean
  /** While its repositories clone: how far along, and the words today's list already shows. */
  cloning?: { part: number; words: string }
  onOpen?: () => void
  onCancel?: () => void
}) {
  const p = project
  return (
    <div className="relative">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${p.name}: ${cloning ? "cloning" : p.needs ? "needs you" : p.flow?.some(([f]) => f === "working") ? "working" : "quiet"}`}
        className={cn(
          "flex w-full flex-col gap-3 rounded-3xl bg-card p-4 text-left shadow-[0_8px_24px_oklch(0_0_0/0.04)] hover:bg-accent/40",
          p.needs ? "ring-[1.5px] ring-info/40" : "ring-1 ring-border",
          p.archived && "opacity-70",
        )}
      >
        <span className="flex items-center gap-3">
          <span className="relative">
            <LetterCoin hue={p.hue} lobes={p.lobes} phase={p.phase} letter={p.name[0]} />
            {face && (
              <CoinFace coin={botById(p.who)} size={24} className="absolute -right-1 -bottom-1" />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5">
              <span className="truncate text-lg font-semibold">{p.name}</span>
              {pinned && <PinIcon aria-label="Pinned" className="size-4 text-muted-foreground" />}
            </span>
            <span className="block truncate text-sm text-muted-foreground">{p.goal}</span>
          </span>
        </span>
        {cloning ? (
          <span className="flex flex-col gap-1.5">
            <span className="h-1.5 overflow-hidden rounded-full bg-muted">
              <span
                className="block h-full rounded-full bg-primary dark:bg-success"
                style={{ width: `${cloning.part}%` }}
              />
            </span>
            <span className="text-sm text-muted-foreground">{cloning.words}</span>
          </span>
        ) : (
          p.flow && (
            <span className="flex flex-wrap gap-1.5">
              {p.flow.map(([f, t]) => (
                <FlowPill key={t} flow={f}>
                  {t}
                </FlowPill>
              ))}
            </span>
          )
        )}
        <span className="truncate text-sm text-muted-foreground">
          {cloning ? "Made just now on Home server" : p.last}
        </span>
      </button>
      {cloning && (
        <button
          type="button"
          aria-label={`Stop making ${p.name}`}
          onClick={onCancel}
          className="absolute top-3 right-3 inline-flex size-11 items-center justify-center rounded-full hover:bg-accent"
        >
          <XIcon aria-hidden className="size-5" />
        </button>
      )}
    </div>
  )
}

/** The dashed card at the end of a wide home that makes a new project. */
export function NewProjectCard({ onClick }: { onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[156px] flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-border text-sm font-semibold text-muted-foreground hover:bg-accent"
    >
      <span
        aria-hidden
        className="inline-flex size-10 items-center justify-center rounded-full bg-muted text-xl"
      >
        +
      </span>
      New project
    </button>
  )
}

/** One card in a lane: where it came from, its title and line, and its buttons. */
export function LaneCard({
  card,
  ticked,
  face,
  fresh,
  onTick,
  onAct,
}: {
  card: LaneCardData
  ticked?: boolean
  face?: string
  /** Just moved here, so it rises in. */
  fresh?: boolean
  onTick?: () => void
  onAct?: (act: string) => void
}) {
  const SourceIcon = card.source?.kind === "meeting" ? AudioLinesIcon : CircleDotIcon
  return (
    <div
      className={cn(
        "flex flex-col gap-2.5 rounded-[18px] bg-card p-3.5",
        card.tone === "info" ? "ring-[1.5px] ring-info/35" : "ring-1 ring-border",
        (card.faded || ticked) && "opacity-60",
        card.blocked && "opacity-60",
        fresh && "motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2",
      )}
    >
      {card.source && (
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <SourceIcon aria-hidden className="size-3.5" />
          {card.source.t}
        </span>
      )}
      <div className="flex items-start gap-2.5">
        {card.tick && (
          <button
            type="button"
            role="checkbox"
            aria-checked={!!ticked}
            aria-label={`Done: ${card.title}`}
            onClick={onTick}
            className="-m-1.5 inline-flex size-11 shrink-0 items-center justify-center"
          >
            <span
              aria-hidden
              className={cn(
                "inline-flex size-5 items-center justify-center rounded-full ring-[1.5px]",
                ticked
                  ? "bg-primary text-primary-foreground ring-primary"
                  : "ring-muted-foreground/60",
              )}
            >
              {ticked && <CheckIcon className="size-3.5" />}
            </span>
          </button>
        )}
        <span className="min-w-0 flex-1">
          <span className={cn("block font-semibold", ticked && "line-through")}>
            {card.title}
          </span>
          <span
            className={cn(
              "flex items-center gap-1.5 text-sm",
              card.tone === "info" ? "text-info" : card.tone === "green" ? GREEN_TEXT : "text-muted-foreground",
            )}
          >
            {card.spin && (
              <span
                aria-hidden
                className="size-3 rounded-full border-2 border-current/30 border-t-current motion-safe:animate-spin"
              />
            )}
            {card.sub}
          </span>
        </span>
        {face && <CoinFace coin={botById(face)} size={28} label={botById(face).name} />}
      </div>
      {card.acts && !ticked && !card.blocked && (
        <span className="flex flex-wrap gap-2">
          {card.acts.map((a, i) => (
            <PillButton
              key={a}
              dark={i === 0 && card.tone === "info"}
              label={`${a}: ${card.title}`}
              onClick={() => onAct?.(a)}
            >
              {a}
            </PillButton>
          ))}
        </span>
      )}
    </div>
  )
}

/** A lane of the board: its head, an optional switch, its cards, and what it says when empty. */
export function LaneColumn({
  name,
  dot,
  tone,
  count,
  empty,
  head,
  more,
  scroll,
  children,
}: {
  name: string
  dot: string
  tone: string
  count: number
  empty?: string
  head?: ReactNode
  more?: ReactNode
  /** On a tablet or desktop each lane scrolls on its own. */
  scroll?: boolean
  children?: ReactNode
}) {
  return (
    <section
      aria-label={name}
      className={cn(
        "flex min-w-0 flex-col gap-2.5 rounded-[20px] bg-muted/60 p-3",
        scroll && "min-h-0 overflow-y-auto",
      )}
    >
      <SectionHead name={name} count={count} dot={dot} tone={tone} className="px-1 pt-1" />
      {head}
      {children}
      {empty && <p className="px-1 text-sm text-muted-foreground">{empty}</p>}
      {more}
    </section>
  )
}

/** A switch at the top of To do, with what it does under its name. */
export function LaneSwitch({
  title,
  sub,
  on,
  onChange,
}: {
  title: string
  sub: string
  on: boolean
  onChange?: (on: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange?.(!on)}
      className="flex min-h-12 items-center gap-3 rounded-2xl bg-card px-3 py-2 text-left ring-1 ring-border"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-xs text-muted-foreground">{sub}</span>
      </span>
      <span
        aria-hidden
        className={cn(
          "relative h-6 w-10 shrink-0 rounded-full transition-colors motion-reduce:transition-none",
          on ? "bg-primary" : "bg-muted-foreground/30",
        )}
      >
        <span
          className={cn(
            "absolute top-[3px] size-[18px] rounded-full bg-background shadow-sm transition-[left] motion-reduce:transition-none",
            on ? "left-[19px]" : "left-[3px]",
          )}
        />
      </span>
    </button>
  )
}

/** A file in Made lately: a picture's thumbnail, or a page for a text file. */
export function MadeTile({ name, image, width = 100 }: { name: string; image: boolean; width?: number }) {
  return (
    <button
      type="button"
      aria-label={`Open ${name}`}
      className="flex shrink-0 flex-col gap-1.5 text-left"
      style={{ width }}
    >
      <span
        aria-hidden
        className={cn(
          "flex h-16 items-center justify-center rounded-xl ring-1 ring-border",
          image ? "bg-linear-to-br from-primary/25 to-info/30" : "bg-muted",
        )}
      >
        {!image && <FileTextIcon className="size-5 text-muted-foreground" />}
      </span>
      <span className="truncate text-xs text-muted-foreground">{name}</span>
    </button>
  )
}

/** A repository chip in a project's hero: the repository and the branch it starts from. */
export function RepoChip({ repo, branch }: { repo: string; branch?: string }) {
  return (
    <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-muted px-3 text-sm">
      <GitBranchIcon aria-hidden className="size-3.5 text-muted-foreground" />
      <span className="font-mono text-xs">{repo}</span>
      {branch && <span className="font-mono text-xs text-muted-foreground">{branch}</span>}
    </span>
  )
}
