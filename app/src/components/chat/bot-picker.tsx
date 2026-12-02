import { ChevronDownIcon } from "lucide-react"

import { Bot } from "@/components/bot"
import { PickList, PickSurface } from "@/components/pick-surface"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Spinner } from "@/components/ui/spinner"
import { labelOf } from "@/lib/bot-name"
import { setActiveProfile, type Profile } from "@/lib/db"
import { useBotLabels } from "@/lib/use-bot-labels"
import { useBotOptions } from "@/lib/use-bot-options"

/**
 * What the sheet a room starts from calls itself, and what each of its rows says the press will do:
 * one word for the title and for the row's own name, since the title is the only other word on the
 * sheet, so the two cannot word one act two ways.
 */
const NEW_ROOM = "New room"

/**
 * Which bot a new chat goes to, as a pill above the composer. The bots are listed by their own names,
 * a picker being read for one someone is looking for rather than for the order they were linked in.
 *
 * `onPick` hands the choice to the caller instead of making it the account's active bot: the share
 * sheet sends into the bot it picked, and switches the active one only when the note goes; a section
 * with a bot of its own (Research, Canvas) keeps the pick as that section's (`use-section-bot.ts`).
 */
export function BotPicker({
  profile,
  options,
  onPick,
}: {
  profile: Profile
  /**
   * The bots this picker offers, where the screen already holds them — New chat reads them for its
   * own default. Without it the pill reads the list itself. The read stands either way, a hook not
   * being askable on a condition; what the prop replaces is the list the rows are drawn from.
   */
  options?: Profile[]
  onPick?: (bot: Profile) => void
}) {
  const read = useBotOptions()
  const profiles = options ?? read
  const labels = useBotLabels()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="secondary"
            className="h-11 gap-2 rounded-full pr-2.5 pl-2"
            aria-label={`Bot: ${labelOf(labels, profile)}`}
          />
        }
      >
        <Bot id={profile.botId} className="size-7" />
        <span className="max-w-48 truncate">{labelOf(labels, profile)}</span>
        <ChevronDownIcon className="text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-56">
        <DropdownMenuRadioGroup
          value={profile.id}
          onValueChange={(value) => {
            const picked = profiles?.find((option) => option.id === value)
            if (!picked) return
            if (onPick) onPick(picked)
            else void setActiveProfile(picked.id)
          }}
        >
          {profiles?.map((option) => (
            <DropdownMenuRadioItem
              key={option.id}
              value={option.id}
              className="min-h-11"
              closeOnClick
            >
              <Bot id={option.botId} className="size-6" />
              <span className="truncate">{labelOf(labels, option)}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * Which bot a room starts on, asked **before** anything is made. The app's one list draws every bot's
 * chats and has no bot to start a room of; the foot's New room opens this, the reader picks, and only
 * then does the caller open the room screen with the bot in its state. New chat asks nothing here: it
 * is a screen of its own, where the bot is picked above the composer (ADR 0185). It is the app's own
 * pick surface (`PickSurface`/`PickList`) holding the picker's own list, so the sheet reads like every
 * other "choose one" pop-up and the row a reader presses says what the press will do.
 *
 * Dismissing the sheet picks nothing: `onOpenChange(false)` is the caller's to answer, and nothing
 * has been written by the time it lands.
 */
export function BotChooser({
  open,
  onOpenChange,
  onPick,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The bot picked, handed whole to the caller that opens the room screen. */
  onPick: (bot: Profile) => void
}) {
  const profiles = useBotOptions()
  const labels = useBotLabels()

  return (
    <PickSurface
      open={open}
      onOpenChange={onOpenChange}
      title={NEW_ROOM}
      data={{ "data-bot-chooser": "" }}
    >
      {profiles === undefined ? (
        <p className="flex items-center gap-2 px-1 py-2 text-sm text-muted-foreground">
          <Spinner className="size-4" /> Reading bots…
        </p>
      ) : profiles.length === 0 ? (
        <p className="px-1 py-2 text-sm text-muted-foreground">No bots yet.</p>
      ) : (
        <PickList
          label="Bots"
          // The list is short by nature — a device links a handful of hosts — and the sheet is a
          // decision of one press, so it opens on the rows rather than on a field.
          searchable={false}
          options={profiles.map((option) => ({
            id: option.id,
            label: labelOf(labels, option),
            // The row shows the bot's name; the button says what pressing it starts, since the
            // sheet's title is the only other word on it.
            name: `${NEW_ROOM} with ${labelOf(labels, option)}`,
            leading: <Bot id={option.botId} className="size-6" />,
            data: { "data-bot": option.id },
          }))}
          onPick={(id) => {
            const picked = profiles.find((option) => option.id === id)
            if (picked) onPick(picked)
          }}
        />
      )}
    </PickSurface>
  )
}
