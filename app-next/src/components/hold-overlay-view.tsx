/**
 * The Mac app's hold-to-dictate overlay as drawn, at the foot of a transparent window: the Dune view
 * with the mound and the words as they are heard, or a compact bar with the level and the clock like
 * a hosted take's, then one line saying where the words went. `src/hold/hold-overlay.tsx` drives it;
 * the Dictation board draws it too.
 */
import { ClipboardIcon } from "lucide-react"

import type { LocalTakeStage } from "@/chat-next/local-take"
import { DictationDune } from "@/components/ui/dictation-dune"
import { Spinner } from "@/components/ui/spinner"
import { Elapsed, Meter } from "@/components/take-meter"
import type { HoldLook } from "@/lib/desktop-dictation"
import { DICTATION_FOOTER_INSET } from "@/lib/dune-layout"
import { useDuneTokens } from "@/lib/dune-tokens"
import { cn } from "@/lib/utils"

/** The Dune card's type scale, held at its size at the largest so the card's width leaves it alone. */
const DUNE_SIZE = 1.1
/** The compact pill's contents against the composer's voice bar, and the bars it has room for. */
const PILL_SCALE = 1.5
const PILL_BARS = 8

export type HoldPhase = "hidden" | "listening" | LocalTakeStage | "outcome"

/** Where a take's words go: the app in front, by its icon (or its initial), or the clipboard. */
export interface HoldTarget {
  name: string
  /** A PNG data URL of the app's icon. */
  icon?: string | null
}

function Destination({ target, large }: { target?: HoldTarget | null; large?: boolean }) {
  if (!target)
    return (
      <ClipboardIcon
        data-slot="hold-destination"
        aria-label="Clipboard"
        className={cn("shrink-0 text-muted-foreground", large ? "size-9" : "size-6")}
      />
    )
  if (target.icon)
    return (
      <img
        data-slot="hold-destination"
        src={target.icon}
        alt={target.name}
        width={large ? 42 : 28}
        height={large ? 42 : 28}
        className={cn("shrink-0", large ? "size-10.5" : "size-7")}
      />
    )
  return (
    <span
      data-slot="hold-destination"
      aria-label={target.name}
      className={cn(
        "inline-flex shrink-0 items-center justify-center bg-muted font-semibold text-muted-foreground",
        large ? "size-10.5 rounded-[10.5px] text-[21px]" : "size-7 rounded-[7px] text-sm",
      )}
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
        "pointer-events-none absolute inset-0 flex items-end justify-center p-4 transition-opacity duration-150 motion-reduce:transition-none",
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
          data-hold-card
          className={cn(
            "rounded-full bg-card font-medium shadow-lg ring-1 ring-border",
            look === "compact"
              ? "px-6 py-[15px] text-[21px] leading-[30px]"
              : "px-4 py-2.5 text-sm",
          )}
        >
          {note}
        </div>
      ) : look === "dune" && shown ? (
        <div
          data-hold-card
          className="w-full max-w-[420px] overflow-hidden rounded-[26px] bg-card shadow-xl ring-1 ring-border"
        >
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
            size={DUNE_SIZE}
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
        <div
          data-hold-card
          className="relative flex h-[72px] w-[240px] items-center gap-3 rounded-full bg-card pr-6 pl-[18px] shadow-lg ring-1 ring-border"
        >
          <Destination target={target} large />
          <div
            aria-live="polite"
            className="flex h-9 min-w-0 flex-1 items-center justify-center gap-[4.5px] overflow-hidden"
          >
            {hearing ? (
              // Centred on the pill, not between the icon and the clock it no longer shows.
              <span
                data-slot="hold-status"
                className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 text-[21px] text-muted-foreground"
              >
                <Spinner className="size-[21px]" />
                {status}
              </span>
            ) : (
              <Meter levels={levels} bars={PILL_BARS} scale={PILL_SCALE} />
            )}
          </div>
          {startedAt !== undefined && !hearing && (
            <Elapsed since={startedAt} className="w-[60px] text-[21px]" />
          )}
        </div>
      ) : null}
    </div>
  )
}
