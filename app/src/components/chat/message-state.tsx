import { AlertCircleIcon, ClockIcon, RotateCcwIcon } from "lucide-react"
import type { ComponentProps, ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { FAILED, NOT_SENT } from "@/lib/words"

/**
 * The states of a message the reader is told about, in one vocabulary: one word each, and the word
 * is always the state, never a sentence. What happened — the host's own reason, a provider's refusal
 * — follows it after a middle dot, and the things the reader can do follow that.
 *
 * Every state of a message reads here, wherever the message is drawn, so a send that didn't go and a
 * reply that failed look like the same kind of news at the same weight. The reason belongs on this
 * line rather than in a banner above the thread: one message, one place to read about it.
 */
export type MessageStateKind = "queued" | "notSent" | "failed"

const LABELS: Record<MessageStateKind, string> = {
  queued: "Queued",
  notSent: NOT_SENT,
  failed: FAILED,
}

/** Which states read as something on its way rather than as a fault: one choice, per state. */
const WAITING: ReadonlySet<MessageStateKind> = new Set(["queued"])

const ICONS: Record<MessageStateKind, typeof ClockIcon> = {
  queued: ClockIcon,
  notSent: AlertCircleIcon,
  failed: AlertCircleIcon,
}

/**
 * One message's state, as the line under it: its mark and word, its reason where one is known, and
 * its actions. Muted while something is on its way and the accent colour when it is a fault, so no
 * state is louder than another because of where it happens to be drawn.
 */
export function MessageState({
  kind,
  reason,
  children,
  className,
  ...rest
}: {
  kind: MessageStateKind
  /** What happened, in the words of whoever said it; never a sentence the app made up. */
  reason?: string
  children?: ReactNode
} & ComponentProps<"div">) {
  const Icon = ICONS[kind]
  return (
    <div
      {...rest}
      data-message-state={kind}
      className={cn(
        "-my-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs",
        WAITING.has(kind) ? "text-muted-foreground" : "text-destructive",
        className,
      )}
    >
      <Icon data-icon="inline-start" className="size-3.5 shrink-0" aria-hidden />
      <span data-message-state-label>{LABELS[kind]}</span>
      {reason ? (
        <>
          <span aria-hidden>·</span>
          <span data-message-state-reason className="min-w-0 text-muted-foreground">
            {reason}
          </span>
        </>
      ) : null}
      {children}
    </div>
  )
}

/**
 * The one control a failed reply offers: ask the same request again. It sits on the state line, so a
 * failure and the way out of it read as one row, exactly as a send's do.
 */
export function MessageStateRetry({
  onClick,
  disabled,
}: {
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <Button
      data-retry
      variant="ghost"
      size="sm"
      className="min-h-11 gap-1.5 px-2 text-xs"
      disabled={disabled}
      onClick={onClick}
    >
      <RotateCcwIcon data-icon="inline-start" />
      Retry
    </Button>
  )
}

/**
 * The two controls a held message offers: send it again, and take it back. Both are words, so a
 * control reads the same wherever it is offered — `Retry` for a send that failed, `Send now` for one
 * the paused queue is holding, and `Remove` for taking either back.
 */
export function MessageStateActions({
  send,
  onSend,
  onRemove,
}: {
  /** The control that sends it, where one is offered: a paused queue's, or a failed send's. */
  send?: { label: string; icon?: ReactNode }
  onSend?: () => void
  onRemove: () => void
}) {
  return (
    <span className="ml-auto flex items-center gap-1">
      {send ? (
        <Button
          data-send-state
          variant="ghost"
          size="sm"
          className="min-h-11 gap-1.5 px-2 text-xs"
          onClick={onSend}
        >
          {send.icon}
          {send.label}
        </Button>
      ) : null}
      <Button
        data-remove-state
        variant="ghost"
        size="sm"
        className="min-h-11 gap-1.5 px-2 text-xs"
        aria-label="Remove message"
        onClick={onRemove}
      >
        Remove
      </Button>
    </span>
  )
}
