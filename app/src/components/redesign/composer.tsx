/**
 * The box at the bottom of a chat, and what sits on its top edge. One button does three jobs: it
 * talks while the box is empty, sends once there is text, and stops the bot while it works. While the
 * bot is busy and you type, the edge asks how to send it: Next joins the host's queue, Right now is
 * today's steer.
 */
import { ArrowUpIcon, FileIcon, MicIcon, PlusIcon, SquareIcon } from "lucide-react"
import { useId, type ReactNode } from "react"

import { cn } from "@/lib/utils"

interface ComposerProps {
  botName: string
  value: string
  onChange?: (value: string) => void
  onSend?: () => void
  onStop?: () => void
  onPlus?: () => void
  busy?: boolean
  placeholder?: string
  /** What sits on the box's top edge: the busy choice, an offline note, or the files chip. */
  edge?: ReactNode
  className?: string
}

export function Composer({
  botName,
  value,
  onChange,
  onSend,
  onStop,
  onPlus,
  busy,
  placeholder,
  edge,
  className,
}: ComposerProps) {
  const typed = value.trim().length > 0
  const words = placeholder ?? (busy ? "Add to it, or ask something next" : `Message ${botName}`)
  return (
    <div className={cn("flex flex-col gap-2 px-4", className)}>
      {edge}
      <form
        className="flex h-[52px] items-center gap-1 rounded-[26px] bg-muted pr-1.5 pl-1"
        onSubmit={(e) => {
          e.preventDefault()
          if (typed) onSend?.()
        }}
      >
        <button
          type="button"
          aria-label="Add a photo, a file or a skill"
          onClick={onPlus}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
        >
          <PlusIcon className="size-5" />
        </button>
        <input
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && busy && !typed) onStop?.()
          }}
          placeholder={words}
          aria-label={words}
          className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
        />
        {typed ? (
          <button
            type="submit"
            aria-label={busy ? "Send next" : "Send"}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-(--hub) text-primary-foreground"
          >
            <ArrowUpIcon className="size-5" />
          </button>
        ) : busy ? (
          <button
            type="button"
            aria-label={`Stop ${botName}`}
            onClick={onStop}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-foreground text-background"
          >
            <SquareIcon className="size-3.5 fill-current" />
          </button>
        ) : (
          <button
            type="button"
            aria-label="Talk"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
          >
            <MicIcon className="size-5" />
          </button>
        )}
      </form>
    </div>
  )
}

/** Next or Right now, shown only while the bot works and you have typed something. */
export function SendChoice({
  botName,
  now,
  onChange,
}: {
  botName: string
  now: boolean
  onChange?: (now: boolean) => void
}) {
  const id = useId()
  return (
    <div className="flex items-center justify-between gap-2 px-1 text-sm">
      <span id={id} className="text-muted-foreground">
        {botName} is busy. Send it
      </span>
      <div role="radiogroup" aria-labelledby={id} className="flex rounded-full bg-muted p-0.5">
        {[
          ["Next", false],
          ["Right now", true],
        ].map(([label, value]) => (
          <button
            key={String(label)}
            type="button"
            role="radio"
            aria-checked={now === value}
            onClick={() => onChange?.(value as boolean)}
            className={cn(
              "h-11 rounded-full px-3 text-sm font-medium",
              now === value ? "bg-background shadow-sm" : "text-muted-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}

/** A line on the box's edge for an away host: the app's own words. */
export function EdgeNote({ children }: { children: ReactNode }) {
  return (
    <p className="self-center rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
      {children}
    </p>
  )
}

/** What this chat made, one tap from the box. */
export function MadeChip({ label }: { label: string }) {
  return (
    <button
      type="button"
      className="inline-flex h-11 items-center gap-1.5 self-start rounded-full bg-muted px-3 text-xs font-medium text-muted-foreground hover:bg-accent"
    >
      <FileIcon className="size-3.5" /> {label}
    </button>
  )
}
