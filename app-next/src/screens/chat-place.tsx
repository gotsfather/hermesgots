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
import { Composer, EdgeNote } from "@/components/composer"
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
  // The draft belongs to the bot it was typed for: switching bots never carries it to another.
  const [draft, setDraft] = useState({ bot: bot.id, text: "" })
  const text = draft.bot === bot.id ? draft.text : ""
  const setText = (next: string) => setDraft({ bot: bot.id, text: next })

  const away = !online || bot.presence === "offline" || Boolean(snap?.away)
  const busy = Boolean(snap?.busy)
  const shown: Bot = busy ? { ...bot, presence: "busy" } : bot

  const send = (words: string) => {
    if (!driver || busy || !words.trim()) return
    setText("")
    void driver.send(words)
  }
  const stop = async () => {
    if (!driver) return
    if (await driver.stop()) toast("Stopped. Your next message starts fresh.")
  }

  const edge = !online ? (
    <EdgeNote>You’re offline</EdgeNote>
  ) : away ? (
    <EdgeNote>{bot.name} is offline</EdgeNote>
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
        />
      ),
    dock: (
      <Composer
        botName={bot.name}
        value={text}
        onChange={setText}
        onSend={() => send(text)}
        onStop={() => void stop()}
        busy={busy}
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
