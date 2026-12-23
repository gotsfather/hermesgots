/**
 * Three bolder ways for Everyone's box to say who a new thread goes to, each leaving the model and
 * thinking controls where they are or folding them into the same choice:
 *
 * - **Face on the rim**: the bot sits on the box's top edge like a speaker, and the box takes its
 *   colour. Tap the face and the recent bots fan out along the rim.
 * - **Send to a face**: the send button is the bot. Tap sends to it; hold and the recent bots fan out
 *   in an arc, and letting go on one sends it there.
 * - **Who and with what**: one pill, face and model together; it opens one card that picks the bot,
 *   then that bot's model and thinking.
 */
import { ArrowUpIcon, CheckIcon, ChevronDownIcon, PlusIcon, UsersIcon } from "lucide-react"
import { useState, type CSSProperties, type ReactNode } from "react"

import type { Thinking } from "@/lib/thinking-level"
import { cn } from "@/lib/utils"
import { BOTS, botById, type Bot } from "./bots"
import { CoinFace } from "./coin-face"
import { EveryoneFrame, EveryoneList, RECENT, modelOf, threadsSub } from "./all-bots-board"
import { HubScope } from "./hub-scope"
import { ModelPill } from "./model-picker"
import { FootSlot } from "./page-frame"
import { useDevice } from "./responsive"
import { StartBox, StartSend } from "./start-box"
import { ThinkingPicker } from "./thinking-chip"

export type BoxIdea = "rim" | "send" | "pair"

function Plus() {
  return (
    <button
      type="button"
      aria-label="Add a photo, file or skill"
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
    >
      <PlusIcon className="size-5" />
    </button>
  )
}

/** The model and thinking controls as the box draws them today, for the bot picked. */
function Pills({ bot, model = true }: { bot: Bot; model?: boolean }) {
  const [level, setLevel] = useState<Thinking>("medium")
  return model ? (
    <span className="mr-1 -ml-1.5 flex min-w-0 shrink items-center">
      <ModelPill {...modelOf(bot)} open={false} onClick={() => {}} />
    </span>
  ) : (
    <span className="mr-1 -ml-1.5 flex shrink-0 items-center">
      <ThinkingPicker level={level} onPick={setLevel} />
    </span>
  )
}

/** The box in the picked bot's own colour: its wash on the box, its colour on Send. */
const TINT =
  "[&_[data-slot=composer-box]]:bg-(--hub-soft) [&_[data-slot=composer-box]]:ring-1 [&_[data-slot=composer-box]]:ring-(--hub)/25"

// ---------------------------------------------------------------------------------------------
// Face on the rim
// ---------------------------------------------------------------------------------------------

function RimBox({ open: startOpen, typed }: { open?: boolean; typed?: string }) {
  const [bot, setBot] = useState<Bot>(RECENT[0])
  const [open, setOpen] = useState(Boolean(startOpen))
  const [text, setText] = useState(typed ?? "")
  const others = [...RECENT, botById("chef"), botById("ledger")].filter((b) => b.id !== bot.id)
  return (
    <HubScope bot={bot} className={cn("relative pt-6", TINT)}>
      <div className="absolute top-0 left-7 z-10 flex items-center gap-1.5">
        <button
          type="button"
          aria-label={`Goes to ${bot.name}. Change`}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="inline-flex items-center gap-2 rounded-full bg-background py-1 pr-3 pl-1 shadow-sm ring-1 ring-(--hub)/30"
        >
          <CoinFace coin={bot} size={36} cue={false} />
          <span className="text-sm font-semibold text-(--hub-fg)">{bot.name}</span>
        </button>
        {open && (
          <div
            role="listbox"
            aria-label="Send it to"
            className="flex items-center gap-1 rounded-full bg-background p-1 shadow-sm ring-1 ring-border"
          >
            {others.map((b, i) => (
              <button
                key={b.id}
                type="button"
                role="option"
                aria-selected={false}
                aria-label={b.name}
                onClick={() => {
                  setBot(b)
                  setOpen(false)
                }}
                style={{ animationDelay: `${i * 30}ms` } as CSSProperties}
                className="inline-flex size-9 items-center justify-center rounded-full hover:bg-accent"
              >
                <CoinFace coin={b} size={30} cue={false} />
              </button>
            ))}
            <button
              type="button"
              aria-label="Every bot"
              className="inline-flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
            >
              <UsersIcon className="size-4" />
            </button>
          </div>
        )}
      </div>
      <StartBox
        value="thread"
        text={text}
        onText={setText}
        placeholder="Start a new thread"
        className="[&_[data-slot=composer-box]]:pt-4"
        before={
          <>
            <Plus />
            <Pills bot={bot} />
          </>
        }
        onTalk={() => {}}
        after={(t) => <StartSend typed={t} />}
      />
    </HubScope>
  )
}

// ---------------------------------------------------------------------------------------------
// Send to a face
// ---------------------------------------------------------------------------------------------

/**
 * The rings a held send button fans its bots into: a quarter circle up and left of it, the nearest
 * ring holding the most recent bots, each ring further out holding more. Three rings hold fifteen.
 */
const RINGS = [
  { r: 80, n: 3 },
  { r: 136, n: 5 },
  { r: 192, n: 7 },
]

/** How far out the fan reaches with this many faces in it. */
function outerRadius(n: number) {
  let left = n
  for (const ring of RINGS) {
    if (left <= ring.n) return ring.r
    left -= ring.n
  }
  return RINGS[RINGS.length - 1].r
}

/** Where the i-th bot of the fan stands, from the send button's centre. */
function fanAt(i: number) {
  let at = i
  for (const ring of RINGS) {
    if (at < ring.n) {
      // Each ring sits a little inside the quarter, so no face crowds the screen's edge or the box.
      const from = Math.PI / 2 + 0.06
      const span = Math.PI / 2 - 0.3
      const a = from + (ring.n === 1 ? 0 : (at / (ring.n - 1)) * span)
      return { x: Math.cos(a) * ring.r, y: -Math.sin(a) * ring.r }
    }
    at -= ring.n
  }
  return { x: 0, y: 0 }
}

const FAN_ORDER = [
  "scout",
  "courier",
  "chef",
  "ledger",
  "homelab",
  "inbox",
  "atlas",
  "tutor",
  "coder",
  "scribe",
  "planner",
  "garage",
  "lens",
  "sentry",
]

function SendFace({
  bot,
  typed,
  holding,
  over,
  fan,
  first,
  more,
  onPick,
}: {
  /** The fan ends on Every bot, which opens the whole list. */
  more?: number
  /** The bot a tap sends to; none before the reader has ever picked one. */
  bot?: Bot
  typed: boolean
  holding?: boolean
  /** The bot under the finger while held. */
  over?: Bot
  /** The bots the fan offers, nearest first. */
  fan: Bot[]
  /** Opened by a tap on a plain Send, so the fan says what it is for. */
  first?: boolean
  onPick: (bot: Bot) => void
}) {
  return (
    <span className="relative inline-flex size-11 shrink-0">
      {holding && first && (
        // Above the fan's outer ring, clear of every face.
        <span
          style={{ bottom: `${outerRadius(fan.length + (more ? 1 : 0)) + 52}px` }}
          className="absolute right-0 z-40 rounded-full bg-foreground px-3 py-1 text-xs font-semibold whitespace-nowrap text-background"
        >
          Send to…
        </span>
      )}
      {holding && over && fan.includes(over) && (
        // The name over every face, so no coin drawn later covers it.
        <span
          style={{
            transform: `translate(calc(${fanAt(fan.indexOf(over)).x}px - 50% + 22px), ${fanAt(fan.indexOf(over)).y - 38}px)`,
          }}
          className="pointer-events-none absolute top-0 left-0 z-40 rounded-full bg-foreground px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-background"
        >
          {over.name}
        </span>
      )}
      {holding &&
        fan.map((b, i) => {
          const { x, y } = fanAt(i)
          const lit = over?.id === b.id
          return (
            <button
              key={b.id}
              type="button"
              aria-label={`Send to ${b.name}`}
              onClick={() => onPick(b)}
              style={{ transform: `translate(${x}px, ${y}px)` }}
              className="absolute inset-0 z-20 inline-flex items-center justify-center"
            >
              <span
                className={cn(
                  "inline-flex rounded-full bg-background shadow-md ring-2 transition-transform",
                  lit ? "scale-125 ring-foreground" : "ring-background",
                )}
              >
                <CoinFace coin={b} size={40} cue={false} />
              </span>
            </button>
          )
        })}
      {holding && more !== undefined && (
        <button
          type="button"
          aria-label={`Every bot, ${more} more`}
          style={{
            transform: `translate(${fanAt(fan.length).x}px, ${fanAt(fan.length).y}px)`,
          }}
          className="absolute inset-0 z-20 inline-flex items-center justify-center"
        >
          <span className="inline-flex size-10 items-center justify-center rounded-full bg-background text-xs font-semibold shadow-md ring-2 ring-background">
            +{more}
          </span>
        </button>
      )}
      {bot ? (
        <button
          type="submit"
          aria-label={`Send to ${bot.name}. Hold for another bot`}
          className={cn(
            "relative inline-flex size-11 items-center justify-center rounded-full transition-opacity",
            !typed && !holding && "opacity-60 grayscale",
          )}
        >
          <CoinFace coin={bot} size={44} cue={false} />
          {typed && (
            <span className="absolute -right-1 -bottom-1 inline-flex size-5 items-center justify-center rounded-full bg-foreground text-background ring-2 ring-muted">
              <ArrowUpIcon className="size-3" />
            </span>
          )}
        </button>
      ) : (
        <button
          type="button"
          aria-label="Send to…"
          aria-expanded={holding}
          className={cn(
            "inline-flex size-11 items-center justify-center rounded-full",
            typed ? "bg-foreground text-background" : "bg-muted-foreground/25 text-background",
          )}
        >
          <ArrowUpIcon className="size-5" />
        </button>
      )}
    </span>
  )
}

function SendBox({
  holding,
  typed,
  count = 4,
  first,
  capped,
}: {
  /** The fan holds the most recent bots only, ending on Every bot. */
  capped?: number
  holding?: boolean
  typed?: string
  /** How many bots the fan holds. */
  count?: number
  /** No bot picked here yet: Send is plain, and a tap opens the fan. */
  first?: boolean
}) {
  const [bot, setBot] = useState<Bot | undefined>(first ? undefined : RECENT[0])
  const [text, setText] = useState(typed ?? "")
  const fan = FAN_ORDER.slice(0, capped ? Math.min(capped, count) : count).map(botById)
  const scope = bot ?? RECENT[0]
  return (
    <HubScope bot={scope} className="relative">
      {holding && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 -top-64 bottom-0 z-10 bg-linear-to-t from-background/80 via-background/60 to-transparent"
        />
      )}
      <StartBox
        value="thread"
        text={text}
        onText={setText}
        placeholder={bot ? `Start a new thread with ${bot.name}` : "Start a new thread"}
        before={
          <>
            <Plus />
            <Pills bot={scope} />
          </>
        }
        after={(t) => (
          <SendFace
            bot={bot}
            typed={t}
            holding={holding}
            first={first}
            fan={fan}
            more={capped && count > capped ? count - capped : undefined}
            over={holding && !first ? fan[Math.min(3, fan.length - 1)] : undefined}
            onPick={setBot}
          />
        )}
      />
    </HubScope>
  )
}

// ---------------------------------------------------------------------------------------------
// Who and with what
// ---------------------------------------------------------------------------------------------

const MODELS: Record<string, string[]> = {
  anthropic: ["claude-opus-5-5", "claude-sonnet-5-6", "claude-haiku-5-5"],
  google: ["gemini-3-pro", "gemini-3-flash"],
  deepseek: ["deepseek-v3.2", "deepseek-r2"],
}
const LEVELS: Thinking[] = ["low", "medium", "high", "max"]
const LEVEL_WORD: Partial<Record<Thinking, string>> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  max: "Max",
}

function PairPill({
  bot,
  model,
  open,
  onClick,
}: {
  bot: Bot
  model: string
  open: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={`${bot.name} on ${model}. Change`}
      aria-expanded={open}
      onClick={onClick}
      className={cn(
        "mr-1 -ml-1 inline-flex h-9 min-w-0 shrink items-center gap-1.5 rounded-full pr-2.5 pl-1 text-[13px] whitespace-nowrap hover:bg-accent",
        open ? "bg-accent" : "bg-background ring-1 ring-border ring-inset",
      )}
    >
      <CoinFace coin={bot} size={26} cue={false} />
      <span className="shrink-0 font-semibold">{bot.name}</span>
      <span className="min-w-0 truncate text-muted-foreground">{model}</span>
      <ChevronDownIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
    </button>
  )
}

function PairCard({
  bot,
  model,
  level,
  onBot,
  onModel,
  onLevel,
}: {
  bot: Bot
  model: string
  level: Thinking
  onBot: (b: Bot) => void
  onModel: (m: string) => void
  onLevel: (l: Thinking) => void
}) {
  const phone = useDevice() === "phone"
  const bots = [...RECENT, ...BOTS.filter((b) => !RECENT.includes(b)).slice(0, 5)]
  const head = (t: string) => (
    <p className="px-2 pt-1 pb-1.5 text-xs font-medium text-muted-foreground">{t}</p>
  )
  const who = phone ? (
    <div className="flex [scrollbar-width:none] gap-1 overflow-x-auto px-1 pb-2">
      {bots.map((b) => (
        <button
          key={b.id}
          type="button"
          aria-pressed={b.id === bot.id}
          onClick={() => onBot(b)}
          className={cn(
            "flex w-16 shrink-0 flex-col items-center gap-1 rounded-2xl py-2",
            b.id === bot.id && "bg-accent",
          )}
        >
          <CoinFace coin={b} size={40} cue={false} />
          <span className="max-w-full truncate text-xs font-medium">{b.name}</span>
        </button>
      ))}
    </div>
  ) : (
    <div className="flex max-h-72 flex-col overflow-y-auto">
      {bots.map((b) => (
        <button
          key={b.id}
          type="button"
          aria-pressed={b.id === bot.id}
          onClick={() => onBot(b)}
          className={cn(
            "flex min-h-11 items-center gap-2.5 rounded-2xl px-2 text-left text-sm font-medium hover:bg-accent",
            b.id === bot.id && "bg-accent",
          )}
        >
          <CoinFace coin={b} size={28} cue={false} />
          <span className="min-w-0 flex-1 truncate">{b.name}</span>
        </button>
      ))}
    </div>
  )
  const what = (
    <div className="flex flex-col">
      {head(`${bot.name}’s models`)}
      {(MODELS[modelOf(bot).provider] ?? []).map((m) => (
        <button
          key={m}
          type="button"
          aria-pressed={m === model}
          onClick={() => onModel(m)}
          className="flex min-h-11 items-center gap-2 rounded-2xl px-2 text-left text-sm hover:bg-accent"
        >
          <span className="min-w-0 flex-1 truncate">{m}</span>
          {m === model && <CheckIcon aria-hidden className="size-4 text-(--hub)" />}
        </button>
      ))}
      {head("Thinking")}
      <div className="flex gap-1 px-1 pb-1">
        {LEVELS.map((l) => (
          <button
            key={l}
            type="button"
            aria-pressed={l === level}
            onClick={() => onLevel(l)}
            className={cn(
              "h-9 flex-1 rounded-full text-[13px] font-semibold",
              l === level ? "bg-(--hub) text-primary-foreground" : "bg-muted text-muted-foreground",
            )}
          >
            {LEVEL_WORD[l]}
          </button>
        ))}
      </div>
    </div>
  )
  return (
    <div className="overflow-hidden rounded-3xl bg-popover p-1.5 shadow-lg ring-1 ring-border">
      {phone ? (
        <>
          {head("Who")}
          {who}
          {what}
        </>
      ) : (
        <div className="grid grid-cols-[200px_1fr] gap-1.5">
          <div className="border-r border-border pr-1.5">
            {head("Who")}
            {who}
          </div>
          {what}
        </div>
      )}
    </div>
  )
}

function PairBox({ open: startOpen }: { open?: boolean }) {
  const [bot, setBot] = useState<Bot>(startOpen ? botById("scout") : RECENT[0])
  const [model, setModel] = useState(modelOf(bot).model)
  const [level, setLevel] = useState<Thinking>("medium")
  const [open, setOpen] = useState(Boolean(startOpen))
  const [text, setText] = useState("")
  return (
    <HubScope bot={bot}>
      <StartBox
        value="thread"
        text={text}
        onText={setText}
        placeholder="Start a new thread"
        menu={
          open ? (
            <PairCard
              bot={bot}
              model={model}
              level={level}
              onBot={(b) => {
                setBot(b)
                setModel(modelOf(b).model)
              }}
              onModel={setModel}
              onLevel={setLevel}
            />
          ) : undefined
        }
        before={
          <>
            <Plus />
            <PairPill bot={bot} model={model} open={open} onClick={() => setOpen(!open)} />
          </>
        }
        onTalk={() => {}}
        after={(t) => <StartSend typed={t} />}
      />
    </HubScope>
  )
}

// ---------------------------------------------------------------------------------------------

export function EveryoneBox({
  idea,
  open,
  typed,
  count,
  first,
  capped,
}: {
  /** The fan holds this many recent bots and ends on Every bot. */
  capped?: number
  idea: BoxIdea
  /** How many bots the send button's fan holds. */
  count?: number
  /** No bot picked yet: the send button is plain. */
  first?: boolean
  /** The idea's picker is open: the rim's fan, the send button held, the pair's card. */
  open?: boolean
  typed?: string
}) {
  let box: ReactNode
  if (idea === "rim") box = <RimBox open={open} typed={typed} />
  else if (idea === "send")
    box = <SendBox holding={open} typed={typed} count={count} first={first} capped={capped} />
  else box = <PairBox open={open} />
  return (
    <EveryoneFrame
      current="chat"
      title="Everyone’s threads"
      sub={threadsSub}
      foot={<FootSlot>{box}</FootSlot>}
    >
      <EveryoneList mark="face" />
    </EveryoneFrame>
  )
}
