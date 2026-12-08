import type { LucideIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/**
 * The one control that stands over a page instead of in a bar (ADR 0228): the browser's holder
 * switch, where a thumb already is rather than in a row the page has to make room for.
 *
 * It says the state it is in with its mark, and pressing it moves that state to the other side, so a
 * screen never explains its state twice; `description` is what a screen reader hears, which is what
 * pressing it does. A `label` is drawn beside the mark where a caller can afford the width — the
 * browser cannot, since what the reader has done to the page rides in the same corner. It carries
 * `data-toast-above`, since a toast saying what the press did must rise over the button the reader
 * may press again at once.
 *
 * A screen with nothing of its own to switch draws none: this is a mode, not a second `+`.
 */
export function ControlFab({
  state,
  icon: Icon,
  label,
  description,
  onPress,
  className,
}: {
  /** Which side the control is on, as the screen names it; also what a test finds it by. */
  state: string
  icon: LucideIcon
  /** The word beside the mark, where the corner has room for one: it is as wide as a thumb at most. */
  label?: string
  /** What the press does, in words: the bar's own kind of label, for a control with no text. */
  description: string
  onPress: () => void
  /** Where the control stands, where a screen's own foot places it: the corner by default. */
  className?: string
}) {
  return (
    <Button
      data-control-fab={state}
      data-toast-above
      aria-label={description}
      onClick={onPress}
      className={cn(
        "absolute right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-10 h-14 rounded-full shadow-lg",
        // A mark on its own is a circle; a mark with a word is a pill the word fits.
        label ? "gap-2 pr-5 pl-4" : "w-14 justify-center p-0",
        className,
      )}
    >
      <Icon className="size-5" />
      {label ? (
        <span aria-hidden className="text-sm font-semibold">
          {label}
        </span>
      ) : null}
    </Button>
  )
}
