/**
 * What the composer's `/` and `@` menus offer. `/` is the skills the bot's profile can run, read from
 * the Gots plugin the first time the menu opens. `@` is the bot's other chats, by their titles, and
 * the other bots on its host, which the message then names with a marker line the model reads.
 */
import { useLiveQuery } from "dexie-react-hooks"
import { BotIcon, MessageSquareIcon, SparklesIcon } from "lucide-react"
import { useEffect, useState } from "react"

import type { PickItem } from "@/components/pick-menu"
import { readSkills, type Connection, type SkillItem } from "@/chat-next/api"
import { ranked, type PickToken } from "@/chat-next/pick-token"
import { NEW_CHAT_TITLE } from "@/lib/chats"
import { db } from "@/lib/db"
import type { Mention } from "@/lib/mention-marker"

const MOST = 8

export interface Picks {
  label: string
  items: (PickItem & { mention?: Mention })[]
  note?: string
}

export interface PicksReadout {
  /** The open menu's contents, or null while no `/` or `@` word is being typed. */
  picks: Picks | null
  /** The bot's enabled skills once read: the composer accents `/skill` words with them. */
  skillNames: string[]
}

export function usePicks(
  botId: string,
  connection: Connection | undefined,
  token: PickToken | null,
  chatSession?: string,
): PicksReadout {
  const sign = token?.sign
  const server = connection?.server
  const apiKey = connection?.key
  const key = server && apiKey ? JSON.stringify([botId, server, apiKey]) : ""
  const [skills, setSkills] = useState<{ key: string; value: SkillItem[] | "failed" }>()
  const read = skills?.key === key ? skills.value : undefined
  useEffect(() => {
    if (sign !== "/" || !server || !apiKey || read !== undefined) return
    let live = true
    const forKey = key
    readSkills({ server, key: apiKey }).then(
      (value) => {
        if (live) setSkills({ key: forKey, value })
      },
      () => {
        if (live) setSkills({ key: forKey, value: "failed" })
      },
    )
    return () => {
      live = false
    }
  }, [sign, server, apiKey, key, read])
  const active = read ?? (server && apiKey ? "reading" : undefined)

  const named = useLiveQuery(async () => {
    if (sign !== "@") return []
    const bot = await db.profiles.get(botId)
    const chats = await db.conversations.where("profileId").equals(botId).toArray()
    const bots = bot?.hostId
      ? await db.profiles
          .filter((one) => one.hostId === bot.hostId && one.id !== botId && !one.disabled)
          .toArray()
      : []
    const threads: Mention[] = chats
      .filter(
        (chat) =>
          chat.title.trim() &&
          chat.title !== NEW_CHAT_TITLE &&
          chat.hermesSessionId !== chatSession,
      )
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((chat) => ({
        name: chat.title.trim().replace(/\s+/g, " "),
        kind: "session",
        id: chat.hermesSessionId,
      }))
    const others: Mention[] = bots.flatMap((one) =>
      one.hermesProfile ? [{ name: one.name, kind: "bot" as const, id: one.hermesProfile }] : [],
    )
    return [...others, ...threads]
  }, [sign, botId, chatSession])

  const skillNames = Array.isArray(active) ? active.map((skill) => skill.name) : []
  if (!token) return { picks: null, skillNames }
  if (token.sign === "/") {
    const list = Array.isArray(active) ? active : []
    const items = ranked(
      list.map((skill) => ({ name: skill.name, sub: skill.description })),
      token.query,
    )
      .slice(0, MOST)
      .map((skill) => ({ key: `skill:${skill.name}`, ...skill, icon: SparklesIcon }))
    return {
      picks: {
        label: "Skills and commands",
        items,
        note:
          active === "failed"
            ? "Couldn’t read this bot’s skills."
            : !Array.isArray(active)
              ? "Reading this bot’s skills…"
              : list.length
                ? `No skill matches “${token.query}”`
                : "This bot has no skills yet.",
      },
      skillNames,
    }
  }
  const items = ranked(
    (named ?? []).map((mention) => ({
      name: mention.name,
      sub: mention.kind === "bot" ? "Bot" : "Thread",
      mention,
    })),
    token.query,
  )
    .slice(0, MOST)
    .map((one) => ({
      key: `${one.mention.kind}:${one.mention.id}`,
      ...one,
      icon: one.mention.kind === "bot" ? BotIcon : MessageSquareIcon,
    }))
  return {
    picks: {
      label: "Point at a thread or a bot",
      items,
      note: named?.length ? `Nothing matches “${token.query}”` : "No other threads or bots yet.",
    },
    skillNames,
  }
}
