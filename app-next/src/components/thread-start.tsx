/** The shared first-message composer for Threads, Code and New code session. */
import { CodeXmlIcon, FolderGit2Icon, FolderIcon, MessageCircleIcon, PlusIcon } from "lucide-react"
import { useRef, useState } from "react"
import type { Connection } from "@/chat-next/api"
import { stage, type Staged } from "@/chat-next/attach"
import { pickMarks, pickToken, withPick } from "@/chat-next/pick-token"
import type { Mention } from "@/lib/mention-marker"
import { DEFAULT_MODE, MODE_WORDS, type SessionMode } from "@/lib/session-work"
import { usePicks } from "@/screens/use-picks"
import { useVoiceTake } from "@/screens/use-voice-take"
import { EdgeNote } from "./composer"
import { ModeBadge } from "./mode-badge"
import { PickMenu } from "./pick-menu"
import { Presence } from "./presence"
import { PlusSheet, ProjectSheet } from "./sheets"
import { StartBox, StartSend } from "./start-box"
import { ThinkingChip } from "./thinking-chip"

export interface ThreadsSend {
  files?: File[]
  mentions?: Mention[]
  projectName?: string
  mode?: SessionMode
  /** The project folder paths a coding session starts in; every repository where absent. */
  startRepos?: string[]
  with?: "talk"
}

export interface StartCode {
  projects?: { id: string; name: string }[]
  failed?: boolean
  project?: { id: string; name: string }
  onProject: (project: { id: string; name: string }) => void
  onProjects?: () => void
  /** Why a code session cannot start right now, said when Send is pressed. */
  blocked?: string
  onStart: (text: string, extra?: ThreadsSend) => void
}

interface ThreadStartOptions {
  botName: string
  botId?: string
  connection?: Connection
  onNew: (text: string, extra?: ThreadsSend) => void
  onStartWith?: (how: "talk", text: string) => void
  code?: StartCode
  shown?: boolean
  start?: string
  tell: (text: string) => void
  fixedCode?: boolean
  /** Record the mic's take in this box, rather than opening a new screen with the mic on. */
  talkInPlace?: boolean
  /** Opens the full-screen code start, for the repository button on the Code board's composer. */
  onFullScreen?: () => void
  scope?: string
}

export function useThreadStart({
  botName,
  botId,
  connection,
  onNew,
  onStartWith,
  code,
  shown = true,
  start = "",
  tell,
  fixedCode = false,
  talkInPlace = false,
  onFullScreen,
  scope = botId,
}: ThreadStartOptions) {
  const [pickingCode, setPickingCode] = useState(false)
  const projectChip = useRef<HTMLButtonElement>(null)
  const plusAnchor = useRef<HTMLButtonElement>(null)
  const fieldRef = useRef<HTMLTextAreaElement>(null)
  const [plus, setPlus] = useState(false)
  const [staged, setStaged] = useState<Staged[]>([])
  const [mentions, setMentions] = useState<Mention[]>([])
  const [mode, setMode] = useState<SessionMode>(DEFAULT_MODE)
  const threadChoices = [
    { id: "thread", label: "Thread", icon: MessageCircleIcon },
    ...(code ? [{ id: "code", label: "Code session", icon: CodeXmlIcon, target: true }] : []),
  ]
  // The box starts on Thread: the list stays mounted across pages, so returning to it clears the
  // add sheet and resets the mode.
  const [choice, setChoice] = useState("thread")
  const [seenShown, setSeenShown] = useState(shown)
  if (seenShown !== shown) {
    setSeenShown(shown)
    if (shown) {
      setPlus(false)
      setMode(DEFAULT_MODE)
    }
  }
  const codeOn = fixedCode || (choice === "code" && Boolean(code))
  const [text, setText] = useState(
    start === "sending" ? "Find a plumber for the dripping tap" : "",
  )
  const [seenScope, setSeenScope] = useState(scope)
  if (seenScope !== scope) {
    setSeenScope(scope)
    setText("")
    setStaged([])
    setMentions([])
    setPlus(false)
    setPickingCode(false)
    setChoice("thread")
    setMode(DEFAULT_MODE)
  }
  const send = (words: string) => {
    const said = words.trim()
    const files = staged.map((one) => one.file)
    if (!said && !files.length) return
    const named = mentions.filter((one) => said.includes(`@${one.name}`))
    const extra: ThreadsSend = {
      ...(files.length ? { files } : {}),
      ...(named.length ? { mentions: named } : {}),
    }
    if (codeOn) {
      if (!code?.project) {
        tell("Choose a project first")
        // A typed draft keeps its own words; a take's heard words land in the box.
        setText((was) => (was.trim() === said ? was : words))
        return
      }
      if (code.blocked) {
        tell(code.blocked)
        return
      }
      code.onStart(said, { ...extra, projectName: code.project.name, mode })
      setChoice("thread")
      setMode(DEFAULT_MODE)
    } else onNew(said, extra)
    setText("")
    setStaged([])
    setMentions([])
  }
  const token = pickToken(text)
  const { picks, skillNames } = usePicks(botId ?? "hermes", connection, token)
  const take = useVoiceTake({
    botId: botId ?? "hermes",
    botName,
    connection: talkInPlace ? connection : undefined,
    fieldRef,
    onScreen: shown && talkInPlace,
    scope: scope ?? botId ?? "hermes",
    text,
    onText: setText,
    onSend: send,
  })
  const fieldMarks = pickMarks(
    text,
    skillNames,
    mentions.map((one) => one.name),
  )
  const addFiles = (picked: File[]) => {
    setPlus(false)
    const next = stage(staged, picked)
    setStaged(next.staged)
    for (const refusal of next.refusals) tell(refusal)
  }
  const addKey = (sign: "/" | "@") => {
    setPlus(false)
    setText(text && !/\s$/.test(text) ? `${text} ${sign}` : `${text}${sign}`)
  }
  const pickMenu =
    picks && token ? (
      <PickMenu
        label={picks.label}
        items={picks.items}
        note={picks.note}
        onPick={(item) => {
          setText(withPick(text, token, item.name))
          const mention = item.mention
          if (mention)
            setMentions((was) => [...was.filter((one) => one.id !== mention.id), mention])
        }}
      />
    ) : null
  const dock = (
    <StartBox
      choices={fixedCode ? [] : threadChoices}
      value={codeOn ? "code" : "thread"}
      onChoice={setChoice}
      text={text}
      onText={setText}
      files={
        staged.length
          ? staged.map(({ id, file }) => ({
              name: file.name,
              onRemove: () => setStaged((now) => now.filter((one) => one.id !== id)),
            }))
          : undefined
      }
      ready={staged.length > 0}
      marks={fieldMarks}
      menu={pickMenu}
      onSend={() => send(text)}
      fieldRef={fieldRef}
      placeholder={codeOn ? "What should it do?" : `Start a new thread with ${botName}`}
      label={codeOn ? "Start a code session" : `Start a new thread with ${botName}`}
      target={
        code ? (
          <StartBox.Target
            buttonRef={projectChip}
            icon={FolderIcon}
            name={code.project?.name ?? "Choose a project"}
            label={`Project: ${code.project?.name ?? "Choose a project"}`}
            onClick={() => setPickingCode(true)}
          />
        ) : undefined
      }
      before={
        <>
          <button
            ref={plusAnchor}
            type="button"
            aria-label={
              codeOn
                ? `Add a photo, file or skill. Mode: ${MODE_WORDS[mode]}`
                : "Add a photo, file or skill"
            }
            aria-haspopup="dialog"
            aria-expanded={plus}
            onClick={() => setPlus((open) => !open)}
            className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
          >
            <PlusIcon className="size-5" />
            {codeOn && <ModeBadge mode={mode} />}
          </button>
          {codeOn && onFullScreen && (
            <button
              type="button"
              aria-label="Choose repositories"
              onClick={onFullScreen}
              className="-ml-4 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
            >
              <FolderGit2Icon className="size-5 shrink-0" aria-hidden />
            </button>
          )}
          {connection && (
            // A two-control row pulls the chip in against +, as the chat composer does. On the
            // board's three-control row the repository button (-ml-4) and the chip (-ml-[9px]) pull
            // in to the mic-to-Send gap, which reads 17px because Send's circle is its visible edge.
            <span
              className={`mr-1 flex shrink-0 items-center ${codeOn && onFullScreen ? "-ml-[9px]" : "-ml-1.5"}`}
            >
              <ThinkingChip server={connection.server} apiKey={connection.key} />
            </span>
          )}
        </>
      }
      onTalk={
        talkInPlace
          ? take.onTalk
          : onStartWith
            ? () => {
                if (codeOn) {
                  if (!code?.project) {
                    tell("Choose a project first")
                    return
                  }
                  if (code.blocked) {
                    tell(code.blocked)
                    return
                  }
                  code.onStart(text, {
                    projectName: code.project.name,
                    mode,
                    with: "talk",
                    files: staged.map((one) => one.file),
                    mentions,
                  })
                } else onStartWith("talk", text)
                setText("")
                setStaged([])
                setMentions([])
              }
            : undefined
      }
      onTalkPress={talkInPlace ? take.onTalkPress : undefined}
      micOff={talkInPlace ? take.micOff : undefined}
      voice={talkInPlace ? take.voice : undefined}
      edge={talkInPlace && take.note ? <EdgeNote>{take.note}</EdgeNote> : undefined}
      after={(typed) => <StartSend typed={typed} />}
    />
  )
  const over = (
    <>
      <Presence>
        {plus && (
          <PlusSheet
            botName={botName}
            anchor={plusAnchor}
            onClose={() => setPlus(false)}
            onFiles={addFiles}
            onKey={addKey}
            mode={
              codeOn
                ? {
                    value: mode,
                    saving: false,
                    onChange: async (next) => {
                      setMode(next)
                      return true
                    },
                  }
                : undefined
            }
          />
        )}
      </Presence>
      <Presence>
        {pickingCode && code && (
          <ProjectSheet
            anchor={projectChip}
            projects={code.projects}
            failed={code.failed}
            onPick={(p) => {
              code.onProject(p)
              setPickingCode(false)
            }}
            onProjects={
              code.onProjects
                ? () => {
                    setPickingCode(false)
                    code.onProjects?.()
                  }
                : undefined
            }
            onClose={() => setPickingCode(false)}
          />
        )}
      </Presence>
    </>
  )
  return { dock, over }
}
