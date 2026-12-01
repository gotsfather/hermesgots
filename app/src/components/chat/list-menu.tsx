/**
 * The list's own options, behind the three-dot its bar trails: today one switch, which says whether a
 * routine's run is a row of the list (G6).
 *
 * Every other bar spends its trailing slot on a link to one screen, so this is a control of a
 * different kind and it has to read as one: the menu item is a check item rather than an action, so a
 * reader is told the row is a switch — checked or not — and pressing it changes a state instead of
 * going somewhere. The menu is the app's own (`ui/dropdown-menu`), so Escape and a press outside close
 * it the way every other menu in the app closes, and it names the switch in words rather than leaving
 * an icon to say it.
 *
 * The choice is not this menu's to keep: it is a setting the account carries, so the screen holds it
 * and hands the write here.
 */
import { EllipsisIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { HEADER_BUTTON } from "@/lib/layout"
import { cn } from "@/lib/utils"

export function ListMenu({
  runs,
  onRuns,
}: {
  /** Whether a routine's run is drawn as a row, which is the switch's state. */
  runs: boolean
  /** The write the press makes: the account's, through the appearance clock. */
  onRuns: (runs: boolean) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            size="icon-lg"
            className={cn(HEADER_BUTTON, "shrink-0 text-muted-foreground")}
            aria-label="List options"
          />
        }
      >
        <EllipsisIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Show in Chat</DropdownMenuLabel>
          {/* The menu stays open on the press: the switch is the menu's whole errand, and closing it
              would make a reader reopen the menu to see what the list did. */}
          <DropdownMenuCheckboxItem
            checked={runs}
            onCheckedChange={onRuns}
            closeOnClick={false}
            className="min-h-11"
          >
            Routine runs
          </DropdownMenuCheckboxItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
