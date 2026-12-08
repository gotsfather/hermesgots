import type { LucideIcon } from "lucide-react"

import { Button } from "@/components/ui/button"

/**
 * The one control that stands over a page instead of in a bar (ADR 0228): the browser's holder
 * switch, where a thumb already is rather than in a row the page has to make room for.
 *
 * It says the state it is in — a mark and a word — and pressing it moves that state to the other
 * side, so a screen never explains its state twice; `description` is what a screen reader hears,
 * which is what pressing it does. It carries `data-toast-above`, since a toast saying what the
 * press did must rise over the button the reader may press again at once.
 *
 * A screen with nothing of its own to switch draws none: this is a mode, not a second `+`.
 */
export function ControlFab({
  state,
  icon: Icon,
  label,
  description,
  onPress,
}: {
  /** Which side the control is on, as the screen names it; also what a test finds it by. */
  state: string
  icon: LucideIcon
  /** The word beside the mark: one short one, since the button is a thumb's width at most. */
  label: string
  /** What the press does, in words: the bar's own kind of label, for a control with no text. */
  description: string
  onPress: () => void
}) {
  return (
    <Button
      data-control-fab={state}
      data-toast-above
      aria-label={description}
      onClick={onPress}
      className="absolute right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-10 h-14 gap-2 rounded-full pr-5 pl-4 shadow-lg"
    >
      <Icon className="size-5" />
      <span aria-hidden className="text-sm font-semibold">
        {label}
      </span>
    </Button>
  )
}
