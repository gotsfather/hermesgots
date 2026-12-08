/**
 * A screen bar's three-dot and the menu it opens, drawn once for every bar that trails one.
 *
 * The control is the app's own `DropdownMenu`, so Escape and a press outside close it the way every
 * other menu closes, and its trigger is a `HEADER_BUTTON` — an icon alone in the bar's trailing
 * corner, which is why the label has to be passed in words: nothing on screen says what the options
 * are for. The list itself is the caller's children, since a project's options have nothing in common
 * with a chat list's but the shape they are read in; `className` and `variant` are the one difference
 * the bars really have — a menu standing over a page wears the plain pill rather than the frosted
 * `HEADER_BUTTON` — so a bar keeps the look it had while sharing the wiring.
 */
import { EllipsisIcon } from "lucide-react"
import type { ReactNode } from "react"

import { Button, buttonVariants } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { HEADER_BUTTON } from "@/lib/layout"
import { cn } from "@/lib/utils"

/**
 * A bar's trailing icon control that opens one thing (Routines, Side Chats, Shared links): the
 * frosted bar button, an icon alone, so its label is the caller's `aria-label`.
 */
export const HEADER_ICON_BUTTON = cn(
  buttonVariants({ variant: "outline", size: "icon-lg" }),
  HEADER_BUTTON,
  "shrink-0 text-muted-foreground",
)

/**
 * A bar's `…` where the bar sits in the flow rather than floating over what it scrolls: the glyph
 * alone on the bar's own ground, as `BackButton` draws itself there (ADR 0189). `HEADER_BUTTON`'s
 * frosted disc belongs to the floating bar, and on a popup's surface it is a shade off the ground it
 * stands on.
 */
export const HEADER_MENU_IN_FLOW = cn(HEADER_BUTTON, "bg-transparent backdrop-blur-none")

export function HeaderMenu({
  label,
  children,
  variant = "outline",
  className = HEADER_BUTTON,
  contentClassName = "min-w-48",
}: {
  /** What its options are for, in words: `Project options`. */
  label: string
  /** The menu's items, in the order the screen offers them. */
  children: ReactNode
  /** The trigger's fill: the bar's frosted `outline`, or `ghost` over a page that is already bare. */
  variant?: "outline" | "ghost"
  /** The trigger's whole class where a bar holds its own measure; `HEADER_BUTTON` by default. */
  className?: string
  /** Layout only: the menu's own width. */
  contentClassName?: string
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant={variant} size="icon-lg" className={className} aria-label={label} />
        }
      >
        <EllipsisIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={contentClassName}>
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
