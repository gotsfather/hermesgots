/**
 * Roster: every bot, grown out of the face. The bot you were in last comes first, the bots that need
 * you have their own group, and past seven bots each computer is a heading with search on top. No
 * search ends in a dead end: a miss offers to make a bot with that name, and a lone bot is told it is
 * the only one, so the gesture is learnt before it matters.
 */
import { PlusIcon, SearchIcon, SlidersHorizontalIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { BOTS, faceState, PRESENCE_WORDS, type Bot } from "./bots"
import { HUB_CLASS, hubStyle } from "./coin"
import { CoinFace } from "./coin-face"
import { FactTag } from "./fact-tag"
import { FLAT_MOST, rosterGroups } from "./roster-groups"
import { StatusDot } from "./status-marks"

interface RosterProps {
  bots: Bot[]
  current: Bot
  /** Bot ids, most recent first: the first is the bot you were in before this one. */
  recent: string[]
  query?: string
  onQueryChange?: (query: string) => void
  onPick?: (bot: Bot) => void
  onProfile?: () => void
  /** The row under a sliding finger, lit before the finger lets go. */
  sliding?: string
  /** Future: no host speaks for several bots yet. */
  superAgent?: boolean
  className?: string
}

export function Roster({
  bots,
  current,
  recent,
  query = "",
  onQueryChange,
  onPick,
  onProfile,
  sliding,
  superAgent,
  className,
}: RosterProps) {
  const groups = rosterGroups(bots, current.id, recent, query)
  const flat = bots.length <= FLAT_MOST
  const alone = bots.length === 1
  const slid = sliding ? bots.find((b) => b.id === sliding) : undefined
  return (
    <div
      role="dialog"
      aria-label="Switch bot"
      className={cn(
        "relative w-[342px] max-w-[calc(100vw-24px)] rounded-3xl bg-popover text-popover-foreground shadow-xl ring-1 ring-border",
        HUB_CLASS,
        className,
      )}
      style={hubStyle(current.hue)}
    >
      <span
        aria-hidden
        className="absolute -top-1.5 left-1/2 size-3 -translate-x-1/2 rotate-45 bg-popover ring-1 ring-border [clip-path:polygon(0_0,100%_0,0_100%)]"
      />
      <div className="flex max-h-[650px] flex-col overflow-hidden rounded-3xl">
        <div className="flex h-12 items-center justify-between gap-2 px-4 pt-1">
          <span className="truncate text-sm text-muted-foreground">
            You're in <span className="font-semibold text-foreground">{current.name}</span>'s hub
          </span>
          <button
            type="button"
            onClick={onProfile}
            className="h-11 shrink-0 rounded-full px-3 text-sm font-semibold text-(--hub-fg) hover:bg-accent"
          >
            Profile
          </button>
        </div>
        {bots.length > FLAT_MOST && (
          <label className="mx-3 mb-2 flex h-11 items-center gap-2 rounded-full bg-muted px-3 text-muted-foreground focus-within:ring-2 focus-within:ring-ring">
            <SearchIcon className="size-4 shrink-0" />
            <span className="sr-only">Find a bot or a computer</span>
            <input
              value={query}
              onChange={(e) => onQueryChange?.(e.target.value)}
              placeholder="Find a bot or a computer"
              className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground"
            />
          </label>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          {superAgent && !query && (
            <div className="mb-1 flex min-h-14 items-center gap-3 rounded-2xl bg-muted/60 px-2 py-2">
              <CoinFace coin={BOTS[0]} members={bots.slice(0, 4)} size={40} />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">Super agent</span>
                <span className="block text-xs text-muted-foreground">
                  Speaks for all {bots.length} bots
                </span>
              </span>
              <FactTag fact="future" />
            </div>
          )}
          {alone ? (
            <Lonely name={current.name} />
          ) : groups.length === 0 ? (
            <NoMatch query={query} />
          ) : (
            groups.map((g, i) => (
              <section key={g.title ?? i} aria-label={g.title}>
                {g.title && (
                  <h3
                    className={cn(
                      "px-2 pt-3 pb-1 text-xs font-semibold",
                      g.urgent ? "text-info" : "text-muted-foreground",
                    )}
                  >
                    {g.title}
                  </h3>
                )}
                <ul>
                  {g.bots.map((b) => (
                    <li key={b.id}>
                      <RosterRow bot={b} withHost={flat} lit={b.id === sliding} onPick={onPick} />
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
        {slid && (
          <p
            className="border-t border-border px-4 py-2 text-xs text-muted-foreground"
            aria-live="polite"
          >
            Let go to switch to {slid.name}
          </p>
        )}
        <div className="flex gap-2 border-t border-border p-2">
          <button
            type="button"
            className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full text-sm font-semibold hover:bg-accent"
          >
            <PlusIcon className="size-4" /> New bot
          </button>
          <button
            type="button"
            className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full text-sm font-semibold hover:bg-accent"
          >
            <SlidersHorizontalIcon className="size-4" /> Manage
          </button>
        </div>
      </div>
    </div>
  )
}

/** One bot: its face, its name, then its state, and its computer while the list is short. */
export function RosterRow({
  bot,
  withHost,
  lit,
  onPick,
}: {
  bot: Bot
  withHost?: boolean
  lit?: boolean
  onPick?: (bot: Bot) => void
}) {
  const away = bot.presence === "offline"
  const words = PRESENCE_WORDS[bot.presence]
  return (
    <button
      type="button"
      onClick={() => onPick?.(bot)}
      className={cn(
        "flex min-h-14 w-full items-center gap-3 rounded-2xl px-2 text-left transition-transform hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-reduce:transition-none",
        lit && "scale-[1.02] bg-accent",
      )}
    >
      <span className={cn("relative", away && "opacity-60")}>
        <CoinFace coin={bot} state={faceState(bot)} size={40} />
        <StatusDot presence={bot.presence} size={10} className="absolute right-0 bottom-0" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block truncate font-semibold", away && "text-muted-foreground")}>
          {bot.name}
        </span>
        <span
          className={cn(
            "block truncate text-xs",
            bot.presence === "waiting"
              ? "text-info"
              : bot.presence === "stuck"
                ? "text-destructive-ink"
                : "text-muted-foreground",
          )}
        >
          {words}
          {withHost && ` · ${bot.host}`}
        </span>
      </span>
    </button>
  )
}

function Lonely({ name }: { name: string }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-6 text-center">
      <p className="text-sm text-muted-foreground">
        {name} is your only bot. Make another, and holding the face switches between them.
      </p>
      <button
        type="button"
        className="inline-flex h-11 items-center gap-1.5 rounded-full bg-(--hub) px-4 text-sm font-semibold text-primary-foreground"
      >
        <PlusIcon className="size-4" /> New bot
      </button>
    </div>
  )
}

function NoMatch({ query }: { query: string }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-6 text-center">
      <p className="text-sm text-muted-foreground">No bot or computer called “{query}”.</p>
      <button
        type="button"
        className="inline-flex h-11 items-center gap-1.5 rounded-full bg-muted px-4 text-sm font-semibold hover:bg-accent"
      >
        <PlusIcon className="size-4" /> New bot called {query}
      </button>
    </div>
  )
}
