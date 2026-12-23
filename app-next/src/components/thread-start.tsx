/** The shared first-message composer for Threads, Code and New code session. */
import { useLiveQuery } from "dexie-react-hooks"
import { CodeXmlIcon, FolderIcon, MessageCircleIcon, PlusIcon } from "lucide-react"
import { useMemo, useRef, useState } from "react"
import type { Connection } from "@/chat-next/api"
import { stage, type Staged } from "@/chat-next/attach"
import { pickMarks, pickToken, withPick } from "@/chat-next/pick-token"
import { Draft, useDraftWith, useDraftWords } from "@/lib/draft"
import { db, updateProfile, type ModelChoice } from "@/lib/db"
import type { Mention } from "@/lib/mention-marker"
import { storedPick, withRecent } from "@/lib/model-pick"
import { DEFAULT_MODE, MODE_WORDS, type SessionMode } from "@/lib/session-work"
import { useComposerModelPickerShown } from "@/lib/use-developer-settings"
import { useModelMenu } from "@/lib/use-model-menu"
import { useThinking } from "@/lib/use-thinking"
import { usePicks } from "@/screens/use-picks"
import { useVoiceTake } from "@/screens/use-voice-take"
import { EdgeNote } from "./composer"
import { ModelChooser, ModelPill } from "./model-picker"
import { ModeBadge } from "./mode-badge"
import { PickMenu } from "./pick-menu"
import { usePickKeys } from "./use-pick-keys"
import { Presence } from "./presence"
import { BottomSheet, PlusSheet, ProjectSheet } from "./sheets"
import { StartBox, StartSend } from "./start-box"
import { ThinkingPicker } from "./thinking-chip"

export interface ThreadsSend {
  files?: File[]
  mentions?: Mention[]
  projectName?: string
  mode?: SessionMode
  /** The project folder paths a coding session starts in; every repository where absent. */
  startRepos?: string[]
  /** The model the started chat runs on, kept on the chat record; absent when never picked. */
  modelChoice?: ModelChoice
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
  /** Opens the full start when the reader clicks or focuses the box. */
  onActivate?: (extra?: ThreadsSend) => void
  /** Puts the cursor in the words field when the box appears. */
  autoFocus?: boolean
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
  onActivate,
  autoFocus,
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
  const profileId = botId ?? "hermes"
  const modelPicker = useComposerModelPickerShown() === true
  const modelServer = connection?.server
  const modelKey = connection?.key
  const modelHost = useMemo(
    () =>
      modelServer !== undefined && modelKey !== undefined
        ? { baseUrl: modelServer, apiKey: modelKey }
        : undefined,
    [modelServer, modelKey],
  )
  const modelMenu = useModelMenu(modelHost, modelPicker && shown)
  const thinking = useThinking(modelServer, modelKey)
  const profile = useLiveQuery(() => db.profiles.get(profileId), [profileId])
  /** The model this box starts its chat on; `used` separates a pick from the bot's own. */
  const [modelPick, setModelPick] = useState<{ used: boolean; pick?: ModelChoice }>()
  const [modelOpen, setModelOpen] = useState(false)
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
      setModelOpen(false)
      setMode(DEFAULT_MODE)
    }
  }
  const codeOn = fixedCode || (choice === "code" && Boolean(code))
  const [draft, setDraft] = useState(
    () => new Draft(start === "sending" ? "Find a plumber for the dripping tap" : ""),
  )
  const text = useDraftWords(draft)
  const setText = draft.set
  const at = useDraftWith(draft, (_, caret) => caret)
  const [seenScope, setSeenScope] = useState(scope)
  if (seenScope !== scope) {
    setSeenScope(scope)
    setDraft(new Draft(""))
    setStaged([])
    setMentions([])
    setPlus(false)
    setPickingCode(false)
    setChoice("thread")
    setMode(DEFAULT_MODE)
    setModelOpen(false)
    setModelPick(undefined)
  }
  const send = (words: string) => {
    const said = words.trim()
    const files = staged.map((one) => one.file)
    if (!said && !files.length) return
    const named = mentions.filter((one) => said.includes(`@${one.name}`))
    const extra: ThreadsSend = {
      ...(files.length ? { files } : {}),
      ...(named.length ? { mentions: named } : {}),
      ...(modelPick?.used ? { modelChoice: storedPick(modelPick.pick) } : {}),
    }
    if (codeOn) {
      if (!code?.project) {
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
    setModelPick(undefined)
    setModelOpen(false)
  }
  const token = at === null ? null : pickToken(text, at)
  const { picks, skillNames } = usePicks(botId ?? "hermes", connection, token)
  const take = useVoiceTake({
    botId: botId ?? "hermes",
    botName,
    connection: talkInPlace ? connection : undefined,
    fieldRef,
    onScreen: shown && talkInPlace,
    scope: scope ?? botId ?? "hermes",
    draft,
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
  const chooseModel = (pick: ModelChoice | undefined) => {
    setModelOpen(false)
    setModelPick({ used: true, pick })
    if (pick)
      void updateProfile(profileId, {
        recentModels: withRecent(profile?.recentModels ?? [], pick),
      }).catch(() => undefined)
  }
  const modelOffered =
    modelMenu.menu !== undefined &&
    modelMenu.menu !== null &&
    (modelMenu.menu.providers.length > 0 ||
      Boolean(modelMenu.menu.model) ||
      Boolean(modelPick?.pick))
  const currentModel = modelPick?.pick?.model ?? modelMenu.menu?.model
  const currentProvider =
    modelPick?.pick?.provider ??
    modelMenu.menu?.provider ??
    modelMenu.menu?.providers.find((one) => one.models.includes(currentModel ?? ""))?.slug
  const currentProviderName =
    modelMenu.menu?.providers.find((one) => one.slug === currentProvider)?.name ?? currentProvider
  const modelPill =
    modelPicker && modelOffered ? (
      <ModelPill
        model={currentModel}
        provider={currentProvider}
        providerName={currentProviderName}
        open={modelOpen}
        onClick={() => setModelOpen((open) => !open)}
      />
    ) : null
  const pickExtra = (): ThreadsSend | undefined => {
    if (!modelPick?.used) return undefined
    return { modelChoice: storedPick(modelPick.pick) }
  }
  const pick = (item: NonNullable<typeof picks>["items"][number]) => {
    if (!token) return
    const next = withPick(text, token, item.name)
    draft.place(next.words, next.caret, fieldRef.current)
    const mention = item.mention
    if (mention) setMentions((was) => [...was.filter((one) => one.id !== mention.id), mention])
  }
  const pickKeys = usePickKeys({
    items: picks?.items ?? [],
    open: Boolean(picks && token),
    onPick: pick,
    draft,
    skills: skillNames,
  })
  const pickMenu =
    picks && token ? (
      <PickMenu
        label={picks.label}
        items={picks.items}
        note={picks.note}
        active={pickKeys.active}
        field={fieldRef}
        onPick={pick}
      />
    ) : null
  const dock = (
    <StartBox
      choices={fixedCode ? [] : threadChoices}
      value={codeOn ? "code" : "thread"}
      onChoice={setChoice}
      text={text}
      onText={draft.edit}
      onCaret={draft.moved}
      onFieldKey={pickKeys.onKey}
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
      onPasteFiles={addFiles}
      onActivate={
        onActivate
          ? () => {
              const files = staged.map((one) => one.file)
              const extra: ThreadsSend = {
                ...(files.length ? { files } : {}),
                ...pickExtra(),
              }
              setModelOpen(false)
              onActivate(files.length || extra.modelChoice !== undefined ? extra : undefined)
            }
          : undefined
      }
      autoFocus={autoFocus}
      onSend={() => send(text)}
      note={codeOn && !code?.project ? "Choose a project first" : undefined}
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
          {connection && !modelPicker && thinking.offered && (
            // A two-control row pulls the chip in against +, as the chat composer does.
            <span className="mr-1 -ml-1.5 flex shrink-0 items-center">
              <ThinkingPicker level={thinking.level} onPick={thinking.pick} />
            </span>
          )}
          {modelPill && (
            <span className="mr-1 -ml-1.5 flex min-w-0 shrink items-center">
              <Presence>{modelPill}</Presence>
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
                  if (!code?.project) return
                  if (code.blocked) {
                    tell(code.blocked)
                    return
                  }
                  code.onStart(text, {
                    ...pickExtra(),
                    projectName: code.project.name,
                    mode,
                    with: "talk",
                    files: staged.map((one) => one.file),
                    mentions,
                  })
                  setModelPick(undefined)
                  setModelOpen(false)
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
      after={(typed) => <StartSend typed={typed && !(codeOn && !code?.project)} />}
    />
  )
  const over = (
    <>
      <Presence>
        {modelOpen && (
          <BottomSheet
            label="Model"
            onClose={() => setModelOpen(false)}
            className="max-h-[min(640px,85dvh)]"
          >
            <ModelChooser
              botName={botName}
              menu={modelMenu.menu}
              catalog={modelMenu.catalog}
              recent={profile?.recentModels ?? []}
              chosen={modelPick?.pick}
              scores={false}
              thinking={
                thinking.offered ? { level: thinking.level, onPick: thinking.pick } : undefined
              }
              onPick={(pick) => chooseModel(pick)}
              onRefresh={modelMenu.refresh}
              refreshing={modelMenu.refreshing}
              onClose={() => setModelOpen(false)}
            />
          </BottomSheet>
        )}
      </Presence>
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
