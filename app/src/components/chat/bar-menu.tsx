/**
 * A conversation's `…`, drawn once for every bar that trails one (ADR 0196, G7).
 *
 * The order is this component's rather than a caller's: what stands above the groups, then the marks
 * it may offer, then the destructive pair — a separator wherever two groups meet. A list holding
 * nothing draws neither itself nor its separator, so a menu of one group is one group rather than a
 * group under a rule. That is the whole point: five screens offer five different sets of the same
 * actions, and a reader who learns the order on one reads the next without looking.
 *
 * Each row is the app's own `DropdownMenuItem` at the app's 44px floor, and a row that ends something
 * wears `variant="destructive"` — the app's one way of saying a press cannot be taken back. The
 * control is `HeaderMenu`, so the trigger, Escape and a press outside close it the way every other
 * menu in the app does.
 *
 * What a press writes is the caller's: a menu is what the screen offers, and the record belongs to
 * the screen that knows it.
 */
import type { LucideIcon } from "lucide-react"

import { HeaderMenu } from "@/components/header-menu"
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { HEADER_BUTTON } from "@/lib/layout"
import { cn } from "@/lib/utils"

/** One row a bar's `…` offers: what it says, the mark it draws, and the press it answers. */
export interface BarMenuItem {
  /** Stable across renders, so a list is read as the actions it holds rather than by position. */
  id: string
  label: string
  icon: LucideIcon
  onSelect: () => void
  /** Whether the press ends something. A destructive row wears the app's destructive ink. */
  destructive?: boolean
}

function Rows({
  items,
  danger = false,
}: {
  items: readonly BarMenuItem[]
  /** Whether this is the group that ends things, whose every row wears the destructive ink. */
  danger?: boolean
}) {
  return items.map((item) => {
    const Icon = item.icon
    return (
      <DropdownMenuItem
        key={item.id}
        data-bar-menu-item={item.id}
        variant={danger || item.destructive ? "destructive" : "default"}
        className="min-h-11"
        onClick={item.onSelect}
      >
        <Icon />
        {item.label}
      </DropdownMenuItem>
    )
  })
}

export function BarMenu({
  label,
  above = [],
  marks = [],
  danger = [],
}: {
  /** What the menu's options are for, in words: `Chat options`. */
  label: string
  /** What stands above the groups — a project's Edit and AFK. */
  above?: readonly BarMenuItem[]
  /** The marks and states the screen may offer: Pin, Archive, Resolve. */
  marks?: readonly BarMenuItem[]
  /** The actions that end or put away what the screen is showing: Discard, Delete. */
  danger?: readonly BarMenuItem[]
}) {
  return (
    <HeaderMenu label={label} className={cn(HEADER_BUTTON, "shrink-0 text-muted-foreground")}>
      <Rows items={above} />
      {above.length > 0 && marks.length > 0 && <DropdownMenuSeparator />}
      <Rows items={marks} />
      {marks.length > 0 && danger.length > 0 && <DropdownMenuSeparator />}
      <Rows items={danger} danger />
    </HeaderMenu>
  )
}
