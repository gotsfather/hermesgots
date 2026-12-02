import { useLiveQuery } from "dexie-react-hooks"
import { useState } from "react"
import { Navigate } from "react-router"

import { ChatNextBlank } from "@/chat-next/blank"
import { BackButton } from "@/components/back-button"
import { BotPicker } from "@/components/chat/bot-picker"
import { CHATS_PATH, useChatLayout } from "@/lib/chat-layout"
import type { HoldSlot } from "@/lib/chat-hold"
import { useChatLead } from "@/lib/chat-lead"
import { getSettings, setActiveProfile, type Profile } from "@/lib/db"
import { COLUMN } from "@/lib/layout"
import { quietly } from "@/lib/report"
import { useBotOptions } from "@/lib/use-bot-options"
import { cn } from "@/lib/utils"

/**
 * New chat, as a screen of its own: the bot picked above the composer, and that bot's face and line
 * drawn by the blank surface whose first send makes the chat (ADR 0110, ADR 0185).
 *
 * The pick is held here as well as written: a store round-trip is slow enough for a reader to pick and
 * send in one breath, and the write alone would start the chat of the bot they just left. The surface
 * is keyed by the bot, so a pick moves the face, the line and the draft together.
 */
export function NewChatScreen({ slot }: { slot: HoldSlot }) {
  const bots = useBotOptions()
  // The bot the device last picked, as it is stored rather than as `getActiveProfile` resolves it:
  // that falls back to the oldest enabled bot, and G5 asks for the first one this picker lists.
  // Wrapped in an object so a device that has never stored a bot answers, rather than waiting for a
  // read that will never be anything but `undefined`.
  const stored = useLiveQuery(async () => ({ id: (await getSettings()).activeProfileId }), [])
  const [picked, setPicked] = useState<string>()
  const layout = useChatLayout()
  const lead = useChatLead({ bot: undefined })
  if (!bots || !stored) return null
  const bot = bots.find((one) => one.id === (picked ?? stored.id)) ?? bots[0]
  // No enabled bot is a device with no chat to start: the list is the screen that still has something
  // to show, and it is where a reader makes a bot. Bot Chat v1 keeps the lead a room draws, which has
  // no control of its own for a screen of no bot.
  if (!bot) return <Navigate to={CHATS_PATH} replace />
  const pick = (choice: Profile) => {
    setPicked(choice.id)
    void setActiveProfile(choice.id).catch(quietly("Choosing a bot"))
  }
  return (
    <ChatNextBlank
      key={bot.id}
      botId={bot.id}
      slot={slot}
      title="New chat"
      leading={
        layout === "chats" ? (
          // An address a reader can reload has no history behind it, so the way back names the list
          // rather than stepping off a press that may never have happened.
          <BackButton label="Back to Chat" to={CHATS_PATH} floating />
        ) : (
          lead.leading
        )
      }
      picker={
        <div className={cn(COLUMN, "pb-2")}>
          <BotPicker profile={bot} options={bots} onPick={pick} />
        </div>
      }
    />
  )
}
