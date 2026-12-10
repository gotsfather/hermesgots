import { useEffect, useState } from "react"

import { connectionKey } from "@/lib/connection"
import { cooldown, lacksRoute } from "@/lib/cooldown"
import { db, type Profile } from "@/lib/db"
import { READ_TIMEOUT_MS } from "@/lib/freshness"
import { listAgents, type AgentRosterItem, type HermesConfig } from "@/lib/hermes"
import { noteFailure } from "@/lib/report"

const memory = new Map<string, AgentRosterItem[]>()
const inFlight = new Map<string, Promise<AgentRosterItem[]>>()
const unsupported = cooldown()

async function readStored(key: string) {
  return (await db.agents.get(key))?.agents
}

async function putIfChanged(key: string, agents: AgentRosterItem[]) {
  if (JSON.stringify(await readStored(key)) === JSON.stringify(agents)) return
  await db.agents.put({ id: key, agents })
}

async function keepAgents(key: string, agents: AgentRosterItem[]) {
  memory.set(key, agents)
  try {
    await putIfChanged(key, agents)
  } catch (error) {
    noteFailure("Saving the bot's agent roster", error)
  }
}

function readAgents(config: HermesConfig, key: string): Promise<AgentRosterItem[]> {
  const pending = inFlight.get(key)
  if (pending) return pending
  if (unsupported.cooling(key)) return Promise.resolve([])
  const request = (async () => {
    let agents: AgentRosterItem[]
    try {
      agents = await listAgents(config, AbortSignal.timeout(READ_TIMEOUT_MS))
    } catch (error) {
      if (await lacksRoute(config, error, "agent_roster")) {
        unsupported.start(key)
        return []
      }
      noteFailure("Reading the bot's agent roster", error)
      return memory.get(key) ?? (await readStored(key)) ?? []
    }
    unsupported.clear(key)
    await keepAgents(key, agents)
    return agents
  })().finally(() => inFlight.delete(key))
  inFlight.set(key, request)
  return request
}

/**
 * The reachable agents a bot's host reports (cross-host Hermes peers, A2A agents, and external
 * agents like Claude, ChatGPT or Antigravity). Answers immediately from the device cache when the
 * `@` menu opens and refreshes in the background; older plugins without `agent_roster` degrade
 * silently to an empty list.
 */
export function useBotAgents(bot: Profile | undefined, open: boolean): AgentRosterItem[] {
  const baseUrl = bot?.baseUrl ?? ""
  const apiKey = bot?.apiKey ?? ""
  const key = bot && baseUrl ? connectionKey(bot) : ""
  const [agents, setAgents] = useState<AgentRosterItem[]>(() =>
    key ? (memory.get(key) ?? []) : [],
  )

  useEffect(() => {
    if (!open || !key || !baseUrl) return
    let cancelled = false
    const cached = memory.get(key)
    if (cached) {
      setAgents(cached)
    } else {
      void readStored(key).then((stored) => {
        if (!cancelled && stored) {
          memory.set(key, stored)
          setAgents(stored)
        }
      })
    }
    void readAgents({ baseUrl, apiKey }, key).then((fresh) => {
      if (!cancelled) setAgents(fresh)
    })
    return () => {
      cancelled = true
    }
  }, [open, key, baseUrl, apiKey])

  return open && key ? agents : []
}
