import { useLiveQuery } from "dexie-react-hooks"
import { useCallback, useEffect, useLayoutEffect, useState, type ReactNode } from "react"
import { Navigate } from "react-router"

import { callable } from "@/chat-next/route"
import { useBlankSend } from "@/chat-next/use-blank-send"
import { BackButton } from "@/components/back-button"
import { BotPicker } from "@/components/chat/bot-picker"
import { ChatComposer } from "@/components/chat/chat-composer"
import { ChatHeader } from "@/components/chat/chat-header"
import { EmptyChatState } from "@/components/chat/empty-states"
import { CHATS_PATH, useChatLayout } from "@/lib/chat-layout"
import { hold, type HoldSlot } from "@/lib/chat-hold"
import { getOpeningBot, setActiveProfile, type Profile } from "@/lib/db"
import { dictationHint } from "@/lib/dictation-hint"
import { draftKey } from "@/lib/drafts"
import { COLUMN, COMPOSER_SLOT } from "@/lib/layout"
import { setBackGuard } from "@/lib/native"
import { useNav } from "@/lib/nav"
import { useChatsPane } from "@/lib/pane"
import { quietly } from "@/lib/report"
import { useBotOptions } from "@/lib/use-bot-options"
import { cn } from "@/lib/utils"

/**
 * New chat, as a screen of its own: the bot picked above the composer, with that bot's face and line
 * drawn over it, and the first send making the chat (ADR 0110, ADR 0186).
 *
 * The pick is held here as well as written: a store round-trip is slow enough for a reader to pick and
 * send in one breath, and the write alone would start the chat of the bot they just left. The surface
 * is keyed by the bot, so a pick moves the face, the line and the draft together.
 *
 * At the split width it is the Chat list's item rather than a page of its own: `useChatsPane` claims
 * the address, so the list keeps its lane and this screen stands beside it with no way back to a list
 * already on screen.
 */
export function NewChatScreen({ slot }: { slot: HoldSlot }) {
  const bots = useBotOptions()
  // `getOpeningBot` reads the stored bot and falls back to the first one the picker lists; wrapped in
  // an object so a device with no enabled bot answers, rather than waiting for a read that will never
  // be anything but `undefined`.
  const opening = useLiveQuery(async () => ({ bot: await getOpeningBot() }), [])
  const [picked, setPicked] = useState<string>()
  const layout = useChatLayout()
  // The list this screen is the item of, where the shell draws it beside one: at the split width New
  // chat stands in the item lane beside the Chat list, as Code's New session stands beside Code's.
  const beside = Boolean(useChatsPane())
  // Back from a chat that does not exist yet is the Chat list: the press a reader makes to think
  // again returns them to where the chat would have been listed, and never leaves the app from
  // under a field that wrote nothing. A screen opened cold takes the list's place instead.
  const { up } = useNav()
  const step = useCallback(() => {
    up(CHATS_PATH)
    return true
  }, [up])
  useEffect(() => setBackGuard(step), [step])
  if (!bots || !opening) return null
  const bot = bots.find((one) => one.id === (picked ?? opening.bot?.id)) ?? bots[0]
  // No enabled bot is a device with no chat to start: the list is the screen that still has something
  // to show, and it is where a reader makes a bot.
  if (!bot) return <Navigate to={CHATS_PATH} replace />
  const pick = (choice: Profile) => {
    setPicked(choice.id)
    void setActiveProfile(choice.id).catch(quietly("Choosing a bot"))
  }
  return (
    <NewChatSurface
      key={bot.id}
      bot={bot}
      bots={bots}
      slot={slot}
      leading={
        // A screen the list stands beside is that list's open item, not a step off it: the bar
        // offers no way back, and an address a reader reloaded whole names the list instead.
        layout === "chats" && !beside ? (
          <BackButton label="Back to Chat" to={CHATS_PATH} floating />
        ) : undefined
      }
      onPick={pick}
    />
  )
}

/**
 * The surface New chat draws: its own bar, the bot's face and line, the picker above the composer —
 * and no composer at all for a bot nothing can be sent to.
 */
function NewChatSurface({
  bot,
  bots,
  slot,
  leading,
  onPick,
}: {
  bot: Profile
  bots: Profile[]
  slot: HoldSlot
  leading: ReactNode
  onPick: (bot: Profile) => void
}) {
  const { send, modelPick, onChooseModel } = useBlankSend(bot)
  const reachable = callable(bot)
  // A new chat gives its id without a fade: there is no chat it left behind.
  useLayoutEffect(() => {
    hold(slot, undefined)
  }, [slot])
  return (
    <div
      data-slot="chat-pane"
      data-pane={slot}
      data-chat-next
      data-new-chat
      className="relative flex min-h-0 flex-1 flex-col"
    >
      <ChatHeader
        title="New chat"
        // The screen is its list's item rather than a page one rung down: its title is a screen's own
        // heading, at the list's step (ADR 0230).
        heading
        listStep
        leading={leading}
      />
      <EmptyChatState botId={bot.botId} configured={reachable} />
      <div data-slot="composer-slot" data-toast-above className={COMPOSER_SLOT}>
        <div className={cn(COLUMN, "pb-2")}>
          <BotPicker profile={bot} options={bots} onPick={onPick} />
        </div>
        {reachable && (
          <ChatComposer
            bot={bot}
            mentionable={{ bot }}
            draftKey={draftKey(undefined, bot.id)}
            modelChoice={modelPick}
            onChooseModel={onChooseModel}
            dictationHint={dictationHint({})}
            busy={false}
            canSteer={false}
            subagents={0}
            onSend={send}
            onQueue={send}
            onSteer={send}
            onStop={() => false}
          />
        )}
      </div>
    </div>
  )
}
