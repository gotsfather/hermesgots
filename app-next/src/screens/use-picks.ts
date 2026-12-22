/**
 * What the composer's `/` and `@` menus offer. `/` is the skills the bot's profile can run, read from
 * the Gots plugin the first time the menu opens. `@` is the other bots on its host (wearing their
 * coin), cross-host Hermes peers, external & A2A agents from the host's roster (wearing their vendor
 * mark when known), and the bot's other chats by title.
 */
import { useLiveQuery } from "dexie-react-hooks"
import { MessageSquareIcon, ServerIcon, SparklesIcon } from "lucide-react"
import { createElement, useEffect, useState, type ReactNode } from "react"

import { CoinFace } from "@/components/coin-face"
import type { PickItem } from "@/components/pick-menu"
import { ProviderMark } from "@/components/provider-marks"
import { readSkills, type Connection, type SkillItem } from "@/chat-next/api"
import { ranked, type PickToken } from "@/chat-next/pick-token"
import { NEW_CHAT_TITLE } from "@/lib/chats"
import { db } from "@/lib/db"
import { agentKindAllowed } from "@/lib/developer-settings"
import { faceOf } from "@/lib/face"
import { AGENT_ROSTER_FEATURE, readAgentRoster, type RosterAgent } from "@/lib/host-agents"
import type { Mention } from "@/lib/mention-marker"
import { pluginInfo } from "@/lib/plugin-info"
import { useOpenaiAnthropicAgentsShown } from "@/lib/use-developer-settings"

const MOST = 8

const TRANSPORT_LABELS: Record<string, string> = {
  anthropic: "Anthropic",
  openai: "OpenAI",
  a2a: "A2A",
  mcp: "MCP",
}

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

interface MentionEntry {
  mention: Mention
  sub: string
  leading?: ReactNode
  icon?: typeof ServerIcon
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
  const apiAgentsShown = useOpenaiAnthropicAgentsShown() === true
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

  const [rosterState, setRosterState] = useState<{ key: string; value: RosterAgent[] }>()
  const roster = rosterState?.key === key ? rosterState.value : undefined
  useEffect(() => {
    if (sign !== "@" || !server || !apiKey || roster !== undefined) return
    const controller = new AbortController()
    const forKey = key
    const conn = { baseUrl: server, apiKey }
    void pluginInfo(conn)
      .then((info) => {
        if (controller.signal.aborted) return []
        if (!info?.features.includes(AGENT_ROSTER_FEATURE)) return []
        return readAgentRoster(conn, controller.signal)
      })
      .then(
        (value) => {
          if (!controller.signal.aborted) setRosterState({ key: forKey, value })
        },
        () => {
          if (!controller.signal.aborted) setRosterState({ key: forKey, value: [] })
        },
      )
    return () => controller.abort()
  }, [sign, server, apiKey, key, roster])

  const localNamed = useLiveQuery(async () => {
    if (sign !== "@") return []
    const bot = await db.profiles.get(botId)
    const chats = await db.conversations.where("profileId").equals(botId).toArray()
    const bots = bot?.hostId
      ? await db.profiles
          .filter((one) => one.hostId === bot.hostId && one.id !== botId && !one.disabled)
          .toArray()
      : []
    const threads: MentionEntry[] = chats
      .filter(
        (chat) =>
          chat.title.trim() &&
          chat.title !== NEW_CHAT_TITLE &&
          chat.hermesSessionId !== chatSession,
      )
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((chat) => ({
        mention: {
          name: chat.title.trim().replace(/\s+/g, " "),
          kind: "session",
          id: chat.hermesSessionId,
        },
        sub: "Thread",
        icon: MessageSquareIcon,
      }))
    const others: MentionEntry[] = bots.flatMap((one) =>
      one.hermesProfile
        ? [
            {
              mention: { name: one.name, kind: "bot" as const, id: one.hermesProfile },
              sub: "Bot",
              leading: createElement(CoinFace, {
                coin: { name: one.name, face: faceOf(one.face, one.id) },
                size: 24,
              }),
            },
          ]
        : [],
    )
    return { others, threads }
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

  const remoteEntries: MentionEntry[] = (roster ?? [])
    .filter((agent) => agentKindAllowed(agent.transport ?? agent.kind, apiAgentsShown))
    .map((agent) => {
      if (agent.kind === "peer") {
        return {
          mention: { name: agent.name, kind: "peer", id: agent.id },
          sub: agent.host ? `${agent.host} · Hermes peer` : "Hermes peer",
          icon: ServerIcon,
        }
      }
      const transport = agent.transport ? TRANSPORT_LABELS[agent.transport] : undefined
      return {
        mention: { name: agent.name, kind: agent.kind, id: agent.id },
        sub:
          agent.kind === "a2a"
            ? agent.host
              ? `A2A · ${agent.host}`
              : "A2A"
            : transport
              ? `External · ${transport}`
              : "External",
        leading: createElement(ProviderMark, {
          slug: agent.transport,
          name: agent.name,
          className: "size-4.5",
        }),
      }
    })

  const allEntries: MentionEntry[] = [
    ...(localNamed && !Array.isArray(localNamed) ? localNamed.others : []),
    ...remoteEntries,
    ...(localNamed && !Array.isArray(localNamed) ? localNamed.threads : []),
  ]

  const items = ranked(
    allEntries.map((entry) => ({
      name: entry.mention.name,
      sub: entry.sub,
      mention: entry.mention,
      leading: entry.leading,
      icon: entry.icon,
    })),
    token.query,
  )
    .slice(0, MOST)
    .map((one) => ({
      key: `${one.mention.kind}:${one.mention.id}`,
      ...one,
    }))
  return {
    picks: {
      label: "Mention a bot, agent or thread",
      items,
      note: allEntries.length ? `Nothing matches “${token.query}”` : "No other threads or agents yet.",
    },
    skillNames,
  }
}
