/**
 * Chat with a real bot: the log Detail 2 draws (your bubbles, the work line, the bot's words, a card
 * for each helper), the status line with its rotating word while it works, and the composer that
 * sends, and stops while it works. The hub draws the log in its middle and the composer in its dock,
 * so this hands back both.
 */
import { useLiveQuery } from "dexie-react-hooks"
import { useNavigate } from "react-router"
import {
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent,
  type ReactNode,
} from "react"
import { useDismissChatPushes } from "@/lib/push"
import { tell } from "@/lib/tell"

import type { Bot } from "@/components/bots"
import { ActivityRail, type ActivityWork } from "@/components/activity-rail"
import { VoiceProvider } from "@/components/block-actions"
import { ChatLog, TodoPill, type ThreadLaunch } from "@/components/chat-log"
import { Composer, EdgeNote, SendChoice } from "@/components/composer"
import { PromptDock, type PromptAnswer } from "@/components/prompt-dock"
import { useDevice } from "@/components/responsive"
import { PickMenu } from "@/components/pick-menu"
import { PlusSheet } from "@/components/sheets"
import { SubAgentSheet } from "./sub-agent-sheet"
import { canRecord, micError, Take, type TakeResult } from "@/chat-next/take"
import { LocalTake, localTakeSetup, type LocalTakeStage } from "@/chat-next/local-take"
import { liveLocalModelBridge } from "@/lib/local-model-bridge"
import { composerTake } from "@/lib/dictation-take"
import { localTakeLogBot, takeLogPlace, takeLogProfile } from "@/lib/dictation-log"
import { postDictation } from "@/lib/dictations-host"
import { readSyncServer } from "@/lib/link-host"
import { ThinkingChip } from "@/components/thinking-chip"
import { VoiceBar, type VoiceState } from "@/components/voice-bar"
import { LocalVoiceBar } from "@/components/local-voice-bar"
import { HostSaid, readDictation, speak } from "@/chat-next/api"
import { stopSpeaking, type Speaker } from "@/lib/host-speak"
import { stage, type Staged } from "@/chat-next/attach"
import { ChatDriver, type ChatSnapshot } from "@/chat-next/driver"
import { pickMarks, pickToken, withPick } from "@/chat-next/pick-token"
import { db, type Conversation } from "@/lib/db"
import { countRefusal, MAX_ATTACHMENTS } from "@/lib/attachment-caps"
import type { Attachment } from "@/lib/chat-records"
import { NO_RUNS, useLiveRuns } from "@/lib/live-runs"
import { fileNameOf } from "@/lib/media-kind"
import { mediaImages } from "@/lib/media-parts"
import { routineRunPath } from "@/lib/legacy-paths"
import { type HostConnection } from "@/lib/plugin-info"
import type { ModeControl } from "@/lib/session-work"
import { randomId } from "@/lib/utils"
import type { SentFile, Turn } from "@/chat-next/fold"
import { useCallPanel } from "@/components/call-panel"
import { usePreviewer, type HostFile } from "@/screens/use-previewer"
import type { Mention } from "@/lib/mention-marker"
import { usePicks } from "@/screens/use-picks"
import { XIcon, FileIcon } from "lucide-react"
import { morphCoin } from "@/lib/motion"
import { useOnline } from "@/lib/use-reach"

/** A press on the mic held this long talks until you let go; today's app's own. */
const MIC_HOLD_MS = 400
/** Let go this far from the mic and the held take is dropped. */
const SLIDE_CANCEL_PX = 80
/** How long the box's edge keeps the reason a mic can't hear you: one line, read once. */
const MIC_NOTE_MS = 8_000

export interface ChatPlace {
  /** The bot as the header draws it: busy while it works. */
  bot: Bot
  log: ReactNode
  dock: ReactNode
  /** A sheet over the whole screen: the + button's, or a held message's. */
  sheet: ReactNode
  /** The activity's panel when it is open on a bigger screen, else nothing. */
  aside?: ReactNode
  /** The sheets with a page's own parts: a coding session's mode switches in the + menu. */
  sheetWith: (extra: { mode?: ModeControl }) => ReactNode
  /** What a simple chat is doing now, in the bot's own words: the pill under its face. */
  workingLine?: string
  /** Opens the live activity, from that pill. */
  openActivity: () => void
  /** What the chat holds now, for a page that draws more of it, such as a session's work. */
  snap?: ChatSnapshot
  /** Whether the thread holds words or a send yet; a blank new thread draws no header. */
  said: boolean
  /**
   * A new thread that starts a coding session, with the project's name where it is known: from
   * Code's start box, or a page that opened it in a project.
   */
  session?: { name?: string }
  /** Sends a message as the box would, such as a plan's go-ahead. */
  say: (words: string) => Promise<void>
  /** Puts a host file in the box as an attachment for the next message; false when it can't fit. */
  quote: (file: HostFile) => boolean
  /**
   * The dock with a page's own parts: above the box, before the chat's notes, and in the box's
   * place while nothing waits on an answer (a plan to start). `steps: false` leaves out the to-do
   * pill, for a page that shows the steps itself.
   */
  dockWith: (extra: {
    slot?: ReactNode
    tools?: ReactNode
    steps?: boolean
    mode?: ModeControl
  }) => ReactNode
}

export interface ChatPlaceOptions {
  /** A thread by its id, `null` for a new one, or undefined for the bot's Chat (its Main). */
  opens?: string | null
  /** What a new thread's box starts with: the message Make it a thread quotes. */
  start?: string
  /** Files a new thread's box starts with staged: a share's. */
  startFiles?: File[]
  /** A new thread's first message, sent as soon as it opens: the Threads box's. */
  sendNow?: string
  /** The threads and bots that first message names with @. */
  sendMentions?: Mention[]
  /** A new thread opens with the mic on: the Threads box's mic. */
  opensWith?: "talk"
  /** Whether this chat is the page shown: the hook stays mounted while another page shows. */
  onScreen?: boolean
  /** Make it a thread: a reply's thread symbol, with the message's words. */
  onThread?: (quote: string) => void
  /** A new thread's first message made its chat. */
  onStarted?: (chatId: string) => void
  /** What a new thread's chat starts with, such as the project a coding session works in. */
  starts?: Partial<Conversation>
  /** The name the new thread's header shows before its project list is read. */
  sessionName?: string
  /** Opens a side thread started from Main: a page pushed over it, whose Back returns here. */
  onOpenThread?: (id: string) => void
  onRoutine?: (target: { runId?: string; jobId?: string }) => void
}

/** A bot's chat, for the hub to draw. Keyed by the bot and the chat, so a switch starts afresh. */
export function useChatPlace(bot: Bot, options: ChatPlaceOptions = {}): ChatPlace {
  const {
    opens,
    start,
    startFiles,
    sendNow,
    sendMentions,
    sessionName,
    opensWith,
    onScreen = true,
    onThread,
    onStarted,
    onOpenThread,
  } = options
  // Kept by its words, so a page that builds the object afresh each time keeps its driver.
  const freshStarts = opens === null && options.starts ? JSON.stringify(options.starts) : ""
  const [newStarts, setNewStarts] = useState(freshStarts)
  if (opens === null && newStarts !== freshStarts) setNewStarts(freshStarts)
  const profile = useLiveQuery(() => db.profiles.get(bot.id), [bot.id])
  const server = profile?.baseUrl
  const key = profile?.apiKey
  // A new thread's driver keeps its thread once the first message makes the chat and the address
  // names it: a fresh driver there would start from an empty transcript and drop the question while
  // the reply streams. Any other move to or from a thread is a new driver.
  const [handover, setHandover] = useState<string>()
  const handed = handover !== undefined && handover === `${bot.id}:${opens}`
  if (handover !== undefined && opens !== null && !handed) setHandover(undefined)
  const driverFor = handed ? null : opens
  // A handed-over thread keeps the project it was started in, though the address no longer says it.
  const startsKey = driverFor === null ? newStarts : ""
  const driver = useMemo(
    () =>
      server !== undefined && key !== undefined
        ? new ChatDriver(
            bot.id,
            { server, key },
            driverFor,
            startsKey ? (JSON.parse(startsKey) as Partial<Conversation>) : undefined,
          )
        : undefined,
    [bot.id, server, key, driverFor, startsKey],
  )
  useEffect(() => {
    if (!driver) return
    void driver.open()
    return () => driver.close()
  }, [driver])
  const watched = useMemo(() => (profile ? [profile] : []), [profile])
  const live = useLiveRuns(watched).get(bot.id) ?? NO_RUNS
  useEffect(() => {
    driver?.see(live)
  }, [driver, live])
  const snap = useSyncExternalStore(driver?.subscribe ?? noSubscribe, driver?.get ?? noSnapshot)
  /** Whether the thread has words or a send yet; a blank new thread draws its start, not a header. */
  const said = Boolean(
    snap && (snap.turns.length || snap.thread.unsent?.length || snap.thread.queue?.items?.length),
  )
  const navigate = useNavigate()
  /**
   * A routine line's tap: its run where the ledger names one, else the routine's own page. The
   * bot hint lets the run address open this bot's run screen without asking every bot first.
   */
  const openRoutine = (target: { runId?: string; jobId?: string }) => {
    if (options.onRoutine) return options.onRoutine(target)
    if (target.runId) {
      navigate(routineRunPath(target.runId), { state: { botId: bot.id } })
      return
    }
    if (target.jobId)
      navigate(`/bot/${encodeURIComponent(bot.id)}/routines/${encodeURIComponent(target.jobId)}`)
  }
  const online = useOnline()
  const [text, setText] = useState(start ?? "")
  // A new thread's first message made its chat: the address names it from then on.
  const started = opens === null ? snap && driver?.chat_ : undefined
  // The chat on screen answers the notices about it, so they leave this tray and every other one.
  // Mounted behind another page, it answers none (ADR 0132).
  useDismissChatPushes(onScreen && snap ? driver?.chat_ : undefined)
  // This driver keeps the thread it made, from the moment it made it.
  if (started && handover !== `${bot.id}:${started}`) setHandover(`${bot.id}:${started}`)
  const tellStarted = useEffectEvent((id: string) => onStarted?.(id))
  useEffect(() => {
    if (started) tellStarted(started)
  }, [started])
  /** The prompt you chose to answer in your own words: the composer comes back for it. */
  const [ownFor, setOwnFor] = useState<string>()
  /** The sub-agent whose work is open, read only. */
  const [agent, setAgent] = useState<{
    session: string
    title: string
    sub: string
    working: boolean
  }>()
  /** While the bot works: Right now rather than Next. */
  const [steer, setSteer] = useState(false)
  const [plus, setPlus] = useState(false)
  const plusAnchor = useRef<HTMLButtonElement>(null)
  /** Files picked for the next message. */
  const [staged, setStaged] = useState<Staged[]>(() => stagedFrom(startFiles))
  /** Files quoted from an open Previewer, already on the host, for the next message. */
  const [quoted, setQuoted] = useState<Attachment[]>([])
  // What a share brought that the box can't take is said once, never dropped without a word.
  const toldShare = useRef<File[]>(undefined)
  useEffect(() => {
    if (!startFiles?.length || toldShare.current === startFiles) return
    toldShare.current = startFiles
    for (const refusal of stage([], startFiles).refusals) tell(refusal)
  }, [startFiles])
  /** The threads and bots picked from the @ menu: the message names those still in its words. */
  const [mentions, setMentions] = useState<Mention[]>(() => sendMentions ?? [])
  // The Threads box's message starts its thread here, once per thread, with its files and mentions.
  const sentNow = useRef<ChatDriver>(undefined)
  useEffect(() => {
    if (!driver || opens !== null || sendNow === undefined || sentNow.current === driver) return
    const files = stagedFrom(startFiles)
    if (!sendNow.trim() && !files.length) return
    sentNow.current = driver
    const named = (sendMentions ?? []).filter((one) => sendNow.includes(`@${one.name}`))
    void Promise.resolve().then(() => {
      setStaged([])
      setMentions([])
    })
    void driver.send(sendNow, { files, mentions: named })
  }, [driver, opens, sendNow, startFiles, sendMentions])
  /** The mic: listening while you talk, hearing while the host writes it down, or failed. */
  const [mic, setMic] = useState<VoiceState>()
  const [levels, setLevels] = useState<number[]>()
  const [startedAt, setStartedAt] = useState<number>()
  const [failure, setFailure] = useState<string>()
  /** Whether the take in play is the phone's own model, so the composer draws the dune animation. */
  const [local, setLocal] = useState(false)
  /** The words the local model has streamed so far for the take in play. */
  const [localWords, setLocalWords] = useState<string[]>([])
  /** Whether a finishing local take is writing the words down or cleaning them up. */
  const [localStage, setLocalStage] = useState<LocalTakeStage>("writing")
  const take = useRef<Take | LocalTake>(undefined)
  /** Whether the take being heard goes straight to the bot, kept for Retry. */
  const sendsTake = useRef(false)
  // A take and a reading belong to the bot they were for: leaving it, or the chat, drops both.
  useEffect(
    () => () => {
      void take.current?.cancel()
      take.current = undefined
      stopSpeaking()
      for (const side of sideDrivers.current) side.close()
      sideDrivers.current = []
    },
    [bot.id],
  )
  const token = pickToken(text)
  const { picks, skillNames } = usePicks(
    bot.id,
    server !== undefined && key !== undefined ? { server, key } : undefined,
    token,
    driver?.session_,
  )
  const device = useDevice()
  const phone = device === "phone"
  const marks = pickMarks(
    text,
    skillNames,
    mentions.map((one) => one.name),
  )
  // What was typed, picked or held belongs to the bot and the chat it was for: switching bots, or
  // moving between Chat and a thread or from one thread to another, starts clean. A new thread
  // taking its address is the same chat, so it keeps them.
  const [forBot, setForBot] = useState(`${bot.id}:${driverFor}`)
  if (forBot !== `${bot.id}:${driverFor}`) {
    setForBot(`${bot.id}:${driverFor}`)
    setText(start ?? "")
    setOwnFor(undefined)
    setSteer(false)
    setPlus(false)
    setStaged(stagedFrom(startFiles))
    setQuoted([])
    setMentions(sendMentions ?? [])
    setMic(undefined)
    setFailure(undefined)
    setLocal(false)
    setLocalWords([])
    setLocalStage("writing")
  }

  const away = !online || bot.presence === "offline" || Boolean(snap?.away)
  const busy = Boolean(snap?.busy)
  const working = Boolean(snap?.working)

  // A file in a bubble opens in the Previewer beside the chat, with the chat's other files a tap away.
  const host = useMemo<HostConnection | undefined>(
    () =>
      server !== undefined && key !== undefined ? { baseUrl: server, apiKey: key } : undefined,
    [server, key],
  )
  // A command in the bot's work opens whole beside the chat, as a file does; one of the two at a time.
  const calls = useCallPanel({ onOpen: () => preview.close() })
  /** Puts a host file in the box for the next message, without uploading it again. */
  const quote = (file: HostFile) => {
    if (staged.length + quoted.length >= MAX_ATTACHMENTS) {
      tell(countRefusal(1).message)
      return false
    }
    const type = file.type ?? ""
    setQuoted((held) => [
      ...held,
      {
        id: randomId(),
        name: file.name,
        type,
        size: file.size ?? 0,
        image: type.startsWith("image/"),
        path: file.path,
      },
    ])
    return true
  }
  const preview = usePreviewer({
    host,
    hostName: bot.host,
    others: "Same chat",
    onQuote: quote,
    closeOnQuote: phone,
  })
  const sentFiles = useMemo(() => chatFiles(snap?.turns ?? [], bot.name), [snap?.turns, bot.name])
  const openFile = (file: SentFile) => {
    const at = sentFiles.findIndex((one) => one.path === file.path)
    if (at < 0) return
    calls.close()
    preview.open(sentFiles, at)
  }
  /** Opens a reply's MEDIA file in the same Previewer, over the chat's files. */
  const openMedia = (path: string) => {
    const at = sentFiles.findIndex((one) => one.path === path)
    if (at < 0) return
    calls.close()
    preview.open(sentFiles, at)
  }
  const shown: Bot = working ? { ...bot, presence: "busy" } : bot
  // A coding session is a project's thread: its work stays in the stream. Everything else is a
  // simple chat, and its steps wait behind a tap on the reply they made.
  const chatRow = useLiveQuery(() => (opens ? db.conversations.get(opens) : undefined), [opens])
  const calm = !chatRow || typeof chatRow.projectId !== "string"
  /** The stretch of work open in the rail, and what the bot is doing now for the coin's pill. */
  const [activity, setActivity] = useState<ActivityWork>()
  const [doing, setDoing] = useState<string>()
  /**
   * Side threads Main started with `/thread`. Each runs on its own driver, off screen, so the
   * conversation stays where the reader is; its card is what a tap opens.
   */
  const [launches, setLaunches] = useState<ThreadLaunch[]>([])
  const sideDrivers = useRef<ChatDriver[]>([])

  const waiting = snap?.thread.waiting
  const own = Boolean(waiting && ownFor === waiting.promptId)

  const answer = async (given: PromptAnswer) => {
    if (!driver || !waiting) return
    const taken = await driver.answer(waiting, given.value, {
      text: given.text,
      ...(given.deny ? { deny: true } : {}),
    })
    if (!taken) tell(`${bot.name} didn’t take that answer. Try again.`)
  }

  const addFiles = (picked: File[]) => {
    setPlus(false)
    const { staged: next, refusals } = stage(staged, picked, quoted.length)
    setStaged(next)
    for (const refusal of refusals) tell(refusal)
  }

  /**
   * `/thread <prompt>` in Main: the prompt starts a chat of its own, off screen, and a card under
   * the message says how it is going. Nothing navigates; Main keeps the conversation.
   */
  const launchThread = (prompt: string) => {
    if (server === undefined || key === undefined) {
      tell(`${bot.name}’s host isn’t linked.`)
      return
    }
    const side = new ChatDriver(bot.id, { server, key }, null)
    sideDrivers.current.push(side)
    const cardKey = `${Date.now()}-${sideDrivers.current.length}`
    const title = prompt.length > 40 ? `${prompt.slice(0, 39)}…` : prompt
    setLaunches((was) => [...was, { key: cardKey, title, working: true }])
    const update = (patch: Partial<ThreadLaunch>) =>
      setLaunches((was) =>
        was.map((one) => (one.key === cardKey ? { ...one, ...patch } : one)),
      )
    side.subscribe(() => {
      const at = side.get()
      update({
        id: side.chat_,
        working: Boolean(at?.busy),
        failed: Boolean(at?.thread.error),
      })
    })
    void side
      .open()
      .then(() => side.send(prompt, { files: [], mentions: [] }))
      .then((sent) => {
        if (!sent) update({ working: false, failed: true })
      })
      .catch(() => update({ working: false, failed: true }))
  }

  const send = (words: string) => {
    if (!driver || (!words.trim() && !staged.length && !quoted.length)) return
    // `/thread` is a way to start a side thread from Main, not words to send.
    if (opens === undefined && /^\/thread\b/i.test(words.trim())) {
      const prompt = words.trim().replace(/^\/thread\s*/i, "")
      setText("")
      if (!prompt) return void tell("Say what the side thread is about after /thread.")
      launchThread(prompt)
      return
    }
    if (own && waiting) {
      setText("")
      void driver
        .answer(waiting, words.trim(), {
          text: "You answered in your own words",
          said: words.trim(),
        })
        .then((taken) => {
          if (taken) setOwnFor(undefined)
          else tell(`${bot.name} didn’t take that answer. Try again.`)
        })
      return
    }
    setText("")
    const named = mentions.filter((one) => words.includes(`@${one.name}`))
    setMentions([])
    if (!busy) {
      const files = staged
      const held = quoted
      setStaged([])
      setQuoted([])
      const go = () => {
        void driver.send(words, { files, held, mentions: named })
      }
      // The first send of a blank new thread flies its coin into the header it creates.
      if (opens === null && !said) morphCoin(go)
      else go()
      return
    }
    if (staged.length || quoted.length) {
      setText(words)
      return void tell(`Files go with your next message, once ${bot.name} finishes.`)
    }
    const now = steer
    setSteer(false)
    void driver.queue(words, { steer: now, mentions: named }).then((how) => {
      if (how === "steered") tell(`${bot.name} heard you and carries on`)
      if (how === "refused") {
        setText((typed) => typed || words)
        tell(`${bot.name} couldn’t hold that message. Send it once it finishes.`)
      }
    })
  }
  const stop = async () => {
    if (!driver) return
    if (await driver.stop()) tell("Stopped. Your next message starts fresh.")
  }

  const files =
    staged.length || quoted.length ? (
      <ul aria-label="Files in your message" className="flex flex-wrap gap-1.5">
        {staged.map(({ id, file }) => (
          <li
            key={id}
            className="inline-flex h-9 max-w-[220px] items-center gap-1.5 rounded-full bg-background pr-1 pl-3 text-xs font-medium shadow-sm"
          >
            <FileIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            <span className="truncate">{file.name}</span>
            <button
              type="button"
              aria-label={`Take ${file.name} out`}
              onClick={() => setStaged(staged.filter((one) => one.id !== id))}
              className="relative inline-flex size-7 shrink-0 items-center justify-center rounded-full before:absolute before:-inset-2 before:content-[''] hover:bg-accent"
            >
              <XIcon className="size-3.5" aria-hidden />
            </button>
          </li>
        ))}
        {quoted.map((one) => (
          <li
            key={one.id}
            className="inline-flex h-9 max-w-[220px] items-center gap-1.5 rounded-full bg-background pr-1 pl-3 text-xs font-medium shadow-sm"
          >
            <FileIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            <span className="truncate">{one.name}</span>
            <button
              type="button"
              aria-label={`Take ${one.name} out`}
              onClick={() => setQuoted(quoted.filter((held) => held.id !== one.id))}
              className="relative inline-flex size-7 shrink-0 items-center justify-center rounded-full before:absolute before:-inset-2 before:content-[''] hover:bg-accent"
            >
              <XIcon className="size-3.5" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    ) : null

  const menu =
    picks && token ? (
      <PickMenu
        label={picks.label}
        items={picks.items}
        note={picks.note}
        onPick={(item) => {
          setText(withPick(text, token, item.name))
          const mention = item.mention
          if (mention) setMentions([...mentions.filter((one) => one.id !== mention.id), mention])
        }}
      />
    ) : null

  const connection = useMemo(
    () => (server !== undefined && key !== undefined ? { server, key } : undefined),
    [server, key],
  )
  const speaker = useMemo<Speaker | undefined>(
    () =>
      server !== undefined && key !== undefined
        ? { speak: (text) => speak({ server, key }, text) }
        : undefined,
    [server, key],
  )

  // Whether the host can hear you, asked once the bot is open so the mic shows it before a press.
  // With Local Transcription on in Settings, the phone's own model hears the take instead, so a
  // host that can't be reached leaves the mic as local transcription allows.
  const [hears, setHears] = useState<{ ready: boolean; reason?: string; waitMs?: number }>()
  /**
   * Why the mic can't hear you, said on the box's edge rather than over the thread: a toast over a
   * chat is a sentence you have to catch, and this one is about the control under your thumb. It
   * goes when the host says it can hear again, and on its own after a while either way.
   */
  const [micNote, setMicNote] = useState<string>()
  useEffect(() => {
    if (server === undefined || key === undefined) return
    let live = true
    void (async () => {
      const answer = await readDictation({ server, key }).catch(() => undefined)
      const setup = await localTakeSetup()
      if (!live) return
      const next = !setup.local
        ? answer
        : setup.problem
          ? { ready: false, reason: setup.problem }
          : { ready: true }
      setHears(next)
      if (next?.ready) setMicNote(undefined)
    })()
    return () => {
      live = false
    }
  }, [server, key])
  // The note is a passing sentence, not a state of the screen: a host that can hear again takes it
  // away, and so does the clock, since nothing here has to be acted on.
  useEffect(() => {
    if (!micNote) return
    const timer = window.setTimeout(() => setMicNote(undefined), MIC_NOTE_MS)
    return () => window.clearTimeout(timer)
  }, [micNote])
  const textNow = useRef(text)
  useEffect(() => {
    textNow.current = text
  }, [text])
  /** The words field, whose caret a take lands at and returns to once it lands. */
  const fieldRef = useRef<HTMLTextAreaElement>(null)
  const dictationAt = useRef<number | null>(null)
  const caretAfter = useRef<number | null>(null)
  useEffect(() => {
    if (mic !== undefined || caretAfter.current === null) return
    const el = fieldRef.current
    if (!el) return
    const caret = caretAfter.current
    caretAfter.current = null
    el.focus({ preventScroll: true })
    el.setSelectionRange(caret, caret)
  }, [mic, text])

  /** A tap starts a take and the bar ends it; the mic as today's app has it. */
  const startTake = async () => {
    if (!connection || take.current) return
    dictationAt.current = fieldRef.current?.selectionStart ?? null
    const setup = await localTakeSetup()
    let next: Take | LocalTake
    let isLocal = false
    if (setup.local) {
      // Settings' Local Transcription switch is on: the phone's model hears the take, and the
      // sentence says what is missing rather than the mic quietly going to the host.
      if (setup.problem) return void setMicNote(setup.problem)
      if (!canRecord()) return void setMicNote("This device can’t record sound.")
      next = new LocalTake(liveLocalModelBridge, setLevels, setLocalWords, setLocalStage)
      isLocal = true
      setLocal(true)
      setLocalWords([])
      setLocalStage("writing")
    } else {
      setLocal(false)
      setLocalWords([])
      setLocalStage("writing")
      const can = hears?.ready ? hears : await readDictation(connection).catch(() => undefined)
      if (can) setHears(can)
      if (!can?.ready) {
        setMicNote(can?.reason ?? `${bot.name}’s host can’t turn speech into words yet.`)
        return
      }
      if (!canRecord()) return void setMicNote("This device can’t record sound.")
      next = new Take(connection, can.waitMs, setLevels)
    }
    take.current = next
    setFailure(undefined)
    setLevels(undefined)
    setStartedAt(undefined)
    setMic("listening")
    try {
      await next.start()
    } catch (error) {
      if (take.current === next) {
        take.current = undefined
        setMic(undefined)
        setLocal(false)
        setLocalWords([])
        setLocalStage("writing")
      }
      tell(micError(error))
      return
    }
    // Cancelled while the mic was being asked for.
    if (take.current !== next) {
      if (isLocal) {
        setLocal(false)
        setLocalWords([])
        setLocalStage("writing")
      }
      return void next.cancel()
    }
    setStartedAt(Date.now())
  }

  // The Threads box's mic carries on here, once per new thread: it starts once the host can be
  // asked whether it hears.
  const openedWith = useRef<ChatDriver>(undefined)
  const talkNow = useEffectEvent(() => void startTake())
  useEffect(() => {
    if (!driver || opens !== null || !opensWith || openedWith.current === driver) return
    if (!connection) return
    openedWith.current = driver
    void Promise.resolve().then(() => talkNow())
  }, [driver, opens, opensWith, connection])

  /**
   * The take as its bot's host keeps it: one History row per take that finishes here, with what heard
   * it and what tidied it. The phone's own model names itself; a hosted take carries only what its
   * host answered. A write that fails costs the take nothing — the words are already in the box — and
   * the row's id is the phone's, so a take handed over twice is one row.
   *
   * A take the phone heard never reached a bot, so its row goes to the log's own bot — the sync
   * server's default profile — rather than to the bot whose chat it landed in (ADR 0288).
   */
  const keepTake = (result: TakeResult, heardOnPhone: boolean) => {
    void (async () => {
      const log = heardOnPhone
        ? localTakeLogBot(await db.profiles.toArray(), readSyncServer())
        : undefined
      const place = takeLogPlace(heardOnPhone, log, host)
      if (!place) return
      const row = composerTake({
        id: randomId(),
        // The words were said across the take's own audio, so the row is placed at its start.
        at: Date.now() - Math.max(0, result.ms),
        profileId: takeLogProfile(heardOnPhone, log, bot),
        text: result.text,
        heard: result.heard,
        ms: result.ms,
        smart: result.smart,
        level: result.level,
        cleaned: result.cleaned,
        provider: result.provider,
        model: result.model,
      })
      if (!row) return
      await postDictation(place, row)
    })().catch((error: unknown) => {
      console.debug("[gots] writing a take to its bot’s history", error)
    })
  }

  /** Stop puts the words in the box; Send sends them. A failed take keeps its pieces for Retry. */
  const endTake = async (sendIt: boolean) => {
    const current = take.current
    if (!current) return
    sendsTake.current = sendIt
    setLocalStage("writing")
    setMic("hearing")
    try {
      const result = await current.finish()
      if (take.current !== current) return
      take.current = undefined
      setMic(undefined)
      setLocal(false)
      setLocalWords([])
      setLocalStage("writing")
      if (!result.text) return void tell("Nothing was heard. Try again.")
      const heard = result.text.trim()
      keepTake(result, current instanceof LocalTake)
      const typed = textNow.current
      if (sendIt) {
        send(typed.trim() ? `${typed.trimEnd()} ${heard}` : heard)
        return
      }
      // The words land where the caret stood when the take started, with a space either side.
      const at = Math.min(dictationAt.current ?? typed.length, typed.length)
      const before = typed.slice(0, at)
      const after = typed.slice(at)
      const lead = before && !/\s$/.test(before) ? " " : ""
      const tail = after && !/^\s/.test(after) ? " " : ""
      const landed = `${before}${lead}${heard}${tail}${after}`
      let caret = before.length + lead.length + heard.length + tail.length
      while (landed[caret] === " ") caret += 1
      caretAfter.current = caret
      setText(landed)
    } catch (error) {
      if (take.current !== current) return
      const said =
        error instanceof HostSaid
          ? error.message
          : error instanceof Error && error.message
            ? error.message
            : `${bot.name} couldn’t hear that.`
      setFailure(said)
      setMic("failed")
    }
  }

  const cancelTake = () => {
    const current = take.current
    take.current = undefined
    setMic(undefined)
    setFailure(undefined)
    setLocal(false)
    setLocalWords([])
    setLocalStage("writing")
    void current?.cancel()
  }
  // Another page drops the take and the reading too: the mic never stays on behind a page.
  const leaveChat = useEffectEvent(() => {
    if (take.current || mic) cancelTake()
    stopSpeaking()
  })
  useEffect(() => {
    if (!onScreen) leaveChat()
  }, [onScreen])

  // Held past HOLD_MS, the mic talks until you let go; slide away first and the take is dropped.
  const pressMic = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    const from = { x: event.clientX, y: event.clientY }
    const up = (end: globalThis.PointerEvent) => {
      window.removeEventListener("pointerup", up)
      window.removeEventListener("pointercancel", up)
      const since = take.current ? startedRef.current : undefined
      // A tap, a hold that ended while the mic was still being asked for, or a press the browser
      // took over keeps recording: the bar's own buttons end it then.
      if (since === undefined || end.type === "pointercancel") return
      if (Date.now() - since < MIC_HOLD_MS) return
      const away = Math.hypot(end.clientX - from.x, end.clientY - from.y) > SLIDE_CANCEL_PX
      if (away) cancelTake()
      else void endTake(false)
    }
    window.addEventListener("pointerup", up)
    window.addEventListener("pointercancel", up)
    void startTake()
  }
  const startedRef = useRef<number>(undefined)
  useEffect(() => {
    startedRef.current = startedAt
  }, [startedAt])

  const note = !online ? (
    <EdgeNote>You’re offline</EdgeNote>
  ) : away ? (
    <EdgeNote>{bot.name} is offline</EdgeNote>
  ) : busy && text.trim() && !own ? (
    <SendChoice botName={bot.name} now={steer} onChange={setSteer} />
  ) : null
  const todos = !own && !note && snap?.todos?.items.length ? <TodoPill todos={snap.todos} /> : null
  const micSay = micNote ? <EdgeNote>{micNote}</EdgeNote> : null
  const edgeWith = (steps = true) =>
    micSay || note || (steps && todos) ? (
      <>
        {micSay}
        {note}
        {steps && todos}
      </>
    ) : null

  const dockWith = ({
    slot,
    tools,
    steps,
    mode,
  }: {
    slot?: ReactNode
    tools?: ReactNode
    steps?: boolean
    mode?: ModeControl
  }) =>
    slot && !waiting ? (
      slot
    ) : waiting && !own ? (
      <PromptDock
        botName={bot.name}
        waiting={waiting}
        questionSet={snap?.thread.questionSet}
        onAnswer={(given) => void answer(given)}
        onOwnWords={() => setOwnFor(waiting.promptId)}
      />
    ) : (
      <Composer
        botName={bot.name}
        value={text}
        fieldRef={fieldRef}
        onChange={setText}
        onSend={() => send(text)}
        onStop={() => void stop()}
        busy={busy && !own}
        steer={steer}
        onPlus={() => setPlus((open) => !open)}
        plusAnchor={plusAnchor}
        plusOpen={plus}
        onTalk={() => void startTake()}
        onTalkPress={pressMic}
        micOff={hears !== undefined && !hears.ready}
        voice={
          mic &&
          (local && mic !== "failed" ? (
            <LocalVoiceBar
              state={mic}
              words={localWords}
              levels={levels}
              cleaning={localStage === "cleaning"}
              onCancel={cancelTake}
              onStop={() => void endTake(false)}
              onSend={() => void endTake(true)}
            />
          ) : (
            <VoiceBar
              state={mic}
              levels={levels}
              startedAt={startedAt}
              failure={failure}
              onCancel={cancelTake}
              onStop={() => void endTake(false)}
              onSend={() => void endTake(true)}
              onRetry={() => void endTake(sendsTake.current)}
            />
          ))
        }
        placeholder={own ? `Answer ${bot.name} in your own words` : undefined}
        files={files}
        edge={edgeWith(steps)}
        tools={tools ?? <ThinkingChip server={server} apiKey={key} />}
        mode={mode?.value}
        menu={menu}
        marks={marks}
        ready={staged.length > 0 || quoted.length > 0}
      />
    )

  return {
    bot: shown,
    /** The activity's panel, beside the chat on a bigger screen, the way a code session's work sits. */
    aside:
      !phone && activity ? (
        <ActivityRail work={activity} onClose={() => setActivity(undefined)} inline />
      ) : undefined,
    log:
        !driver || !snap || snap.thread.status === "loading"
          ? null
          : calls.wrap(
              <VoiceProvider host={speaker}>
                <ChatLog
                  key={bot.id}
                  bot={shown}
                  snap={snap}
                  onOlder={() => void driver.readOlder()}
                  onEarlier={() => void driver.loadEarlier()}
                  onRetry={(request) => void driver.retry(request)}
                  onResend={(row) =>
                    void driver.send(row.row.text, {
                      resend: row.row,
                      files: row.row.attachments.flatMap((one) =>
                        one.blob
                          ? [{ id: one.id, file: new File([one.blob], one.name, { type: one.type }) }]
                          : [],
                      ),
                      // A file already on the host, as one the Previewer asks about, goes by its path.
                      held: row.row.attachments.filter((one) => !one.blob && one.path),
                    })
                  }
                  onRemove={(id) => driver.remove(id)}
                  onSteerQueued={(id) =>
                    void driver.steerNow(id).then((took) => {
                      tell(
                        took
                          ? `${bot.name} heard you and carries on`
                          : "Couldn’t send that now. It stays next.",
                      )
                    })
                  }
                  onThread={onThread}
                  onAgent={(next) =>
                    setAgent((was) =>
                      was &&
                      was.session === next.session &&
                      was.title === next.title &&
                      was.sub === next.sub &&
                      was.working === next.working
                        ? was
                        : next,
                    )
                  }
                  openAgent={agent?.session}
                  onOpenFile={openFile}
                  onOpenMedia={openMedia}
                  onOpenRoutine={openRoutine}
                  host={host}
                  calm={calm}
                  onOpenActivity={setActivity}
                  cards={opens === undefined ? launches : undefined}
                  onOpenThread={onOpenThread}
                  onWorking={setDoing}
                  onRemoveQueued={(id) =>
                    void driver.removeQueued(id).then((took) => {
                      if (!took) tell("Couldn’t remove that message. Try again.")
                    })
                  }
                />
              </VoiceProvider>,
          ),
    snap,
    said,
    /** What the bot is doing now, for the pill under its face. */
    workingLine: working && calm ? doing : undefined,
    /** Opens the live activity from that pill. */
    openActivity: () => {
      const last = snap?.turns.at(-1)
      if (!last) return
      setActivity({
        k: "work",
        id: `live-${last.at ?? 0}`,
        title: doing ?? "Working",
        sub: "Live activity",
        steps: [],
        done: false,
      })
    },
    session:
      opens === null && newStarts.includes('"projectId"') ? { name: sessionName } : undefined,
    say: async (words) => {
      if (driver) await driver.send(words, { files: [], mentions: [] })
    },
    quote,
    dock: dockWith({}),
    dockWith,
    sheet: sheetWith({}),
    sheetWith,
  }

  function sheetWith({ mode }: { mode?: ModeControl }) {
    return (
      <>
        {activity && phone && (
          <ActivityRail work={activity} onClose={() => setActivity(undefined)} />
        )}
        {preview.node}
        {calls.node}
        {agent && connection ? (
          <SubAgentSheet
            bot={bot}
            connection={connection}
            session={agent.session}
            title={agent.title}
            sub={agent.sub}
            working={agent.working}
            onClose={() => setAgent(undefined)}
          />
        ) : plus ? (
          <PlusSheet
            botName={bot.name}
            anchor={plusAnchor}
            onClose={() => setPlus(false)}
            onFiles={addFiles}
            onKey={(sign) => {
              setPlus(false)
              setText(text && !/\s$/.test(text) ? `${text} ${sign}` : `${text}${sign}`)
            }}
            mode={mode}
          />
        ) : null}
      </>
    )
  }
}

/**
 * The files in this chat that the host keeps, oldest first: the Previewer's Same chat. That is
 * every file you sent and every file a reply named with a `MEDIA:` tag, once each by path.
 */
function chatFiles(turns: Turn[], botName: string): HostFile[] {
  const files: HostFile[] = []
  const seen = new Set<string>()
  const add = (file: HostFile) => {
    if (!file.path || seen.has(file.path)) return
    seen.add(file.path)
    files.push(file)
  }
  for (const turn of turns) {
    for (const file of turn.files ?? [])
      if (file.path && !file.host)
        add({
          path: file.path,
          name: file.name,
          type: file.type,
          size: file.size,
          from: "You",
          ...(turn.at ? { at: turn.at } : {}),
        })
    for (const part of turn.parts) {
      if (part.kind !== "text") continue
      for (const parsed of mediaImages(part.text)) {
        if (parsed.kind !== "media") continue
        for (const path of parsed.paths)
          add({
            path,
            name: fileNameOf(path),
            from: botName,
            ...(turn.at ? { at: turn.at } : {}),
          })
      }
    }
  }
  return files
}

const noSubscribe = () => () => {}
const noSnapshot = (): ChatSnapshot | undefined => undefined

/** A share's files, staged as the box holds them; what the box can't take is told apart. */
function stagedFrom(files: File[] | undefined) {
  return files?.length ? stage([], files).staged : []
}
