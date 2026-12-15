import { useEffect, useState } from "react"
import { tell } from "@/lib/tell"

import { updateProfile, type Profile } from "@/lib/db"
import {
  checkHealth,
  isDefaultProfile,
  type HermesConfig,
  profileBaseUrl,
  profileSlugOf,
  renameHostProfile,
} from "@/lib/hermes"
import { hostOriginUrl, serverRoot } from "@/lib/host-url"
import { adoptRegistryBot } from "@/lib/registry"

/** How long a host gets to answer before its bot reads as offline. */
const HEALTH_TIMEOUT_MS = 6000

/** The host a bot runs on, as people know it: its address's host name. */
export function hostLabel(baseUrl: string) {
  try {
    return new URL(hostOriginUrl(baseUrl)).hostname
  } catch {
    return baseUrl
  }
}

/**
 * Whether each bot's host answers: undefined while it's being asked, then true or false. Each host
 * is asked once per list, through its first bot's address and key, however many profiles it has.
 */
export function useHostAnswers(bots: Profile[]) {
  const asks = new Map<string, HermesConfig>()
  for (const bot of bots) {
    const host = hostOriginUrl(bot.baseUrl)
    if (!asks.has(host)) asks.set(host, { baseUrl: bot.baseUrl, apiKey: bot.apiKey })
  }
  // The list's identity changes on every read; the hosts, addresses and keys are what is asked.
  const key = JSON.stringify([...asks])
  const [answers, setAnswers] = useState<{ key: string; byHost: Record<string, boolean> }>()
  useEffect(() => {
    const controller = new AbortController()
    const settle = (host: string, ok: boolean) => {
      if (controller.signal.aborted) return
      setAnswers((a) => ({ key, byHost: { ...(a?.key === key ? a.byHost : {}), [host]: ok } }))
    }
    for (const [host, config] of JSON.parse(key) as [string, HermesConfig][]) {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(HEALTH_TIMEOUT_MS)])
      checkHealth(config, signal).then(
        () => settle(host, true),
        () => settle(host, false),
      )
    }
    return () => controller.abort()
  }, [key])
  // Answers from an earlier list are dropped, so a bot never shows its old host's answer.
  const byHost = answers?.key === key ? answers.byHost : {}
  return Object.fromEntries(
    bots.map((bot) => [bot.id, byHost[hostOriginUrl(bot.baseUrl)]]),
  ) as Record<string, boolean | undefined>
}

/**
 * Renames a bot on its host, which owns the name: `default` keeps its slug and takes a display
 * name; any other profile is renamed, so its address moves and its registry record follows.
 */
export async function renameBot(profile: Profile, name: string) {
  const renamed = await renameHostProfile(profile, { name: profileSlugOf(profile), newName: name })
  if (isDefaultProfile(profile)) {
    await updateProfile(profile.id, { name: renamed.display_name || name })
    return
  }
  const baseUrl = renamed.base_url
    ? `${serverRoot(renamed.base_url)}/v1`
    : profileBaseUrl(profile.baseUrl, renamed.name)
  if (profile.hostId && renamed.bot_id && renamed.bot_id !== profile.id) {
    // The rename already happened on the host; a registry that couldn't follow is said, not hidden.
    await adoptRegistryBot(renamed.bot_id, profile.id).catch(() => {
      tell.error("Renamed. Couldn’t update your bot list.")
    })
  }
  await updateProfile(profile.id, { name: renamed.name, baseUrl, hermesProfile: renamed.name })
}
