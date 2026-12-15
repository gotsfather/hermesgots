/**
 * Chat with a real bot: the log Detail 2 draws (your bubbles, the work line, the bot's words, a card
 * for each helper), the status line with its rotating word while it works, and the composer that
 * sends, and stops while it works. The hub draws the log in its middle and the composer in its dock,
 * so this hands back both.
 */
import { useLiveQuery } from "dexie-react-hooks"
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import { tell } from "@/lib/tell"

import type { Bot } from "@/components/bots"
import { ChatLog, TodoPill } from "@/components/chat-log"
import { Composer, EdgeNote, SendChoice } from "@/components/composer"
import { PromptDock, type PromptAnswer } from "@/components/prompt-dock"
import { PickMenu } from "@/components/pick-menu"
import { MessageActions, PlusSheet } from "@/components/sheets"
import { Take } from "@/chat-next/take"
import { HostSaid, readDictation, speak } from "@/chat-next/api"
import { stage, type Staged } from "@/chat-next/attach"
import { ChatDriver, type ChatSnapshot } from "@/chat-next/driver"
import { pickToken, withPick } from "@/chat-next/pick-token"
import { db } from "@/lib/db"
import type { Mention } from "@/lib/mention-marker"
import { usePicks } from "@/screens/use-picks"
import { XIcon, FileIcon } from "lucide-react"
import { useOnline } from "@/lib/online"

export interface ChatPlace {
  /** The bot as the header draws it: busy while it works. */
  bot: Bot
  log: ReactNode
  dock: ReactNode
  /** A sheet over the whole screen: the + button's, or a held message's. */
  sheet: ReactNode
}

/** A bot's chat, for the hub to draw. Keyed by the bot, so switching bots starts afresh. */
export function useChatPlace(bot: Bot): ChatPlace {
  const profile = useLiveQuery(() => db.profiles.get(bot.id), [bot.id])
  const server = profile?.baseUrl
  const key = profile?.apiKey
  const driver = useMemo(
    () =>
      server !== undefined && key !== undefined
        ? new ChatDriver(bot.id, { server, key })
        : undefined,
    [bot.id, server, key],
  )
  useEffect(() => {
    if (!driver) return
    void driver.open()
    return () => driver.close()
  }, [driver])
  const snap = useSyncExternalStore(driver?.subscribe ?? noSubscribe, driver?.get ?? noSnapshot)
  const online = useOnline()
  const [text, setText] = useState("")
  /** The prompt you chose to answer in your own words: the composer comes back for it. */
  const [ownFor, setOwnFor] = useState<string>()
  /** While the bot works: Right now rather than Next. */
  const [steer, setSteer] = useState(false)
  const [plus, setPlus] = useState(false)
  /** Files picked for the next message. */
  const [staged, setStaged] = useState<Staged[]>([])
  /** The threads and bots picked from the @ menu: the message names those still in its words. */
  const [mentions, setMentions] = useState<Mention[]>([])
  /** The reply held for its actions. */
  const [held, setHeld] = useState<string>()
  /** The mic: listening while you talk, hearing while the host writes it down. */
  const [mic, setMic] = useState<"listening" | "hearing">()
  const take = useRef<Take>(undefined)
  const voice = useRef<HTMLAudioElement>(undefined)
  useEffect(
    () => () => {
      void take.current?.cancel()
      voice.current?.pause()
    },
    [],
  )
  const token = pickToken(text)
  const picks = usePicks(
    bot.id,
    server !== undefined && key !== undefined ? { server, key } : undefined,
    token,
    driver?.session_,
  )
  // What was typed, picked or held belongs to the bot it was for: switching bots starts clean.
  const [forBot, setForBot] = useState(bot.id)
  if (forBot !== bot.id) {
    setForBot(bot.id)
    setText("")
    setOwnFor(undefined)
    setSteer(false)
    setPlus(false)
    setStaged([])
    setMentions([])
    setHeld(undefined)
  }

  const away = !online || bot.presence === "offline" || Boolean(snap?.away)
  const busy = Boolean(snap?.busy)
  const shown: Bot = busy ? { ...bot, presence: "busy" } : bot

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
    const { staged: next, refusals } = stage(staged, picked)
    setStaged(next)
    for (const refusal of refusals) tell(refusal)
  }

  const send = (words: string) => {
    if (!driver || (!words.trim() && !staged.length)) return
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
      setStaged([])
      return void driver.send(words, { files, mentions: named })
    }
    if (staged.length) {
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

  const files = staged.length ? (
    <ul aria-label="Files in your message" className="flex flex-wrap gap-1.5">
      {staged.map(({ id, file }) => (
        <li
          key={id}
          className="inline-flex h-9 max-w-[220px] items-center gap-1.5 rounded-full bg-muted pr-1 pl-3 text-xs font-medium"
        >
          <FileIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="truncate">{file.name}</span>
          <button
            type="button"
            aria-label={`Take ${file.name} out`}
            onClick={() => setStaged(staged.filter((one) => one.id !== id))}
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-full hover:bg-accent"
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

  const connection = server !== undefined && key !== undefined ? { server, key } : undefined
  const sayFailure = (error: unknown, fallback: string) =>
    tell(error instanceof HostSaid ? error.message : fallback)

  const talk = async () => {
    if (!connection) return
    if (mic === "listening" && take.current) {
      const current = take.current
      take.current = undefined
      setMic("hearing")
      try {
        const words = await current.finish()
        if (words) setText((typed) => (typed.trim() ? `${typed.trimEnd()} ${words}` : words))
        else tell("Nothing was heard. Try again.")
      } catch (error) {
        sayFailure(error, `${bot.name} couldn’t hear that. Try again.`)
      } finally {
        setMic(undefined)
      }
      return
    }
    if (mic) return
    const can = await readDictation(connection).catch(() => undefined)
    if (!can?.ready) {
      tell(can?.reason ?? `${bot.name}’s host can’t turn speech into words yet.`)
      return
    }
    const next = new Take(connection, can.waitMs)
    try {
      await next.start()
    } catch {
      tell("Couldn’t use your microphone")
      return
    }
    take.current = next
    setMic("listening")
    tell("Listening")
  }

  const readAloud = async (words: string) => {
    if (!connection) return
    tell("Reading it aloud")
    try {
      const sound = await speak(connection, words)
      voice.current?.pause()
      const audio = new Audio(URL.createObjectURL(sound))
      audio.onended = () => URL.revokeObjectURL(audio.src)
      voice.current = audio
      await audio.play()
    } catch (error) {
      sayFailure(error, `${bot.name} couldn’t read that aloud.`)
    }
  }

  const note = !online ? (
    <EdgeNote>You’re offline</EdgeNote>
  ) : mic === "hearing" ? (
    <EdgeNote>Writing down what you said…</EdgeNote>
  ) : away ? (
    <EdgeNote>{bot.name} is offline</EdgeNote>
  ) : busy && text.trim() && !own ? (
    <SendChoice botName={bot.name} now={steer} onChange={setSteer} />
  ) : null
  const todos = !own && !note && snap?.todos?.items.length ? <TodoPill todos={snap.todos} /> : null
  const edge =
    files || note || todos ? (
      <>
        {files}
        {note}
        {todos}
      </>
    ) : null

  return {
    bot: shown,
    log:
      !driver || !snap || snap.thread.status === "loading" ? null : (
        <ChatLog
          key={bot.id}
          bot={shown}
          snap={snap}
          onStart={send}
          onOlder={() => void driver.readOlder()}
          onRetry={(request) => void driver.retry(request)}
          onResend={(row) =>
            void driver.send(row.row.text, {
              resend: row.row,
              files: row.row.attachments.flatMap((one) =>
                one.blob
                  ? [{ id: one.id, file: new File([one.blob], one.name, { type: one.type }) }]
                  : [],
              ),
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
          onHoldReply={setHeld}
          onRemoveQueued={(id) =>
            void driver.removeQueued(id).then((took) => {
              if (!took) tell("Couldn’t remove that message. Try again.")
            })
          }
        />
      ),
    dock:
      waiting && !own ? (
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
          onChange={setText}
          onSend={() => send(text)}
          onStop={() => void stop()}
          busy={busy && !own}
          steer={steer}
          onPlus={() => setPlus(true)}
          onTalk={() => void talk()}
          listening={mic === "listening"}
          placeholder={own ? `Answer ${bot.name} in your own words` : undefined}
          edge={edge}
          menu={menu}
          ready={staged.length > 0}
        />
      ),
    sheet: held ? (
      <MessageActions
        quote={held}
        onClose={() => setHeld(undefined)}
        onCopy={() => {
          setHeld(undefined)
          navigator.clipboard.writeText(held).then(
            () => tell("Copied"),
            () => tell("Couldn’t copy that"),
          )
        }}
        onSpeak={() => {
          setHeld(undefined)
          void readAloud(held)
        }}
      />
    ) : plus ? (
      <PlusSheet
        botName={bot.name}
        onClose={() => setPlus(false)}
        onFiles={addFiles}
        onKey={(sign) => {
          setPlus(false)
          setText(text && !/\s$/.test(text) ? `${text} ${sign}` : `${text}${sign}`)
        }}
      />
    ) : null,
  }
}

const noSubscribe = () => () => {}
const noSnapshot = (): ChatSnapshot | undefined => undefined
