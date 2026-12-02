/**
 * The list's own options, behind the three-dot its bar trails: today one switch, which says whether a
 * routine's run is kept out of the list (ADR 0182, 0191).
 *
 * Every other bar spends its trailing slot on a link to one screen, so this is a control of a
 * different kind and it has to read as one: the menu item is a check item rather than an action, so a
 * reader is told the row is a switch — on or off — and pressing it changes a state instead of going
 * somewhere. The row is named for the state the switch turns on, **Hide routine runs**, as every
 * switch row in the app is, so "on" means the runs are hidden.
 *
 * The toggle it wears is the app's own `Switch`, drawn at the row's end for the eye alone: it takes no
 * focus and no press of its own, because the row is the one control — one press flips the option and
 * shuts the menu, as every other item in every other menu does. Drawing a second, focusable control
 * inside a check item would put two stops on one setting, and let a press mean one thing while the
 * other stayed behind.
 *
 * The menu is the app's own (`ui/dropdown-menu`), so Escape and a press outside close it the way every
 * other menu in the app closes.
 *
 * The choice is not this menu's to keep: it is a setting the account carries, so the screen holds it
 * and hands the write here.
 */
import { HeaderMenu } from "@/components/header-menu"
import { DropdownMenuCheckboxItem } from "@/components/ui/dropdown-menu"
import { Switch } from "@/components/ui/switch"
import { HEADER_BUTTON } from "@/lib/layout"
import { cn } from "@/lib/utils"

export function ListMenu({
  runs,
  onRuns,
}: {
  /** Whether a routine's run is a row of the list. */
  runs: boolean
  /** The write the press makes: the account's, through the appearance clock. */
  onRuns: (runs: boolean) => void
}) {
  // The row names the state the switch is in, not the action a press takes, so the one value is read
  // from opposite ends: the runs are hidden exactly when the switch is on.
  const hidden = !runs
  return (
    <HeaderMenu
      label="List options"
      className={cn(HEADER_BUTTON, "shrink-0 text-muted-foreground")}
    >
      <DropdownMenuCheckboxItem
        checked={hidden}
        onCheckedChange={(next) => onRuns(!next)}
        // A check item stays open by default, since a list of them is a list of settings; this menu is
        // one row, so the press shuts it as every other menu in the app shuts on its item.
        closeOnClick
        // The check the item would draw is the switch's job here, so it is taken away and the room it
        // kept is given back, letting the toggle rest on the row's own edge.
        className="min-h-11 pr-3 [&>[data-slot=dropdown-menu-checkbox-item-indicator]]:hidden"
      >
        Hide routine runs
        <Switch
          checked={hidden}
          aria-hidden
          tabIndex={-1}
          className="pointer-events-none ml-auto"
        />
      </DropdownMenuCheckboxItem>
    </HeaderMenu>
  )
}
