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

/** The id the row that picks no bot answers with: no profile id can be this. */
const NO_BOT = "\u0000none"

/**
 * The one way a bot is picked, wherever a bot is picked: a pill that opens the app's one pick surface
 * — the bottom sheet a phone and a tablet get, the menu beside the pill from 1024px — with the bots as
 * pick rows, the bot's picture on each, and one heading per host where two hosts serve them (ADR
 * 0258). A list says which host a bot answers at once, in its heading, so a row is its own name.
 *
 * The pill reads the bot the control is of — its face and its name — and, where the control is an
 * action with no bot yet (New room, New routine), the words its caller gives it. A control that can
 * stand on no bot at all (a log's *All bots*) says so with `clear`, one row above the bots.
 *
 * `onPick` hands the choice to the caller instead of making it the account's active bot: the share
 * sheet sends into the bot it picked, and switches the active one only when the note goes; a section
 * with a bot of its own (Research, Canvas, Meetings) keeps the pick as that section's
 * (`use-section-bot.ts`); a list's New room carries it to the room screen, which begins it on its own
 * first send. A picker without one makes the bot the account's, which is what a new chat's pill does.
 */
export function BotPicker({
  profile,
  options,
  label,
  title = "Bot",
  clear,
  onPick,
}: {
  /** The bot the control is of, where it has one: the pill reads its face and its name. */
  profile?: Profile
  /** The bots the pick offers; the device's enabled ones where the caller has no list of its own. */
  options?: Profile[]
  /** The pill's words where no bot is picked yet — an action's own name, like New room. */
  label?: string
  /** The pick's title, which is also its list's accessible name: what its rows cannot say. */
  title?: string
  /** A row above the bots that picks none of them, for a control that can stand on no bot. */
  clear?: { label: string; onPick: () => void }
  /** What a pick does; without one the pick becomes the account's active bot. */
  onPick?: (bot: Profile) => void
}) {
  const read = useBotOptions()
  const profiles = options ?? read
  const pill = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const name = profile ? botName(profile) : (label ?? "Bot")
  // One heading per host where two hosts serve the bots, and bare names under them (ADR 0249's rule,
  // ADR 0258). `clear` stands above every group, since it is no host's bot.
  const groups = useMemo(() => {
    if (!profiles) return undefined
    const hosts = botGroups(profiles).map((group) => ({
      ...(group.label ? { label: group.label } : {}),
      options: group.bots.map((option) => ({
        id: option.id,
        label: botName(option),
        leading: <Bot id={option.botId} className="size-8 shrink-0" />,
        data: { "data-bot": option.id },
      })),
    }))
    return clear
      ? [
          { options: [{ id: NO_BOT, label: clear.label, data: { "data-bot-clear": "" } }] },
          ...hosts,
        ]
      : hosts
  }, [profiles, clear])

  return (
    <>
      <Button
        ref={pill}
        type="button"
        variant="secondary"
        className={cn(PILL, "pr-2.5 pl-2")}
        aria-label={profile ? `Bot: ${name}` : name}
        // What the pill opens, as every pop-up trigger in the app says it: this was a menu trigger,
        // which announced the pair for it, and a bare button would announce nothing.
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        {profile && <Bot id={profile.botId} className="size-7" />}
        <span className="max-w-48 truncate">{name}</span>
        <ChevronDownIcon className="text-muted-foreground" />
      </Button>
      <PickSurface
        open={open}
        onOpenChange={setOpen}
        title={title}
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
            label={title}
            selected={profile?.id}
            {...(groups ? { groups } : { options: [] })}
            onPick={(id) => {
              setOpen(false)
              if (id === NO_BOT) {
                clear?.onPick()
                return
              }
              const picked = profiles.find((option) => option.id === id)
              if (!picked) return
              if (onPick) onPick(picked)
              else void setActiveProfile(picked.id)
            }}
          />
        )}
      </PickSurface>
    </>
  )
}
