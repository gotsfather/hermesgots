/**
 * Chat with a real bot: the log Detail 2 draws (your bubbles, the work line, the bot's words, a card
 * for each helper), the status line with its rotating word while it works, and the composer that
 * sends, and stops while it works. The hub draws the log in its middle and the composer in its dock,
 * so this hands back both.
 */
import { useLiveQuery } from "dexie-react-hooks"
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react"
import { toast } from "sonner"

import type { Bot } from "@/components/bots"
import { ChatLog, TodoPill } from "@/components/chat-log"
import { Composer, EdgeNote, SendChoice } from "@/components/composer"
import { PromptDock, type PromptAnswer } from "@/components/prompt-dock"
import { ChatDriver, type ChatSnapshot } from "@/chat-next/driver"
import { db } from "@/lib/db"

export interface ChatPlace {
  /** The bot as the header draws it: busy while it works. */
  bot: Bot
  log: ReactNode
  dock: ReactNode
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

  const send = (words: string) => {
    if (!driver || !words.trim()) return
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
    if (!busy) return void driver.send(words)
    const now = steer
    setSteer(false)
    void driver.queue(words, { steer: now }).then((how) => {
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

  const edge = !online ? (
    <EdgeNote>You’re offline</EdgeNote>
  ) : away ? (
    <EdgeNote>{bot.name} is offline</EdgeNote>
  ) : busy && text.trim() && !own ? (
    <SendChoice botName={bot.name} now={steer} onChange={setSteer} />
  ) : snap?.todos?.items.length ? (
    <TodoPill todos={snap.todos} />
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
          onResend={(row) => void driver.send(row.row.text, { resend: row.row })}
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
          placeholder={own ? `Answer ${bot.name} in your own words` : undefined}
          edge={edge}
        />
      ),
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
