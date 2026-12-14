import { useMemo, useRef, useState } from "react"
import { ChevronDownIcon } from "lucide-react"

import { Bot } from "@/components/bot"
import { PickList, PickSurface } from "@/components/pick-surface"
import { PILL } from "@/components/chat/pill"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { botName } from "@/lib/bot-name"
import { botGroups } from "@/lib/bot-groups"
import { setActiveProfile, type Profile } from "@/lib/db"
import { useBotOptions } from "@/lib/use-bot-options"
import { cn } from "@/lib/utils"

const NEW_ROOM = "New room"

/**
 * Which bot a new chat goes to, as a pill above the composer. The bots are listed by their own names,
 * a picker being read for one someone is looking for rather than for the order they were linked in.
 *
 * The pill opens the app's one pick surface, so it is the sheet a phone and a tablet get and the menu
 * beside the pill from 1024px — the shape the project pill beside it already has (ADR 0237). Its rows
 * are pick rows, as every list a pop-up offers is: the bot's picture in the row's one column, its name,
 * and a tick on the bot a chat would go to.
 *
 * `onPick` hands the choice to the caller instead of making it the account's active bot: the share
 * sheet sends into the bot it picked, and switches the active one only when the note goes; a section
 * with a bot of its own (Research, Canvas) keeps the pick as that section's (`use-section-bot.ts`).
 *
 * The pill reads the bot's own name, and the list under it reads bare names under a heading per host
 * (ADR 0256): the heading is what says which host a bot answers at, on every width.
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
  const pill = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  // One heading per host where two hosts serve the bots, and bare names under them (ADR 0253): the
  // list says which host once instead of every row saying it.
  const groups = useMemo(
    () =>
      profiles &&
      botGroups(profiles).map((group) => ({
        ...(group.label ? { label: group.label } : {}),
        options: group.bots.map((option) => ({
          id: option.id,
          label: botName(option),
          leading: <Bot id={option.botId} className="size-8 shrink-0" />,
          data: { "data-bot": option.id },
        })),
      })),
    [profiles],
  )

  return (
    <>
      <Button
        ref={pill}
        type="button"
        variant="secondary"
        className={cn(PILL, "pr-2.5 pl-2")}
        aria-label={`Bot: ${botName(profile)}`}
        // What the pill opens, as every pop-up trigger in the app says it: this was a menu trigger,
        // which announced the pair for it, and a bare button would announce nothing.
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <Bot id={profile.botId} className="size-7" />
        <span className="max-w-48 truncate">{botName(profile)}</span>
        <ChevronDownIcon className="text-muted-foreground" />
      </Button>
      <PickSurface
        open={open}
        onOpenChange={setOpen}
        title="Bot"
        anchor={pill}
        data={{ "data-bot-picker": "" }}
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
            selected={profile.id}
            {...(groups ? { groups } : { options: [] })}
            onPick={(id) => {
              const picked = profiles.find((option) => option.id === id)
              if (!picked) return
              setOpen(false)
              if (onPick) onPick(picked)
              else void setActiveProfile(picked.id)
            }}
          />
        )}
      </PickSurface>
    </>
  )
}

/**
 * The sheet New room is started from; the pick carries the bot to the room screen, which begins the
 * room on its own first send. Asking is not starting: dismissing it writes nothing.
 *
 * `title` is what a press starts, as the sheet's own title and each row's accessible name say it
 * ("New room with Ada"). It defaults to New room's words, since that is the sheet the Chat list
 * opens; a screen that asks the same question about something else — the Routines screen, asking
 * which bot a new routine belongs to — says so with its own.
 */
export function BotChooser({
  open,
  onOpenChange,
  onPick,
  title = NEW_ROOM,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The bot picked, handed whole to the caller that opens the room screen. */
  onPick: (bot: Profile) => void
  /** What the pick starts, as its title and each row's name say it; New room's words by default. */
  title?: string
}) {
  const profiles = useBotOptions()
  const groups = useMemo(
    () =>
      profiles &&
      botGroups(profiles).map((group) => ({
        ...(group.label ? { label: group.label } : {}),
        options: group.bots.map((option) => ({
          id: option.id,
          label: botName(option),
          // The row shows the bot's name; the button says what pressing it starts, since the sheet's
          // title is the only other word on it.
          name: `${title} with ${botName(option)}`,
          leading: <Bot id={option.botId} className="size-6" />,
          data: { "data-bot": option.id },
        })),
      })),
    [profiles, title],
  )

  return (
    <PickSurface
      open={open}
      onOpenChange={onOpenChange}
      title={title}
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
          {...(groups ? { groups } : { options: [] })}
          onPick={(id) => {
            const picked = profiles.find((option) => option.id === id)
            if (picked) onPick(picked)
          }}
        />
      )}
    </PickSurface>
  )
}
