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
  const bot = bots.find((one) => one.id === (picked ?? stored.id)) ?? bots[0]
  if (!bot) return null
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
      leading={lead.leading}
      picker={
        <div className={cn(COLUMN, "pb-2")}>
          <BotPicker profile={bot} options={bots} onPick={pick} />
        </div>
      }
    />
  )
}
