import { useLiveQuery } from "dexie-react-hooks"
import { ChevronDownIcon } from "lucide-react"
import { useMemo } from "react"

import { Bot } from "@/components/bot"
import { PickGroup, PickRow } from "@/components/pick-row"
import { Popup, PopupContent, PopupHeader, PopupTitle } from "@/components/popup"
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
import { listEnabledProfiles, setActiveProfile, type Profile } from "@/lib/db"
import { useBotLabels } from "@/lib/use-bot-labels"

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
  onPick,
}: {
  profile: Profile
  onPick?: (bot: Profile) => void
}) {
  const answering = useLiveQuery(listEnabledProfiles, [])
  const labels = useBotLabels()
  const profiles = useMemo(() => botsByLabel(answering ?? [], labels), [answering, labels])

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
            const picked = profiles.find((option) => option.id === value)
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
 * Which bot a chat or a room starts on, asked **before** anything is made. The app's one list draws
 * every bot's chats, so it has no bot to start one of; the foot's picks open this, the reader picks,
 * and only then does the caller mint the chat or open the room screen. The bots are the same ones the
 * picker above offers, in the same order and by the same face and label — the pill is a control with
 * a bot already on it, so this is the sheet's form of the same pick rather than a second chooser.
 *
 * Dismissing the sheet picks nothing: `onOpenChange(false)` is the caller's to answer, and nothing
 * has been written by the time it lands.
 */
export function BotChooser({
  open,
  onOpenChange,
  title,
  onPick,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** What a pick starts, in the app's words: `New chat` or `New room`. */
  title: string
  /** The bot picked, handed whole to the caller that starts the thing. */
  onPick: (bot: Profile) => void
}) {
  const answering = useLiveQuery(listEnabledProfiles, [])
  const labels = useBotLabels()
  const profiles = useMemo(() => botsByLabel(answering ?? [], labels), [answering, labels])

  return (
    <Popup open={open} onOpenChange={onOpenChange}>
      <PopupContent>
        <PopupHeader className="pb-2">
          <PopupTitle>{title}</PopupTitle>
        </PopupHeader>
        <div className="flex min-h-0 flex-col gap-3 px-4 pb-4 sm:px-6" data-bot-chooser>
          {answering === undefined ? (
            <p className="flex items-center gap-2 px-1 py-2 text-sm text-muted-foreground">
              <Spinner className="size-4" /> Reading bots…
            </p>
          ) : profiles.length === 0 ? (
            <p className="px-1 py-2 text-sm text-muted-foreground">No bots yet.</p>
          ) : (
            <PickGroup mode="choose" label="Bots">
              {profiles.map((option) => (
                <PickRow
                  key={option.id}
                  data={{ "data-bot": option.id }}
                  label={`${title} with ${labelOf(labels, option)}`}
                  leading={<Bot id={option.botId} className="size-6" />}
                  title={
                    <span className="min-w-0 truncate text-base">{labelOf(labels, option)}</span>
                  }
                  onPick={() => onPick(option)}
                />
              ))}
            </PickGroup>
          )}
        </div>
      </PopupContent>
    </Popup>
  )
}
