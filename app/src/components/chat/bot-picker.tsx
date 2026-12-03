import { ChevronDownIcon } from "lucide-react"

import { Bot } from "@/components/bot"
import { BotCard } from "@/components/bot-card"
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
import { botsByLabel, labelOf } from "@/lib/bot-name"
import { setActiveProfile, type Profile } from "@/lib/db"
import { useBotLabels } from "@/lib/use-bot-labels"
import { useBotOptions } from "@/lib/use-bot-options"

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
 * Which bot a project is made on, as a strip of faces: each bot's picture over its name, scrolling
 * sideways to the sheet's edge on a phone and a grid of four from the tablet step up (the mission
 * strip's own shape). One of N, so the strip is a `radiogroup` and each card a `radio` — every card
 * its own tab stop, and Enter or Space picks the one it is on.
 */
export function BotCards({
  profiles,
  value,
  onPick,
}: {
  profiles: Profile[]
  value: string
  onPick: (bot: Profile) => void
}) {
  const labels = useBotLabels()

  return (
    <div
      role="radiogroup"
      aria-label="Bot"
      // The bleed is the form's own gutter — New project draws its fields at `px-6` — so on a phone
      // the strip runs to the sheet's edge and its cards still line up with them, as `meetings`
      // bleeds its chip row. From `md` the bleed is undone and the cards become a grid.
      className="-mx-6 no-scrollbar flex gap-2 overflow-x-auto px-6 md:mx-0 md:grid md:grid-cols-4 md:gap-2 md:px-0"
    >
      {botsByLabel(profiles, labels).map((option) => (
        <BotCard
          key={option.id}
          role="radio"
          botId={option.botId}
          name={labelOf(labels, option)}
          selected={option.id === value}
          onClick={() => onPick(option)}
          className="md:w-full"
          data-bot={option.id}
        />
      ))}
    </div>
  )
}

/**
 * The sheet New room is started from; the pick carries the bot to the room screen, which begins the
 * room on its own first send. Asking is not starting: dismissing it writes nothing.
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
