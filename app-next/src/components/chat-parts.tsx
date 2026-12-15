/**
 * The pieces a chat log is made of in the redesign. Most are today's: the bot's words, your bubbles
 * with their queued and failed states, the work line with its steps, the helper card. What is new is
 * their shape: your bubbles cap at 290 px with 22 px corners, and the work line is a hairline so it
 * reads quieter than the answer.
 */
import {
  ArrowDownIcon,
  CheckIcon,
  ChevronRightIcon,
  FileIcon,
  LayersIcon,
  SquareIcon,
  XIcon,
} from "lucide-react"
import { useState } from "react"

import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"
import { useHold } from "./use-hold"
import type { Bot } from "./bots"
import { CoinFace } from "./coin-face"

/** Where the day changes, and where the news since you last looked starts. */
export function DayLine({ label, news }: { label: string; news?: boolean }) {
  return (
    <div
      role="separator"
      aria-label={label}
      className={cn(
        "flex items-center gap-3 py-2 text-xs font-medium",
        news ? "text-info" : "text-muted-foreground",
      )}
    >
      <span className={cn("h-px flex-1", news ? "bg-info/30" : "bg-border")} />
      {label}
      <span className={cn("h-px flex-1", news ? "bg-info/30" : "bg-border")} />
    </div>
  )
}

export type SendState = "sent" | "queued" | "failed" | "steer"

/** Your message. Queued ones wait outlined with Send now and Remove; failed ones keep Retry. */
export function MyBubble({
  text,
  state = "sent",
  botName,
  onAgain,
  onRemove,
  files,
}: {
  text: string
  state?: SendState
  botName: string
  /** The names of the files the message carried. */
  files?: string[]
  /** Try again on a failed one, Send now on a queued one. */
  onAgain?: () => void
  onRemove?: () => void
}) {
  const queued = state === "queued"
  const failed = state === "failed"
  return (
    <div className="flex flex-col items-end gap-1">
      {files?.map((name, at) => (
        <span
          key={`${name}-${at}`}
          className="inline-flex max-w-[290px] items-center gap-1.5 rounded-2xl bg-muted px-3 py-2 text-sm font-medium"
        >
          <FileIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="truncate">{name}</span>
        </span>
      ))}
      {text && (
        <p
          className={cn(
            "max-w-[290px] rounded-[22px] px-4 py-2.5 text-base break-words whitespace-pre-wrap",
            queued ? "bg-background ring-[1.5px] ring-border ring-inset" : "bg-muted",
            failed && "ring-[1.5px] ring-destructive/50 ring-inset",
            queued && "opacity-85",
          )}
        >
          {text}
        </p>
      )}
      {(queued || failed) && (
        <div className="flex items-center gap-1 text-xs">
          <span className={failed ? "font-medium text-destructive-ink" : "text-muted-foreground"}>
            {failed ? "Not sent" : `Next up, after ${botName} finishes`}
          </span>
          {onAgain && (
            <button
              type="button"
              onClick={onAgain}
              className="h-11 rounded-full bg-muted px-3 font-medium whitespace-nowrap hover:bg-accent"
            >
              {failed ? "Try again" : "Send now"}
            </button>
          )}
          {onRemove && (
            <button
              type="button"
              onClick={onRemove}
              className="h-11 rounded-full px-3 text-muted-foreground hover:bg-accent"
            >
              Remove
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/** The bot's words, full width. A super agent's members sign theirs with a 20 px face. */
export function BotText({
  text,
  by,
  caret,
  stopped,
  onHold,
}: {
  text: string
  by?: Bot
  caret?: boolean
  stopped?: boolean
  /** Held, right-clicked or menu-keyed: the message's actions. */
  onHold?: () => void
}) {
  const hold = useHold(onHold)
  return (
    <div
      className="flex flex-col gap-1 rounded-lg outline-none select-text focus-visible:ring-2 focus-visible:ring-ring"
      {...hold}
    >
      {by && (
        <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
          <CoinFace coin={by} size={20} /> {by.name}
        </span>
      )}
      <p
        className={cn(
          "text-base leading-relaxed break-words whitespace-pre-wrap",
          stopped && "text-muted-foreground",
        )}
      >
        {text}
        {stopped && " …"}
        {caret && (
          <span
            aria-hidden
            className="ml-0.5 inline-block h-4 w-0.5 translate-y-0.5 bg-foreground motion-safe:animate-pulse"
          />
        )}
      </p>
    </div>
  )
}

export interface Step {
  t: string
  /** The call behind the step, shown under "Show the technical bits". */
  d?: string
}

interface WorkRowProps {
  title: string
  steps: Step[]
  done?: boolean
  stopped?: boolean
  defaultOpen?: boolean
  defaultTech?: boolean
}

/** One job: a spinner while it runs, a tick once it is done, and its steps a tap away. */
export function WorkRow({ title, steps, done, stopped, defaultOpen, defaultTech }: WorkRowProps) {
  const [open, setOpen] = useState(!!defaultOpen)
  const [tech, setTech] = useState(!!defaultTech)
  const n = steps.length
  const sub = stopped
    ? `You stopped it after ${n} ${n === 1 ? "step" : "steps"}`
    : done
      ? `${n} ${n === 1 ? "step" : "steps"} · tap to see them`
      : (steps[n - 1]?.t ?? "Starting")
  return (
    <div className="rounded-2xl ring-1 ring-border">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-12 w-full items-center gap-3 px-3 py-1.5 text-left"
      >
        {stopped ? (
          <SquareIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        ) : done ? (
          <CheckIcon aria-hidden className="size-4 shrink-0 text-(--hub-fg)" />
        ) : (
          <Spinner aria-hidden className="shrink-0 text-(--hub)" />
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{title}</span>
          <span className="block truncate text-xs text-muted-foreground">{sub}</span>
        </span>
        <ChevronRightIcon
          aria-hidden
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none",
            open && "rotate-90",
          )}
        />
      </button>
      {open && (
        <div className="flex flex-col gap-2 px-3 pb-3">
          <ol className="flex flex-col gap-2 border-l border-border pl-3">
            {steps.map((s, i) => (
              <li key={i} className="text-sm">
                <span className="flex items-center gap-2">
                  <span
                    aria-hidden
                    className={cn(
                      "size-1.5 rounded-full",
                      !done && i === n - 1 ? "bg-(--hub)" : "bg-border",
                    )}
                  />
                  {s.t}
                </span>
                {tech && s.d && (
                  <code className="mt-1 block rounded-md bg-muted px-2 py-1 font-mono text-xs text-muted-foreground">
                    {s.d}
                  </code>
                )}
              </li>
            ))}
          </ol>
          <button
            type="button"
            onClick={() => setTech(!tech)}
            className="h-11 self-start rounded-full px-2 text-xs font-medium whitespace-nowrap text-muted-foreground hover:bg-accent"
          >
            {tech ? "Hide the technical bits" : "Show the technical bits"}
          </button>
        </div>
      )}
    </div>
  )
}

/** A helper's own work (today's subagent), or a thread made from a message: a card that opens it. */
export function ThreadCard({ title, sub }: { title: string; sub: string }) {
  return (
    <button
      type="button"
      className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-muted/60 px-3 text-left hover:bg-accent"
    >
      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-(--hub-soft) text-(--hub-fg)">
        <LayersIcon className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{title}</span>
        <span className="block truncate text-xs text-muted-foreground">{sub}</span>
      </span>
      <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
    </button>
  )
}

/** Another bot asked for a one-off answer (agent_ask): its face, what was asked, and that it answered. */
export function HandoffCard({ bot, title, sub }: { bot: Bot; title: string; sub: string }) {
  return (
    <div className="flex min-h-14 items-center gap-3 rounded-2xl px-3 ring-1 ring-border">
      <CoinFace coin={bot} size={32} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{title}</span>
        <span className="block truncate text-xs text-muted-foreground">{sub}</span>
      </span>
    </div>
  )
}

/** The line in the log that points down at a docked card. */
export function WaitLine({ text }: { text: string }) {
  return (
    <p className="flex items-center gap-2 text-sm font-medium text-info">
      <ArrowDownIcon className="size-4" aria-hidden /> {text}
    </p>
  )
}

/** The quiet record of what you answered. */
export function AnswerLine({ text, deny }: { text: string; deny?: boolean }) {
  return (
    <p
      className={cn(
        "inline-flex items-center gap-1.5 self-start rounded-full px-3 py-1 text-xs font-medium",
        deny ? "bg-muted text-muted-foreground" : "bg-(--hub-soft) text-(--hub-fg)",
      )}
    >
      {deny ? (
        <XIcon className="size-3.5" aria-hidden />
      ) : (
        <CheckIcon className="size-3.5" aria-hidden />
      )}{" "}
      {text}
    </p>
  )
}

/** Under your message while the bot thinks: its face and one of the app's rotating words. */
export function StatusLine({ bot, word }: { bot: Bot; word: string }) {
  return (
    <p role="status" className="flex items-center gap-2 text-sm font-medium text-(--hub-fg)">
      <CoinFace coin={bot} state="busy" size={24} /> {word}
    </p>
  )
}
