/**
 * A bot's chat that could not be made, drawn as the chat it would have opened (ADR 0221).
 *
 * A bot's entry opens the chat its host keeps as the bot's **Main** (ADR 0211), and where the host
 * names none there is no chat to open. What a reader pressed was a face on their way into a
 * conversation, so leaving them on a settings page with a message that disappears undercuts the one
 * thing they asked for: this screen is the shape they pressed — the bot's bar, its face, its name —
 * with the sentence where the thread's rows would be, and no field, since there is nothing to send
 * into. Everything reads as it does on any of the bot's chats: the bar presses onto the profile (the
 * drawer from 1024px, the profile's screen below it), the way back lands the list the reader came
 * from, and a host that was away is tried again on one press.
 */
import { useState } from "react"
import { useNavigate } from "react-router"

import { Bot } from "@/components/bot"
import { BotProfileDrawer } from "@/components/bot-profile-drawer"
import { Button } from "@/components/ui/button"
import { ChatHeader } from "@/components/chat/chat-header"
import { labelOf } from "@/lib/bot-name"
import { botPath } from "@/lib/bot-tabs"
import type { Profile } from "@/lib/db"
import { useChatLead } from "@/lib/chat-lead"
import { barLine } from "@/lib/bar-line"
import { useLarge } from "@/lib/media"
import { useOnline } from "@/lib/online"
import { presenceLine } from "@/lib/presence"
import { useSyncState } from "@/lib/sync"
import { useNow } from "@/lib/threads"
import { useBotLabels } from "@/lib/use-bot-labels"

/**
 * What the screen says when a bot's host makes no chat (ADR 0211): one sentence for every way that
 * happens — the host named no Main, the host could not be asked, or the bot is away — since the
 * reader has one thing to learn from it.
 */
export const NO_CHAT = "This bot's host couldn't make a chat."

/**
 * The bot's chat, where it has none. `retry` asks its host again: the bot's own name opens the
 * profile, as it does over any chat of the bot's.
 */
export function BotDoor({ profile, retry }: { profile: Profile; retry: () => void }) {
  const labels = useBotLabels()
  const label = labelOf(labels, profile)
  const lead = useChatLead({ bot: profile.id })
  const navigate = useNavigate()
  const large = useLarge()
  const [profileOpen, setProfileOpen] = useState(false)
  const now = useNow()
  const { chatStores } = useSyncState()
  const online = useOnline()
  // A bot this device's last pass could not reach is away, which is the bar's own sentence (ADR 0196,
  // G5); any other has the presence every one of its chats shows.
  const away = chatStores[profile.id] === "unreachable"
  const rest = away ? undefined : presenceLine(profile, now, chatStores[profile.id])
  return (
    <div data-slot="bot-door" className="relative flex min-h-0 flex-1 flex-col">
      <ChatHeader
        pinned
        title={label}
        // Main's bar presses onto the bot rather than onto an Edit sheet (ADR 0182), and the profile
        // opens over the screen where there is a drawer for it: from 1024px alone.
        onTitlePress={large ? () => setProfileOpen(true) : () => void navigate(botPath(profile.id))}
        line={barLine({ away, online, rest })}
        head={lead.besideList ? undefined : <Bot id={profile.botId} className="size-10" />}
        leading={lead.leading}
      />
      <div
        data-bot-door-empty
        className="flex flex-1 flex-col items-center justify-center gap-3 px-6 pb-10 text-center"
      >
        <p className="max-w-72 text-sm text-muted-foreground" data-bot-door-words>
          {NO_CHAT}
        </p>
        {/* The one action this screen can make: the only thing between it and a chat is the answer
            its host gave, and that answer can change. */}
        <Button data-bot-door-retry onClick={retry}>
          Try again
        </Button>
      </div>
      {large && (
        <BotProfileDrawer
          profile={profile}
          open={profileOpen}
          onOpenChange={setProfileOpen}
        />
      )}
    </div>
  )
}
