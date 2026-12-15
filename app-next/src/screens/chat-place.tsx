/**
 * Chat with a real bot: the log Detail 2 draws (your bubbles, the work line, the bot's words, a card
 * for each helper), the status line with its rotating word while it works, and the composer that
 * sends, and stops while it works. The hub draws the log in its middle and the composer in its dock,
 * so this hands back both.
 */
import { useLiveQuery } from "dexie-react-hooks"
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import { toast } from "sonner"

import type { Bot } from "@/components/bots"
import { ChatLog, TodoPill } from "@/components/chat-log"
import { Composer, EdgeNote, SendChoice } from "@/components/composer"
import { PromptDock, type PromptAnswer } from "@/components/prompt-dock"
import { PickMenu } from "@/components/pick-menu"
import { MessageActions, SheetFrame, PlusSheet } from "@/components/sheets"
import { Take } from "@/chat-next/take"
import { BotCoin } from "@/components/bot-coin"
import { ModelChooser, ModelPill } from "@/components/model-picker"
import { useDevice } from "@/components/responsive"
import { HostSaid, readDictation, readModels, speak, type ModelMenu } from "@/chat-next/api"
import { loadCatalog, type Catalog } from "@/lib/model-catalog"
import type { ModelChoice } from "@/lib/db"
import { stage, type Staged } from "@/chat-next/attach"
import { ChatDriver, type ChatSnapshot } from "@/chat-next/driver"
import { pickToken, withPick } from "@/chat-next/pick-token"
import { db } from "@/lib/db"
import type { Mention } from "@/lib/mention-marker"
import { usePicks } from "@/screens/use-picks"
import { XIcon, FileIcon } from "lucide-react"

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
  const phone = useDevice() === "phone"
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
  const [modelOpen, setModelOpen] = useState(false)
  /** The host's model options: undefined while read, null when they couldn't be. */
  const [models, setModels] = useState<ModelMenu | null>()
  const [catalog, setCatalog] = useState<Catalog>()
  useEffect(() => {
    if (server === undefined || key === undefined) return
    const stop = new AbortController()
    setModels(undefined)
    readModels({ server, key }, { signal: stop.signal }).then(
      (read) => !stop.signal.aborted && setModels(read),
      () => !stop.signal.aborted && setModels(null),
    )
    return () => stop.abort()
  }, [server, key])
  useEffect(() => {
    if (modelOpen && !catalog) void loadCatalog().then(setCatalog)
  }, [modelOpen, catalog])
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
    setModelOpen(false)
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
    if (!taken) toast(`${bot.name} didn’t take that answer. Try again.`)
  }

  const addFiles = (picked: File[]) => {
    setPlus(false)
    const { staged: next, refusals } = stage(staged, picked)
    setStaged(next)
    for (const refusal of refusals) toast(refusal)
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
          else toast(`${bot.name} didn’t take that answer. Try again.`)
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
      return void toast(`Files go with your next message, once ${bot.name} finishes.`)
    }
    const now = steer
    setSteer(false)
    void driver.queue(words, { steer: now, mentions: named }).then((how) => {
      if (how === "steered") toast(`${bot.name} heard you and carries on`)
      if (how === "refused") {
        setText((typed) => typed || words)
        toast(`${bot.name} couldn’t hold that message. Send it once it finishes.`)
      }
    })
  }
  const stop = async () => {
    if (!driver) return
    if (await driver.stop()) toast("Stopped. Your next message starts fresh.")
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
    toast(error instanceof HostSaid ? error.message : fallback)

  const talk = async () => {
    if (!connection) return
    if (mic === "listening" && take.current) {
      const current = take.current
      take.current = undefined
      setMic("hearing")
      try {
        const words = await current.finish()
        if (words) setText((typed) => (typed.trim() ? `${typed.trimEnd()} ${words}` : words))
        else toast("Nothing was heard. Try again.")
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
      toast(can?.reason ?? `${bot.name}’s host can’t turn speech into words yet.`)
      return
    }
    const next = new Take(connection)
    try {
      await next.start()
    } catch {
      toast("Couldn’t use your microphone")
      return
    }
    take.current = next
    setMic("listening")
    toast("Listening")
  }

  const readAloud = async (words: string) => {
    if (!connection) return
    toast("Reading it aloud")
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

  const choose = (pick: ModelChoice | undefined) => {
    setModelOpen(false)
    if (!driver) return
    void driver.choose(pick)
    toast(pick ? `This chat now uses ${pick.model}` : `Back to ${bot.name}’s own model`)
  }
  const refreshModels = () => {
    if (server === undefined || key === undefined) return
    setModels(undefined)
    readModels({ server, key }, { refresh: true }).then(
      (read) => {
        setModels(read)
        toast(`Asked ${bot.name} for its models again`)
      },
      () => setModels(null),
    )
  }
  const chooser = (
    <ModelChooser
      botName={bot.name}
      face={<BotCoin face={bot.face} label={bot.name} size={32} still />}
      menu={models}
      catalog={catalog}
      recent={profile?.recentModels ?? []}
      chosen={snap?.pick}
      onPick={choose}
      onRefresh={refreshModels}
      onClose={() => setModelOpen(false)}
    />
  )

  const note = !online ? (
    <EdgeNote>You’re offline</EdgeNote>
  ) : mic === "hearing" ? (
    <EdgeNote>Writing down what you said…</EdgeNote>
  ) : away ? (
    <EdgeNote>{bot.name} is offline</EdgeNote>
  ) : busy && text.trim() && !own ? (
    <SendChoice botName={bot.name} now={steer} onChange={setSteer} />
  ) : null
  const running = snap?.pick?.model ?? models?.model ?? profile?.hostModel?.model
  const pill =
    !own && !note ? (
      <div className="relative flex flex-col gap-2">
        {snap?.todos?.items.length ? <TodoPill todos={snap.todos} /> : null}
        <ModelPill model={running} open={modelOpen} onClick={() => setModelOpen(!modelOpen)} />
        {modelOpen && !phone && (
          <>
            <div aria-hidden className="fixed inset-0 z-20" onClick={() => setModelOpen(false)} />
            <section
              role="dialog"
              aria-label="Choose a model"
              className="absolute bottom-[52px] left-0 z-21 flex h-[560px] max-h-[70dvh] w-[420px] max-w-[calc(100vw-2rem)] flex-col rounded-3xl bg-popover px-2.5 pt-1.5 pb-2.5 shadow-xl ring-1 ring-black/5"
            >
              {chooser}
            </section>
          </>
        )}
      </div>
    ) : null
  const edge =
    menu || files || note || pill ? (
      <>
        {menu}
        {files}
        {note}
        {pill}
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
              toast(
                took
                  ? `${bot.name} heard you and carries on`
                  : "Couldn’t send that now. It stays next.",
              )
            })
          }
          onHoldReply={setHeld}
          onRemoveQueued={(id) =>
            void driver.removeQueued(id).then((took) => {
              if (!took) toast("Couldn’t remove that message. Try again.")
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
            () => toast("Copied"),
            () => toast("Couldn’t copy that"),
          )
        }}
        onSpeak={() => {
          setHeld(undefined)
          void readAloud(held)
        }}
      />
    ) : modelOpen && phone ? (
      <SheetFrame
        label="Choose a model"
        onClose={() => setModelOpen(false)}
        className="h-[min(700px,88dvh)] gap-2 px-3 pt-2.5 pb-5"
      >
        <span aria-hidden className="mx-auto h-[5px] w-10 shrink-0 rounded-full bg-border" />
        {chooser}
      </SheetFrame>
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

function useOnline() {
  return useSyncExternalStore(
    (listener) => {
      window.addEventListener("online", listener)
      window.addEventListener("offline", listener)
      return () => {
        window.removeEventListener("online", listener)
        window.removeEventListener("offline", listener)
      }
    },
    () => navigator.onLine,
  )
}
