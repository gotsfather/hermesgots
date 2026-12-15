/**
 * The composer while you talk, as today's app has it: Cancel, the mic's level, how long you've
 * talked, Stop (the words go into the composer) and Send (they go straight to the bot). While the
 * host writes it down the bar says so, and a take that fails says why, with Retry.
 */
import { ArrowUpIcon, RotateCwIcon, SquareIcon, XIcon } from "lucide-react"
import { useEffect, useRef, useState, type MouseEvent } from "react"

import { BARS } from "@/chat-next/take"
import { keyboardClick } from "@/lib/keyboard-click"
import { cn } from "@/lib/utils"

const FLAT = Array<number>(BARS).fill(0)

export type VoiceState = "listening" | "hearing" | "failed"

function clock(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
}

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [])
  return (
    <span className="w-10 shrink-0 text-right text-sm text-muted-foreground tabular-nums">
      {clock(now - since)}
    </span>
  )
}

const ROUND = "inline-flex size-11 shrink-0 items-center justify-center rounded-full"

export function VoiceBar({
  state,
  levels,
  startedAt,
  failure,
  onCancel,
  onStop,
  onSend,
  onRetry,
}: {
  state: VoiceState
  levels?: number[]
  startedAt?: number
  /** Why the take failed: the bar's one line while it is failed. */
  failure?: string
  onCancel: () => void
  onStop: () => void
  onSend: () => void
  onRetry: () => void
}) {
  // Escape cancels the take, read before anything else that listens for it.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      event.preventDefault()
      event.stopPropagation()
      onCancel()
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [onCancel])

  // The bar takes the mic's place under the finger, so the press that started the take ends with a
  // click on whatever button sits there now: only a press that began on the bar counts.
  const pressed = useRef(false)
  const here = (action: () => void) => (event: MouseEvent) => {
    if (pressed.current || keyboardClick(event)) action()
  }
  const hearing = state === "hearing"
  const failed = state === "failed"

  return (
    <div
      role="group"
      aria-label="Talking to the bot"
      onPointerDownCapture={() => (pressed.current = true)}
      className="m-fade flex h-[52px] items-center gap-1 rounded-[26px] bg-muted px-1"
    >
      <button
        type="button"
        aria-label={failed ? "Dismiss" : "Cancel"}
        onClick={here(onCancel)}
        className={cn(ROUND, "text-muted-foreground hover:bg-accent")}
      >
        <XIcon className="size-5" />
      </button>
      {failed ? (
        <>
          <p
            role="alert"
            className="line-clamp-2 min-w-0 flex-1 px-1 text-sm leading-tight text-destructive-ink"
          >
            {failure ?? "Couldn’t write down what you said."}
          </p>
          <button
            type="button"
            onClick={here(onRetry)}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-(--hub) px-4 text-sm font-medium whitespace-nowrap text-primary-foreground"
          >
            <RotateCwIcon aria-hidden className="size-4" />
            Retry
          </button>
        </>
      ) : (
        <>
          <div
            aria-live="polite"
            className="flex h-11 min-w-0 flex-1 items-center justify-center gap-[3px] overflow-hidden"
          >
            {hearing ? (
              <span className="text-sm text-muted-foreground motion-safe:animate-pulse">
                Writing down what you said…
              </span>
            ) : (
              (levels ?? FLAT).map((level, index) => (
                <span
                  key={index}
                  className="w-[3px] shrink-0 rounded-full bg-foreground transition-[height] duration-75"
                  style={{ height: `${4 + level * 28}px` }}
                />
              ))
            )}
          </div>
          {startedAt !== undefined && !hearing && <Elapsed since={startedAt} />}
          <button
            type="button"
            aria-label="Stop"
            disabled={hearing}
            onClick={here(onStop)}
            className={cn(ROUND, "text-foreground hover:bg-accent disabled:opacity-50")}
          >
            <SquareIcon className="size-3.5 fill-current" />
          </button>
          <button
            type="button"
            aria-label="Send"
            disabled={hearing}
            onClick={here(onSend)}
            className={cn(ROUND, "bg-(--hub) text-primary-foreground disabled:opacity-50")}
          >
            <ArrowUpIcon className="size-5" />
          </button>
        </>
      )}
    </div>
  )
}
