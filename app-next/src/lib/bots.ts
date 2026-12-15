import { useEffect, useState } from "react"

import { updateProfile, type Profile } from "@/lib/db"
import {
  checkHealth,
  isDefaultProfile,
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
 * is asked once per list, however many of its profiles are in it.
 */
export function useHostAnswers(bots: Profile[]) {
  const [answers, setAnswers] = useState<Record<string, boolean>>({})
  const key = bots.map((b) => `${b.id}@${b.baseUrl}`).join("|")
  useEffect(() => {
    const controller = new AbortController()
    for (const bot of bots) {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(HEALTH_TIMEOUT_MS)])
      checkHealth(bot, signal).then(
        () => !controller.signal.aborted && setAnswers((a) => ({ ...a, [bot.id]: true })),
        () => !controller.signal.aborted && setAnswers((a) => ({ ...a, [bot.id]: false })),
      )
    }
    return () => controller.abort()
    // The list's identity changes on every read; its ids and addresses are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return answers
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
    await adoptRegistryBot(renamed.bot_id, profile.id).catch(() => undefined)
  }
  await updateProfile(profile.id, { name: renamed.name, baseUrl, hermesProfile: renamed.name })
}
