/**
 * The bot profile's pieces. The top is today's face, name, host and presence; what is new is the
 * Coin in place of a picture, three labelled tabs in place of five icons, and the "Right now" tiles
 * that open Threads. The rows below keep today's titles and wording, in 20 px cards of 60 px rows.
 */
import { PencilIcon, ShuffleIcon, type LucideIcon } from "lucide-react"
import type { ReactNode } from "react"

import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"
import { PRESENCE_WORDS, faceState, type Bot } from "./bots"
import { GLYPHS, GLYPH_NAMES, HUES, hubColor, type CoinSpec } from "./coin"
import { CoinFace, GlyphCoin } from "./coin-face"
import { StatusDot } from "./status-marks"

export function ProfileTop({
  bot,
  renaming,
  draft,
  onDraft,
  onPicture,
  onRename,
  onSave,
  onCancel,
}: {
  bot: Bot
  renaming?: boolean
  draft?: string
  onDraft?: (v: string) => void
  /** Opens the Coin maker. */
  onPicture?: () => void
  /** Turns the name into a field. */
  onRename?: () => void
  onSave?: () => void
  onCancel?: () => void
}) {
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <span className="relative inline-flex size-[120px] items-center justify-center rounded-full bg-(--coin-pale)">
        <CoinFace coin={bot} state={faceState(bot)} size={104} />
        {!renaming && (
          <button
            type="button"
            aria-label={`Change ${bot.name}’s picture`}
            onClick={onPicture}
            className="group absolute -right-1.5 -bottom-1.5 inline-flex size-11 items-center justify-center rounded-full focus-visible:outline-none"
          >
            {/* The board's 32 px badge, inside a 44 px press. */}
            <span className="inline-flex size-8 items-center justify-center rounded-full bg-background shadow ring-1 ring-border group-focus-visible:ring-2 group-focus-visible:ring-ring">
              <PencilIcon className="size-4" />
            </span>
          </button>
        )}
      </span>
      {renaming ? (
        <form
          className="flex w-full max-w-xs flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            onSave?.()
          }}
        >
          <input
            aria-label="Bot name"
            value={draft ?? bot.name}
            onChange={(e) => onDraft?.(e.target.value)}
            className="h-12 rounded-2xl bg-muted px-4 text-center text-xl font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <div className="flex justify-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="h-11 rounded-full px-4 font-medium whitespace-nowrap hover:bg-accent"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-11 rounded-full bg-(--hub) px-5 font-semibold text-primary-foreground"
            >
              Save
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-col items-center gap-1">
          <h2 className="text-[26px] leading-tight font-semibold">{bot.name}</h2>
          {onRename && (
            <button
              type="button"
              onClick={onRename}
              className="h-11 rounded-full px-4 text-sm font-medium text-muted-foreground hover:bg-accent"
            >
              Rename
            </button>
          )}
        </div>
      )}
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <StatusDot presence={bot.presence} size={8} className="ring-0" />
        {bot.host} · {bot.presence === "offline" ? "Offline" : PRESENCE_WORDS[bot.presence]}
      </p>
    </div>
  )
}

export type ProfileTab = "profile" | "upcoming" | "browser"

/** One pill with three labelled choices and a sliding thumb, in place of today's five icons. */
export function ProfileTabs({
  tab,
  upcoming,
  onTab,
}: {
  tab: ProfileTab
  upcoming?: number
  onTab?: (t: ProfileTab) => void
}) {
  const tabs: [ProfileTab, string][] = [
    ["profile", "Profile"],
    ["upcoming", "Upcoming"],
    ["browser", "Browser"],
  ]
  const at = tabs.findIndex(([k]) => k === tab)
  return (
    <div
      role="tablist"
      aria-label="Profile sections"
      className="relative grid h-12 grid-cols-3 rounded-full bg-muted p-1"
    >
      <span
        aria-hidden
        className="absolute inset-y-1 left-1 w-[calc((100%-8px)/3)] rounded-full bg-background shadow-sm transition-transform motion-reduce:transition-none"
        style={{ transform: `translateX(${at * 100}%)` }}
      />
      {tabs.map(([k, label]) => (
        <button
          key={k}
          type="button"
          role="tab"
          aria-selected={k === tab}
          onClick={() => onTab?.(k)}
          className={cn(
            "relative rounded-full text-[15px]",
            k === tab ? "font-semibold" : "font-medium text-muted-foreground",
          )}
        >
          {label}
          {k === "upcoming" && upcoming ? (
            <span className="ml-1.5 text-xs text-muted-foreground">{upcoming}</span>
          ) : null}
        </button>
      ))}
    </div>
  )
}

/** A titled card of rows, with an aside at the heading's end and an optional note under it. */
export function SettingsSection({
  title,
  aside,
  note,
  children,
}: {
  title: string
  aside?: string
  note?: string
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-2">
      {/* A page's own settings, ahead of its sections, carry no caption. */}
      {(title || aside) && (
        <div className="flex items-baseline justify-between px-1">
          <h3 className="text-sm font-semibold text-muted-foreground">{title}</h3>
          {aside && <span className="text-xs text-muted-foreground">{aside}</span>}
        </div>
      )}
      <div className="divide-y divide-border overflow-hidden rounded-[20px] bg-card ring-1 ring-border">
        {children}
      </div>
      {note && <p className="px-1 text-xs text-muted-foreground">{note}</p>}
    </section>
  )
}

/** The value a row shows where nothing is set, in grey rather than the accent. */
export const NOT_SET = "Not set"

interface SettingsRowProps {
  icon: LucideIcon
  title: string
  /** What the setting is for: only where the row drills in or its purpose isn't plain. */
  sub?: string
  /** What the setting holds, under the title in the accent colour, or `NOT_SET` in grey. */
  value?: string
  /** A switch at the row's end. */
  checked?: boolean
  onCheckedChange?: (on: boolean) => void
  /** A switch held while its change is under way. */
  disabled?: boolean
  onClick?: () => void
  danger?: boolean
  accent?: boolean
}

export function SettingsRow({
  icon: Icon,
  title,
  sub,
  value,
  checked,
  onCheckedChange,
  disabled,
  onClick,
  danger,
  accent,
}: SettingsRowProps) {
  const toggle = checked !== undefined
  const body = (
    <>
      <span
        className={cn(
          "inline-flex size-9 shrink-0 items-center justify-center rounded-xl",
          danger
            ? "bg-destructive/10 text-destructive-ink"
            : accent
              ? "bg-(--hub-soft) text-(--hub-fg)"
              : "bg-muted text-muted-foreground",
        )}
      >
        <Icon className="size-4.5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block text-base",
            danger && "text-destructive-ink",
            accent && "text-(--hub-fg)",
          )}
        >
          {title}
        </span>
        {value && (
          <span
            className={cn(
              "block text-[13px]",
              value === NOT_SET ? "text-muted-foreground" : "text-(--hub-fg)",
            )}
          >
            {value}
          </span>
        )}
        {sub && <span className="block text-[13px] text-muted-foreground">{sub}</span>}
      </span>
    </>
  )
  if (toggle)
    return (
      <label className="flex min-h-[60px] items-center gap-3 px-4 py-2">
        {body}
        <Switch
          checked={checked}
          onCheckedChange={onCheckedChange}
          disabled={disabled}
          aria-label={title}
          className="data-checked:bg-(--hub)"
        />
      </label>
    )
  // A row that only says something isn't a button, so it reads and looks as text.
  if (!onClick) return <div className="flex min-h-[60px] items-center gap-3 px-4 py-2">{body}</div>
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex min-h-[60px] w-full items-center gap-3 px-4 py-2 text-left hover:bg-accent disabled:opacity-50 disabled:hover:bg-transparent"
    >
      {body}
    </button>
  )
}

/** Three tiles that count what needs you, what is working and what runs later today; each opens Threads. */
export function RightNow({
  waiting,
  working,
  later,
  onOpen,
}: {
  waiting: number
  working: number
  later: number
  onOpen?: () => void
}) {
  const tiles = [
    [waiting, "Needs you", "text-info"],
    [working, "Working now", "text-(--hub-fg)"],
    [later, "Later today", "text-foreground"],
  ] as const
  return (
    <div className="grid grid-cols-3 gap-2">
      {tiles.map(([n, t, tone]) => (
        <button
          key={t}
          type="button"
          onClick={onOpen}
          className="flex min-h-20 flex-col items-start justify-between rounded-2xl bg-card p-3 text-left ring-1 ring-border hover:bg-accent"
        >
          <span className={cn("text-2xl font-semibold", tone)}>{n}</span>
          <span className="text-xs text-muted-foreground">{t}</span>
        </button>
      ))}
    </div>
  )
}

/** Soul, User and Memory, each with the date it changed. */
export function FileTiles({
  files,
  onOpen,
}: {
  files: { title: string; sub: string; when: string; icon: LucideIcon }[]
  onOpen?: (title: string) => void
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {files.map(({ title, sub, when, icon: Icon }) => (
        <button
          key={title}
          type="button"
          aria-label={`${title}, ${sub}, ${when}`}
          onClick={() => onOpen?.(title)}
          className="flex min-h-24 flex-col items-start gap-1 rounded-2xl bg-card p-3 text-left ring-1 ring-border hover:bg-accent"
        >
          <Icon aria-hidden className="size-5 text-(--hub-fg)" />
          <span className="text-sm font-semibold">{title}</span>
          <span className="text-[11px] text-muted-foreground">{when}</span>
        </button>
      ))}
    </div>
  )
}

/**
 * The Coin maker: twelve colours and 24 signs, each a 44 px radio with a name, and Shuffle, which
 * also changes the edge so two bots with one colour still look different.
 */
export function CoinMaker({
  coin,
  onChange,
}: {
  coin: CoinSpec
  onChange?: (coin: CoinSpec) => void
}) {
  const set = (o: Partial<CoinSpec>) => onChange?.({ ...coin, ...o })
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-center gap-4">
        <GlyphCoin coin={coin} size={88} label="Preview" />
        <button
          type="button"
          onClick={() =>
            set({
              lobes: 5 + Math.floor(Math.random() * 5),
              phase: Math.random(),
              hue: HUES[Math.floor(Math.random() * HUES.length)].hue,
              glyph: Math.floor(Math.random() * GLYPHS.length),
            })
          }
          className="inline-flex h-11 items-center gap-2 rounded-full bg-muted px-4 font-medium hover:bg-accent"
        >
          <ShuffleIcon className="size-4" /> Shuffle
        </button>
      </div>
      <div role="radiogroup" aria-label="Colour" className="grid grid-cols-6 gap-2">
        {HUES.map(({ name, hue }) => (
          <button
            key={name}
            type="button"
            role="radio"
            aria-checked={coin.hue === hue}
            aria-label={name}
            onClick={() => set({ hue })}
            className={cn(
              "size-11 rounded-full",
              coin.hue === hue && "ring-2 ring-foreground ring-offset-2 ring-offset-background",
            )}
            style={{ background: hubColor(hue) }}
          />
        ))}
      </div>
      <div role="radiogroup" aria-label="Sign" className="grid grid-cols-6 gap-2">
        {GLYPHS.map((d, i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={coin.glyph === i}
            aria-label={GLYPH_NAMES[i]}
            onClick={() => set({ glyph: i })}
            className={cn(
              "inline-flex size-11 items-center justify-center rounded-xl",
              coin.glyph === i
                ? "bg-(--hub-soft) text-(--hub-fg) ring-2 ring-(--hub)"
                : "bg-muted text-muted-foreground",
            )}
          >
            <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
              <path d={d} fill="currentColor" />
            </svg>
          </button>
        ))}
      </div>
    </div>
  )
}
