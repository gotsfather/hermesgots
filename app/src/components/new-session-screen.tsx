import { useLiveQuery } from "dexie-react-hooks"
import { useLayoutEffect, useState } from "react"
import { ChevronDownIcon, FolderKanbanIcon } from "lucide-react"
import { Navigate, useLocation, useNavigate } from "react-router"

import { callable } from "@/chat-next/route"
import { BackButton } from "@/components/back-button"
import { BotPicker } from "@/components/chat/bot-picker"
import { ChatComposer } from "@/components/chat/chat-composer"
import { ChatHeader } from "@/components/chat/chat-header"
import { EmptyChatState } from "@/components/chat/empty-states"
import { ProjectSheet } from "@/components/project-sheet"
import { Button } from "@/components/ui/button"
import { hold, type HoldSlot } from "@/lib/chat-hold"
import { projectHost, projectIdOf } from "@/lib/code"
import { connectionKey, serverConfig } from "@/lib/connection"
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
import { useProjects } from "@/lib/projects"
import { quietly } from "@/lib/report"
import { useBotOptions } from "@/lib/use-bot-options"
import { cn } from "@/lib/utils"

/**
 * New session, as a screen of its own inside Code's lane: the bot picked above the composer, with
 * that bot's face and line over it, the project the session would start in beside the bot's pill,
 * and the mode its first turn will run in (ADR 0110, ADR 0186 applied to a session).
 *
 * Nothing is written on entry. The repositories are not picked here yet either, and the send is the
 * first turn's, so this screen holds what a reader chose and makes no record until then — no "Draft
 * session" left in Code's list, nor in sync, for a screen someone only looked at.
 */
export function NewSessionScreen({ slot }: { slot: HoldSlot }) {
  const bots = useBotOptions()
  // `getOpeningBot` reads the stored bot and falls back to the first one the picker lists; wrapped in
  // an object so a device with no enabled bot answers, rather than waiting for a read that will never
  // be anything but `undefined`.
  const opening = useLiveQuery(async () => ({ bot: await getOpeningBot() }), [])
  const [picked, setPicked] = useState<string>()
  const [mode, setMode] = useState<SessionMode>("accept_edits")
  // The project, as the reader decided it: undefined before they have, a key once they pick one, and
  // null once a switch to another server empties it. A key names its host as well as its id, so a
  // switch between two bots on one server keeps it.
  const [chosenKey, setChosenKey] = useState<string | null>()
  const [sheet, setSheet] = useState(false)
  // The model pill's pick has no record to be written to yet: it is held here and rides into the
  // session the first send makes, as a new chat's does.
  const [modelChoice, setModelChoice] = useState<ModelChoice>()
  // Beside Code's list there is no way back to draw — the list is already on screen.
  const beside = Boolean(useCodePane())
  const navigate = useNavigate()
  // A project chip's filter carried onto this screen, so New session opens on the project the reader
  // was already looking at. The key names its host, and only a bot on that connection can open on it:
  // one from a bot this device doesn't hold picks nothing.
  const carried = (useLocation().state as { project?: string } | null)?.project
  const carriedBot = carried
    ? bots?.find((one) => connectionKey(one) === projectHost(carried))
    : undefined
  const project = chosenKey === undefined ? carriedBot && carried : (chosenKey ?? undefined)
  const bot =
    bots?.find((one) => one.id === (picked ?? carriedBot?.id ?? opening?.bot?.id)) ?? bots?.[0]
  // The pill's name, read from the list the pick came from. A subscription, not a read: the sheet
  // fills the list.
  const projects = useProjects(bot ? serverConfig(bot) : undefined)
  // A new session gives its id without a fade: there is no session it left behind.
  useLayoutEffect(() => {
    hold(slot, undefined)
  }, [slot])
  if (!bots || !opening) return null
  // No enabled bot is a device with no session to start: Code's list is the screen that still has
  // something to show, and where a reader makes a bot.
  if (!bot) return <Navigate to="/code" replace />
  const reachable = callable(bot)
  // Without a key nothing on the host answers for Auto, so a session runs as Accept edits.
  const tracked = Boolean(bot.apiKey && !bot.disabled)
  const chosen = project ? projects?.find((one) => one.id === projectIdOf(project)) : undefined
  const pick = (choice: Profile) => {
    setPicked(choice.id)
    // Two bots on one server share their projects, so the key stands across a switch between them;
    // another server is another list, and the pill empties.
    setChosenKey((key) => (key && projectHost(key) === connectionKey(choice) ? key : null))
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
        <div className={cn(COLUMN, "flex flex-nowrap items-center gap-2 pb-2")}>
          <BotPicker profile={bot} options={bots} onPick={pick} />
          <ProjectPill name={chosen?.name} onOpen={() => setSheet(true)} />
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
      <ProjectSheet
        open={sheet}
        onOpenChange={setSheet}
        bot={bot}
        chosen={project}
        onPick={(key) => {
          setChosenKey(key)
          setSheet(false)
        }}
        onNewProject={() => {
          setSheet(false)
          navigate("/projects")
        }}
      />
    </div>
  )
}

/**
 * The project a session would start in, as a pill beside the bot's: the bot pill's own button, worn
 * with the project's name — or the word Project, until one is picked — and opening the sheet the
 * picks come from. The name truncates before the row could wrap, since the two pills have one line
 * at a phone's width.
 */
function ProjectPill({ name, onOpen }: { name?: string; onOpen: () => void }) {
  return (
    <Button
      type="button"
      variant="secondary"
      className="h-11 min-w-0 gap-2 rounded-full pr-2.5 pl-2"
      aria-label={name ? `Project: ${name}` : "Project"}
      onClick={onOpen}
    >
      <FolderKanbanIcon className="shrink-0 text-muted-foreground" />
      <span className="min-w-0 truncate">{name ?? "Project"}</span>
      <ChevronDownIcon className="shrink-0 text-muted-foreground" />
    </Button>
  )
}
