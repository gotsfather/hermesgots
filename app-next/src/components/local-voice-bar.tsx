/**
 * The composer while a local take runs: the Dictation Dune animation draws the mound heaving with
 * the mic and carries each recognised word into the transcript as it streams in. Cancel, Stop and
 * Send stay the same 44 px controls as the hosted voice bar, and a failed take falls back to that
 * bar's sentence and Retry. The colours come from the app's theme tokens, read off the root.
 */
import { ArrowUpIcon, SquareIcon, XIcon } from "lucide-react"
import { useEffect, useRef, type MouseEvent } from "react"

import { DictationDune } from "@/components/ui/dictation-dune"
import { keyboardClick } from "@/lib/keyboard-click"
import { useDuneTokens } from "@/lib/dune-tokens"
import { cn } from "@/lib/utils"

import type { VoiceState } from "./voice-bar"

const ROUND = "inline-flex size-11 shrink-0 items-center justify-center rounded-full"

export function LocalVoiceBar({
  state,
  words,
  levels,
  onCancel,
  onStop,
  onSend,
}: {
  state: Exclude<VoiceState, "failed">
  /** The recognised words so far, in order. */
  words: string[]
  levels?: number[]
  onCancel: () => void
  onStop: () => void
  onSend: () => void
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

  // The bar takes the mic's place under the finger, so only a press that began here counts.
  const pressed = useRef(false)
  const here = (action: () => void) => (event: MouseEvent) => {
    if (pressed.current || keyboardClick(event)) action()
  }
  const tokens = useDuneTokens()
  const hearing = state === "hearing"
  const level = levels?.length ? Math.min(1, Math.max(...levels.slice(-3))) : undefined
  // A paused or silent take trails off; the Dune's own gentle wave keeps the mound alive otherwise.

  return (
    <div
      role="group"
      aria-label="Talking to the bot"
      data-slot="local-dictation"
      onPointerDownCapture={() => (pressed.current = true)}
      className="m-fade"
    >
      <DictationDune
        look="glyphs"
        words={words}
        listening={!hearing}
        processing={hearing}
        level={level}
        placeholder="Go ahead…"
        listeningLabel="Go ahead…"
        processingLabel="Writing down…"
        ariaLabel="Local dictation"
        showButton={false}
        color={tokens.color}
        muted={tokens.muted}
        surface={tokens.surface}
        border={tokens.border}
        buttonColor={tokens.buttonColor}
        font={tokens.font}
        footer={
          <div className="pointer-events-none absolute inset-0 z-[4] flex items-end justify-between p-2">
            <button
              type="button"
              aria-label="Cancel"
              onClick={here(onCancel)}
              className={cn(
                ROUND,
                "pointer-events-auto bg-secondary text-muted-foreground hover:bg-accent",
              )}
            >
              <XIcon className="size-5" />
            </button>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Stop"
                disabled={hearing}
                onClick={here(onStop)}
                className={cn(
                  ROUND,
                  "pointer-events-auto bg-secondary text-foreground hover:bg-accent disabled:opacity-50",
                )}
              >
                <SquareIcon className="size-3.5 fill-current" />
              </button>
              <button
                type="button"
                aria-label="Send"
                disabled={hearing}
                onClick={here(onSend)}
                className={cn(
                  ROUND,
                  "pointer-events-auto bg-(--hub) text-primary-foreground disabled:opacity-50",
                )}
              >
                <ArrowUpIcon className="size-5" />
              </button>
            </div>
          </div>
        }
      />
    </div>
  )
}
