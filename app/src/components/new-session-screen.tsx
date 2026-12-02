import { useLiveQuery } from "dexie-react-hooks"
import { useLayoutEffect, useState } from "react"
import { Navigate } from "react-router"

import { callable } from "@/chat-next/route"
import { BackButton } from "@/components/back-button"
import { BotPicker } from "@/components/chat/bot-picker"
import { ChatComposer } from "@/components/chat/chat-composer"
import { ChatHeader } from "@/components/chat/chat-header"
import { EmptyChatState } from "@/components/chat/empty-states"
import { hold, type HoldSlot } from "@/lib/chat-hold"
import {
  getOpeningBot,
  setActiveProfile,
  type ModelChoice,
  type Profile,
  type SessionMode,
} from "@/lib/db"
import { dictationHint } from "@/lib/dictation-hint"
import { draftKey } from "@/lib/drafts"
import { COLUMN, COMPOSER_SLOT } from "@/lib/layout"
import { storedPick } from "@/lib/model-pick"
import { useCodePane } from "@/lib/pane"
import { quietly } from "@/lib/report"
import { useBotOptions } from "@/lib/use-bot-options"
import { cn } from "@/lib/utils"

/**
 * New session, as a screen of its own inside Code's lane: the bot picked above the composer, with
 * that bot's face and line over it, and the mode its first turn will run in (ADR 0110, ADR 0186
 * applied to a session).
 *
 * Nothing is written on entry. The project and the repositories are not picked here yet, and the
 * send is the first turn's, so this screen holds what a reader chose and makes no record until then —
 * no "Draft session" left in Code's list, nor in sync, for a screen someone only looked at.
 */
export function NewSessionScreen({ slot }: { slot: HoldSlot }) {
  const bots = useBotOptions()
  // `getOpeningBot` reads the stored bot and falls back to the first one the picker lists; wrapped in
  // an object so a device with no enabled bot answers, rather than waiting for a read that will never
  // be anything but `undefined`.
  const opening = useLiveQuery(async () => ({ bot: await getOpeningBot() }), [])
  const [picked, setPicked] = useState<string>()
  const [mode, setMode] = useState<SessionMode>("accept_edits")
  // The model pill's pick has no record to be written to yet: it is held here and rides into the
  // session the first send makes, as a new chat's does.
  const [modelChoice, setModelChoice] = useState<ModelChoice>()
  // Beside Code's list there is no way back to draw — the list is already on screen.
  const beside = Boolean(useCodePane())
  // A new session gives its id without a fade: there is no session it left behind.
  useLayoutEffect(() => {
    hold(slot, undefined)
  }, [slot])
  if (!bots || !opening) return null
  const bot = bots.find((one) => one.id === (picked ?? opening.bot?.id)) ?? bots[0]
  // No enabled bot is a device with no session to start: Code's list is the screen that still has
  // something to show, and where a reader makes a bot.
  if (!bot) return <Navigate to="/code" replace />
  const reachable = callable(bot)
  // Without a key nothing on the host answers for Auto, so a session runs as Accept edits.
  const tracked = Boolean(bot.apiKey && !bot.disabled)
  const pick = (choice: Profile) => {
    setPicked(choice.id)
    void setActiveProfile(choice.id).catch(quietly("Choosing a bot"))
  }
  // The first send is not made here yet: a press keeps the text in the field and writes neither a
  // conversation nor a message.
  const sendsNothing = () => {}
  return (
    <div
      data-slot="chat-pane"
      data-pane={slot}
      data-new-session
      className="relative flex min-h-0 flex-1 flex-col"
    >
      <ChatHeader
        title="New session"
        showBot={false}
        // An address a reader can reload has no history behind it, so the way back names the list
        // rather than stepping off a press that may never have happened.
        leading={beside ? undefined : <BackButton label="Back to Code" to="/code" floating />}
      />
      <EmptyChatState botId={bot.botId} configured={reachable} />
      <div data-slot="composer-slot" data-toast-above className={COMPOSER_SLOT}>
        <div className={cn(COLUMN, "pb-2")}>
          <BotPicker profile={bot} options={bots} onPick={pick} />
        </div>
        {reachable && (
          <ChatComposer
            bot={bot}
            mentionable={{ bot }}
            // A key of the screen's own, so its unsent words never share New chat's: `draftKey`
            // prefixes the bot it is given, and `session:<bot>` is no bot any chat opens on.
            draftKey={draftKey(undefined, `session:${bot.id}`)}
            modelChoice={modelChoice}
            onChooseModel={(choice) => setModelChoice(storedPick(choice))}
            dictationHint={dictationHint({})}
            session={{ mode, onMode: setMode, autoAvailable: tracked }}
            busy={false}
            canSteer={false}
            subagents={0}
            onSend={sendsNothing}
            onQueue={sendsNothing}
            onSteer={sendsNothing}
            onStop={() => false}
          />
        )}
      </div>
    </div>
  )
}
