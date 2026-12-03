import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

/**
 * The box a list of rows is drawn in: one frame owns the radius and the hairline, and the `ul` inside
 * it is the scroller, so a list is its rows and nothing else. A caller gives it the height it has —
 * a `max-h-*`, and a radius where its sheet's boxes are rounder — and its own rows, which keep their
 * tick, their plus or their one line.
 *
 * The padding rides the scroller rather than the frame: it is the list's own room around its rows,
 * it travels with what scrolls, and it is what keeps the bar against the box's edge, where the
 * frame's corner can cut it.
 */
export function ScrollFrame({
  children,
  className,
}: {
  children: ReactNode
  /** The height the list is given, and a radius where the caller's box is rounder than this one. */
  className?: string
}) {
  return (
    <div data-slot="scroll-frame" className={cn("flex flex-col rounded-2xl border", className)}>
      <ul data-slot="scroll-frame-list" className="flex min-h-0 flex-col overflow-y-auto p-1">
        {children}
      </ul>
    </div>
  )
}
