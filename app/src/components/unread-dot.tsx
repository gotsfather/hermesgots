/**
 * The app's unread marker: a small dot, with a soft glow when it wants the eye. One component so
 * every surface that says "there is something here you have not read" — the sidebar's feature rows
 * today, lists next — wears the same mark, and so the glow is a decision taken once rather than
 * hand-rolled into every row.
 *
 * `glow` is the mark's louder state, for a dot that must carry across a screen; without it the dot
 * is flat, for a surface where a halo would compete with what it sits on. A reader who asked for
 * reduced motion gets the flat dot: the glow is decoration, and the mark says the same either way.
 */
import { cn } from "@/lib/utils"

/** The words the marker is said in where it is not drawn: an sr-only span, a row's spoken name. */
export const NEW_ACTIVITY = "New activity"

/** A row's own label with the news it carries, for the spoken name a rail's link wears. A row whose
 * dot is a state rather than news (Routines, ADR 0199) hands its own words. */
export const newsName = (label: string, words = NEW_ACTIVITY) =>
  `${label}, ${words.toLowerCase()}`

export function UnreadDot({
  glow = true,
  className,
}: {
  /** The soft halo that makes the dot catch the eye. On unless a caller turns it off. */
  glow?: boolean
  /** Placement, a ring that separates it from what it overlaps, and the row's own spacing. */
  className?: string
}) {
  return (
    <span
      data-unread
      aria-hidden
      className={cn(
        "block size-2 shrink-0 rounded-full bg-info",
        glow && "shadow-[0_0_6px_1px_var(--info)] motion-reduce:shadow-none",
        className,
      )}
    />
  )
}
