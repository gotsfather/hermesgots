import { useLiveQuery } from "dexie-react-hooks"
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react"
import { ChevronDownIcon, FolderKanbanIcon } from "lucide-react"
import { Navigate, useLocation, useNavigate } from "react-router"

import { callable } from "@/chat-next/route"
import { BackButton } from "@/components/back-button"
import { Refusal } from "@/components/banner"
import { BotPicker } from "@/components/chat/bot-picker"
import { PILL } from "@/components/chat/pill"
import { ChatComposer } from "@/components/chat/chat-composer"
import { ChatHeader } from "@/components/chat/chat-header"
import { EmptyChatState } from "@/components/chat/empty-states"
import { ProjectSheet } from "@/components/project-sheet"
import { Button } from "@/components/ui/button"
import { hold, type HoldSlot } from "@/lib/chat-hold"
import { projectHost, projectIdOf, startBlocked } from "@/lib/code"
import { projectKey } from "@/lib/project-list"
import { rememberedProject, reposFor } from "@/lib/code-choice"
import { rememberStart, useChoices } from "@/lib/code-choice-store"
import { connectionKey, serverConfig } from "@/lib/connection"
import {
  DEFAULT_MODE,
  getOpeningBot,
  setActiveProfile,
  type Attachment,
  type ModelChoice,
  type Profile,
  type SessionMode,
} from "@/lib/db"
import { dictationHint } from "@/lib/dictation-hint"
import { draftKey } from "@/lib/drafts"
import { COLUMN, COMPOSER_SLOT } from "@/lib/layout"
import { chosenOf, storedPick } from "@/lib/model-pick"
import { useCodePane } from "@/lib/pane"
import { readProjects, useProjects } from "@/lib/projects"
import { attempt } from "@/lib/attempt"
import { setBackGuard } from "@/lib/native"
import { useNav } from "@/lib/nav"
import { quietly } from "@/lib/report"
import { tell } from "@/lib/tell"
import { beginSession } from "@/lib/threads"
import { useBotOptions } from "@/lib/use-bot-options"
import { useRefusal } from "@/lib/use-refusal"
import { useStartSend } from "@/lib/use-start-send"
import { cn } from "@/lib/utils"
import { projectRepos, repoKey } from "@/lib/workspace"

/**
 * New session, as a screen of its own inside Code's lane: the bot picked above the composer, with
 * that bot's face and line over it, the project the session would start in beside the bot's pill,
 * the project's repositories under the face — every one chosen until the reader switches one off —
 * and the mode its first turn will run in (ADR 0110, ADR 0186 applied to a session).
 *
 * Nothing is written on entry: the screen holds the project, the chosen folder paths and the mode,
 * and the first press makes the session and hands its words to that session's own screen, as a new
 * chat hands its first message over. What it opens on is the choice the account remembers for this
 * bot — its last started project, and that project's last set of repositories — where the bot still
 * has the project and it can take a session; a project chip's filter, where the route carries one,
 * is the reader's stated intent and wins. The memory is written at the start, never at a tap, so a
 * pick the reader backed out of is not what the next visit opens on.
 */
export function NewSessionScreen({ slot }: { slot: HoldSlot }) {
  const bots = useBotOptions()
  // `getOpeningBot` reads the stored bot and falls back to the first one the picker lists; wrapped in
  // an object so a device with no enabled bot answers, rather than waiting for a read that will never
  // be anything but `undefined`.
  const opening = useLiveQuery(async () => ({ bot: await getOpeningBot() }), [])
  const [picked, setPicked] = useState<string>()
  const [mode, setMode] = useState<SessionMode>(DEFAULT_MODE)
  // The project, as the reader decided it: undefined before they have, a key once they pick one, and
  // null once a switch to another server empties it. A key names its host as well as its id, so a
  // switch between two bots on one server keeps it.
  const [chosenKey, setChosenKey] = useState<string | null>()
  // Back from a screen that starts a session is Code's list: the press a reader makes to think again
  // is the press that returns them, and never the one that leaves the app. A screen opened cold
  // takes the list's place rather than exiting from under itself.
  const { up } = useNav()
  const step = useCallback(() => {
    up("/code")
    return true
  }, [up])
  useEffect(() => setBackGuard(step), [step])
  const [sheet, setSheet] = useState(false)
  // The model pill's pick has no record to be written to yet: it is held here and rides into the
  // session the first send makes, as a new chat's does.
  const [modelChoice, setModelChoice] = useState<ModelChoice>()
  // The repositories still chosen, by folder path, and the project they were chosen for: a record
  // naming another project is a first visit to this one, so the list opens with every repository
  // chosen without a render of the previous project's choice.
  const [selection, setSelection] = useState<{ project?: string; paths: string[] }>()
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
  const bot =
    bots?.find((one) => one.id === (picked ?? carriedBot?.id ?? opening?.bot?.id)) ?? bots?.[0]
  // The bot's server as one value, so the read below is made once per bot rather than once per
  // render: `readProjects` tells every screen that reads the list, which renders this one again.
  const server = useMemo(() => (bot ? serverConfig(bot) : undefined), [bot])
  // The connection the read is for. The bot's row is a new object whenever the profile table
  // re-emits, while the host it names has not moved — one read per host, not one per emission.
  const serverKey = server ? connectionKey(server) : ""
  // The pill's name, read from the list the pick came from. A subscription, not a read: the sheet
  // fills the list.
  const projects = useProjects(server)
  // The choice the account remembers, read live so one the `code` document brings in opens this
  // screen too: the bot's last started project, and that project's last set of repositories.
  const choices = useChoices()
  // A new session opens on the project the bot last started a session in, where it still has it and
  // it can take one. A project it has lost — deleted, archived, left without a repository — opens
  // nothing, and neither does another bot's choice.
  const lastProject = bot
    ? rememberedProject(choices ?? [], bot.id, (id) => {
        const one = projects?.find((project) => project.id === id)
        return one ? startBlocked(one) === undefined : false
      })
    : undefined
  // A project chip's filter wins over the remembered one: it is the reader's stated intent, and the
  // memory is only where they left off. Carried is still a pick the screen has to be able to honour —
  // a chip keeps a project that is archived, or one still adding a repository, while an open session
  // of it is listed — so a project that cannot start one is no opening pick either.
  const carriedUsable =
    carriedBot && carried && projects
      ? projects.find(
          (one) => projectKey(carriedBot, one.id) === carried && startBlocked(one) === undefined,
        )
      : undefined
  const openingKey = carriedUsable
    ? carried
    : bot && lastProject
      ? projectKey(bot, lastProject)
      : undefined
  const project = chosenKey === undefined ? openingKey : (chosenKey ?? undefined)
  // A new session gives its id without a fade: there is no session it left behind.
  useLayoutEffect(() => {
    hold(slot, undefined)
  }, [slot])
  // The bot's list as the screen opens, since a phone opening straight here has no Code list beside
  // it to have read them: the remembered project is one of these, and nothing opens until they land.
  useEffect(() => {
    if (!server) return
    void readProjects(server).catch(quietly("Reading projects"))
    // The connection is what the read is for: the bot's row is a new object whenever the profile
    // table re-emits, and one read per emission is what this avoids.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `server` is read through its key
  }, [serverKey])
  // The session's start is a write, and a refused one says the host's own words above the composer,
  // where the control that made it stands. Its subject is the bot, so a switch carries none of what
  // was said about the one before it.
  const refusal = useRefusal(bot?.id)
  // The first send of a surface with no record yet: the shared guard and handover of a new chat's,
  // with this screen's own record — the project, the chosen folders, the mode — made on the press.
  // The hook is called here, above the returns, so its own hooks run in the same order every render;
  // its body reads the choices the render settles below, which is what a press sees.
  const start = useStartSend(async () => {
    const session = await beginSession(bot!.id, {
      projectId: chosen!.id,
      startRepos: selected,
      // The pick, not the mode a bot without the plugin shows in its place: the fallback is a fact
      // of the screen, and a session recorded as Accept edits could never open in Auto again.
      mode,
      modelChoice: chosenOf(modelChoice),
    })
    // What a start remembers, not what a tap picked: the next visit opens here, in these. Nothing
    // waits on it — a deployment that doesn't know the `code` document yet notes the refusal, and
    // the send goes on.
    void rememberStart(bot!.id, chosen!.id, selected).catch(quietly("Remembering the start"))
    return session
  })
  if (!bots || !opening) return null
  // No enabled bot is a device with no session to start: Code's list is the screen that still has
  // something to show, and where a reader makes a bot.
  if (!bot) return <Navigate to="/code" replace />
  const reachable = callable(bot)
  // Without a key nothing on the host answers for Auto, so a session runs as Accept edits.
  const tracked = Boolean(bot.apiKey && !bot.disabled)
  const chosen = project ? projects?.find((one) => one.id === projectIdOf(project)) : undefined
  // The project's repositories, and the ones this visit opens on: the remembered set narrowed to what
  // the project has now, every one where nothing usable is remembered, and the reader's own taps once
  // they have made one for this project. A switch between two bots on one server (the same project
  // key) keeps what the reader chose.
  const repos = chosen ? projectRepos(chosen) : []
  const paths = repos.map(repoKey)
  const wanted = project ? reposFor(choices ?? [], bot.id, projectIdOf(project), paths) : paths
  const selected = project && selection?.project === project ? selection.paths : wanted
  const pick = (next: Profile) => {
    setPicked(next.id)
    // Two bots on one server share their projects, so the key stands across a switch between them —
    // whether the reader pressed it or the screen opened on it. Another server is another list: the
    // screen falls back to that bot's own remembered project, and to nothing when it has none.
    const current = chosenKey === undefined ? openingKey : chosenKey
    setChosenKey(current && projectHost(current) === connectionKey(next) ? current : undefined)
    void setActiveProfile(next.id).catch(quietly("Choosing a bot"))
  }
  const toggle = (path: string) => {
    if (!project) return
    const next = selected.includes(path)
      ? selected.filter((one) => one !== path)
      : [...selected, path]
    setSelection({ project, paths: next })
    // The list can be switched empty, and a session started in nothing is no session: the field says
    // so once, in passing, and Send stays shut until a repository is back.
    if (!next.length) tell.note("Select a repository to start a session.")
  }
  // The first send makes the session in the chosen folders and hands the words to its own screen,
  // which sends the first turn — the call that asks the host for a tree in each chosen repository.
  // The start a surface with no record shares the handover and the guard of a new chat's; what is
  // this screen's own is the record it makes, and where a refusal is drawn.
  const send = async (text: string, attachments: Attachment[] = []) => {
    if (!chosen || !selected.length) return
    const started = await attempt("start the session", () => start(text, attachments))
    refusal.refuse(started)
  }
  return (
    <div
      data-slot="chat-pane"
      data-pane={slot}
      data-new-session
      className="relative flex min-h-0 flex-1 flex-col"
    >
      <ChatHeader
        title="New session"
        // Beside Code's list this is the list's item rather than a page one rung down: a heading at
        // the list's step (ADR 0230).
        heading
        listStep
        // An address a reader can reload has no history behind it, so the way back names the list
        // rather than stepping off a press that may never have happened.
        leading={beside ? undefined : <BackButton label="Back to Code" to="/code" floating />}
      />
      <EmptyChatState
        botId={bot.botId}
        configured={reachable}
        session={chosen ? { repos, selected, onToggle: toggle } : undefined}
        hint={chosen ? undefined : "Pick a project to start."}
      />
      <div data-slot="composer-slot" data-toast-above className={COMPOSER_SLOT}>
        <Refusal hold={refusal} className={cn(COLUMN, "mb-2")} />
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
            // With no project, or no repository still chosen, there is no session to start: Send is
            // shut and the field keeps the words until there is.
            sendBlocked={!chosen || selected.length === 0}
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
 * The project a session would start in, as a pill beside the bot's: the app's pill, narrowed the way
 * the bot's is so the two stand on one row — the name truncating before it could wrap — and opening
 * the sheet the picks come from.
 */
function ProjectPill({ name, onOpen }: { name?: string; onOpen: () => void }) {
  return (
    <Button
      type="button"
      variant="secondary"
      className={cn(PILL, "min-w-0 shrink px-2.5")}
      aria-label={name ? `Project: ${name}` : "Project"}
      onClick={onOpen}
    >
      <FolderKanbanIcon className="shrink-0 text-muted-foreground" />
      <span className="min-w-0 truncate">{name ?? "Project"}</span>
      <ChevronDownIcon className="shrink-0 text-muted-foreground" />
    </Button>
  )
}
