/**
 * The Mac app's hold-to-dictate overlay as drawn, at the foot of a transparent window: the Dune view
 * with the mound and the words as they are heard, or a compact bar with the level and the clock like
 * a hosted take's, then one line saying where the words went. `src/hold/hold-overlay.tsx` drives it;
 * the Dictation board draws it too.
 */
import { ClipboardIcon } from "lucide-react"
import { useEffect, useState } from "react"

import { BARS } from "@/chat-next/take"
import type { LocalTakeStage } from "@/chat-next/local-take"
import { DictationDune } from "@/components/ui/dictation-dune"
import { Spinner } from "@/components/ui/spinner"
import type { HoldLook } from "@/lib/desktop-dictation"
import { DICTATION_FOOTER_INSET } from "@/lib/dune-layout"
import { useDuneTokens } from "@/lib/dune-tokens"
import { cn } from "@/lib/utils"

export type HoldPhase = "hidden" | "listening" | LocalTakeStage | "outcome"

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

/** Where a take's words go: the app in front, by its icon (or its initial), or the clipboard. */
export interface HoldTarget {
  name: string
  /** A PNG data URL of the app's icon. */
  icon?: string | null
}

function Destination({ target }: { target?: HoldTarget | null }) {
  if (!target)
    return (
      <ClipboardIcon
        data-slot="hold-destination"
        aria-label="Clipboard"
        className="size-6 shrink-0 text-muted-foreground"
      />
    )
  if (target.icon)
    return (
      <img
        data-slot="hold-destination"
        src={target.icon}
        alt={target.name}
        width={28}
        height={28}
        className="size-7 shrink-0"
      />
    )
  return (
    <span
      data-slot="hold-destination"
      aria-label={target.name}
      className="inline-flex size-7 shrink-0 items-center justify-center rounded-[7px] bg-muted text-sm font-semibold text-muted-foreground"
    >
      {target.name.slice(0, 1).toUpperCase()}
    </span>
  )
}

/** The overlay as drawn: a card at the foot of a transparent window, or nothing. */
export function HoldOverlayView({
  look,
  phase,
  words = [],
  levels,
  startedAt,
  note,
  target,
}: {
  look: HoldLook
  phase: HoldPhase
  words?: string[]
  levels?: number[]
  startedAt?: number
  /** The one line an outcome or a refusal shows. */
  note?: string
  /** The app the words will be pasted into; none where they'll stay on the clipboard. */
  target?: HoldTarget | null
}) {
  const tokens = useDuneTokens()
  const shown = phase !== "hidden"
  const hearing = phase === "writing" || phase === "cleaning"
  const level = levels?.length ? Math.min(1, Math.max(...levels.slice(-3))) : undefined
  const status = phase === "cleaning" ? "Tidying" : "Writing"
  return (
    <div
      data-slot="hold-overlay"
      data-phase={phase}
      className={cn(
        "pointer-events-none absolute inset-0 flex items-end justify-center p-3 transition-opacity duration-150 motion-reduce:transition-none",
        shown ? "opacity-100" : "opacity-0",
      )}
      style={
        {
          "--hub": "color-mix(in oklch, var(--foreground) 55%, var(--background))",
        } as React.CSSProperties
      }
    >
      {phase === "outcome" ? (
        <div
          role="status"
          className="rounded-full bg-card px-4 py-2.5 text-sm font-medium shadow-lg ring-1 ring-border"
        >
          {note}
        </div>
      ) : look === "dune" && shown ? (
        <div className="w-full max-w-[560px] overflow-hidden rounded-[26px] bg-card shadow-xl ring-1 ring-border">
          <DictationDune
            look="glyphs"
            words={words}
            listening={!hearing}
            processing={hearing}
            level={level}
            placeholder="Go ahead…"
            listeningLabel="Go ahead…"
            processingLabel={status}
            ariaLabel="Dictation"
            showButton={false}
            color={tokens.color}
            moundColor="var(--hub)"
            glyphColor="color-mix(in oklch, var(--foreground) 76%, var(--hub))"
            muted={tokens.muted}
            surface="transparent"
            border="transparent"
            buttonColor={tokens.buttonColor}
            font={tokens.font}
            footerInset={DICTATION_FOOTER_INSET}
            fill
            footer={
              // Where the composer keeps its +, the overlay shows where the words are going.
              <div className="pointer-events-none absolute inset-0 z-[4] flex items-end pb-1 pl-1">
                <span className="inline-flex size-11 items-center justify-center">
                  <Destination target={target} />
                </span>
              </div>
            }
          />
        </div>
      ) : shown ? (
        <div className="flex h-12 w-[300px] items-center gap-3 rounded-full bg-card pr-4 pl-3 shadow-lg ring-1 ring-border">
          <Destination target={target} />
          <div
            aria-live="polite"
            className="flex h-6 min-w-0 flex-1 items-center justify-center gap-[3px] overflow-hidden"
          >
            {hearing ? (
              <span className="flex items-center gap-2 text-sm text-muted-foreground">
                <Spinner className="size-3.5" />
                {status}
              </span>
            ) : (
              (levels ?? Array<number>(BARS).fill(0)).map((one, index) => (
                <span
                  key={index}
                  className="w-[3px] shrink-0 rounded-full bg-foreground transition-[height] duration-75"
                  style={{ height: `${4 + one * 20}px` }}
                />
              ))
            )}
          </div>
          {startedAt !== undefined && !hearing && <Elapsed since={startedAt} />}
        </div>
      ) : null}
    </div>
  )
}
