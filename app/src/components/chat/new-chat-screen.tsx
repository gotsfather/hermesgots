/**
 * New chat, as a screen of its own (G2): the bot picked above the composer, the way New room has one,
 * and that bot's face and line drawn by the blank surface the first send makes the chat from
 * (ADR 0110). The bot it opens on is the last one picked on this device — the stored active bot, read
 * raw — and on a first run the first bot in the picker's order (G5), never the oldest record.
 *
 * A pick is held here rather than only written: a store round-trip is slow enough for a reader to pick
 * and send in one breath, and the write alone would start the chat of the bot they just left. The
 * write still goes beside it, since the active bot is what a later New chat, section or blank opens on.
 *
 * Nothing is drawn until the bots and the stored id have both answered, and the surface is keyed by
 * the bot, so a pick moves the face, the line and the draft together.
 */
import { useLiveQuery } from "dexie-react-hooks"
import { useState } from "react"

import { ChatNextBlank } from "@/chat-next/blank"
import { BotPicker } from "@/components/chat/bot-picker"
import type { HoldSlot } from "@/lib/chat-hold"
import { useChatLead } from "@/lib/chat-lead"
import { getSettings, setActiveProfile, type Profile } from "@/lib/db"
import { COLUMN } from "@/lib/layout"
import { quietly } from "@/lib/report"
import { useBotOptions } from "@/lib/use-bot-options"
import { cn } from "@/lib/utils"

export function NewChatScreen({ slot }: { slot: HoldSlot }) {
  const bots = useBotOptions()
  // The bot the device last picked, as it is stored rather than as `getActiveProfile` resolves it:
  // that falls back to the oldest enabled bot, and G5 asks for the first one this picker lists.
  // Wrapped in an object so a device that has never stored a bot answers, rather than waiting for a
  // read that will never be anything but `undefined`.
  const stored = useLiveQuery(async () => ({ id: (await getSettings()).activeProfileId }), [])
  const [picked, setPicked] = useState<string>()
  const lead = useChatLead({ bot: undefined })
  if (!bots || !stored) return null
  // The bot on screen: the pick held here, the stored one where the picker still offers it, and
  // otherwise — a first run, or a pick since turned off — the first bot in the picker's order.
  const bot = bots.find((one) => one.id === (picked ?? stored.id)) ?? bots[0]
  if (!bot) return null
  const pick = (choice: Profile) => {
    setPicked(choice.id)
    void setActiveProfile(choice.id).catch(quietly("Choosing a bot"))
  }
  return (
    <ChatNextBlank
      // Keyed by the bot: another bot's new chat is another face, another line and its own draft.
      key={bot.id}
      botId={bot.id}
      slot={slot}
      title="New chat"
      leading={lead.leading}
      picker={
        <div className={cn(COLUMN, "pb-2")}>
          <BotPicker profile={bot} options={bots} onPick={pick} />
        </div>
      }
    />
  )
}
