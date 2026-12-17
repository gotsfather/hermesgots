/**
 * Settings › Dictation › History: what each bot's host holds as Dictations, newest first. The app has
 * no mirror of the log yet, so the page reads every enabled bot's host once it opens; a host that
 * does not answer is skipped rather than stopping the rest.
 */
import { useLiveQuery } from "dexie-react-hooks"
import { useEffect, useEffectEvent, useState } from "react"

import { hasBubbleHost } from "@/lib/bubble-config"
import { db, type Profile } from "@/lib/db"
import type { HostDictation } from "@/lib/dictation-take"
import { listDictations } from "@/lib/dictations-host"

interface Row {
  bot: Profile
  row: HostDictation
}

function wordsLabel(words: number) {
  return `${words} ${words === 1 ? "word" : "words"}`
}

export function DictationHistory() {
  const profiles = useLiveQuery(() => db.profiles.toArray(), [])
  const [rows, setRows] = useState<Row[]>()
  const bots = (profiles ?? []).filter((bot) => !bot.disabled && hasBubbleHost(bot))
  const key = bots.map((bot) => `${bot.id}\n${bot.baseUrl}\n${bot.apiKey}`).join("\u0000")
  const load = useEffectEvent(async () => {
    const lists = await Promise.all(
      bots.map(async (bot) => {
        try {
          const found = await listDictations({ baseUrl: bot.baseUrl, apiKey: bot.apiKey })
          return found.map((row) => ({ bot, row }))
        } catch {
          return []
        }
      }),
    )
    setRows(
      lists
        .flat()
        .sort((a, b) => (b.row.seenAt || b.row.at) - (a.row.seenAt || a.row.at)),
    )
  })
  useEffect(() => {
    void load()
  }, [key])

  if (rows === undefined) return null
  if (!rows.length)
    return <p className="px-5 py-6 text-sm text-muted-foreground">No dictations yet.</p>
  return (
    <div className="flex flex-col divide-y divide-border overflow-hidden rounded-[20px] bg-card ring-1 ring-border">
      {rows.map(({ bot, row }) => (
        <div key={row.id} className="flex flex-col gap-1 px-4 py-3">
          <span className="text-base whitespace-pre-wrap">{row.text}</span>
          <span className="text-[13px] text-muted-foreground">
            {[bot.name, wordsLabel(row.words)].filter(Boolean).join(" · ")}
          </span>
        </div>
      ))}
    </div>
  )
}
