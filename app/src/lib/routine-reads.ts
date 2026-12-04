/**
 * The routines reads door: one bot's routines, read through `cron.ts` and held with the bot it was
 * read for. It turns a failure into the refusal's own words and the plugin-missing flag, keeps one
 * answer per bot stamped with that bot and the moment it landed, and answers the read again for one
 * bot or for all of them. No screen reaches Hermes's client for a routine itself.
 *
 * A read that fails keeps the jobs the last one landed for the same bot, so a refresh that could not
 * be answered draws over what was there rather than blanking it — the behaviour the page has always
 * had.
 */
import { useCallback, useEffect, useRef, useState } from "react"

import { PluginMissingError, refusalWords, syncCron, type CronState } from "@/lib/cron"
import type { Profile } from "@/lib/db"
import { noteRoutineState } from "@/lib/routine-dot"

/**
 * What a 404 from Hermes's jobs route means where the reader is: the route is not on this host at
 * all. It is the sentence a read's refusal is drawn in, and the one a card's write is refused in.
 */
export const MISSING_JOBS = "This Hermes version can't list routines yet."

/** One read of a bot's routines, held with the bot it was read for. */
export interface RoutineRead {
  profileId: string
  cron?: CronState
  /** When the jobs were fetched; relative times count from it. */
  syncedAt: number
  /** The sentence a failed read is drawn in. */
  error: string | null
  /** The host has no Gots plugin at all, which is drawn as its own page rather than a refusal. */
  pluginMissing: boolean
}

/** One bot's routines as its host answered, or the words it refused in. */
async function readRoutine(profile: Profile): Promise<RoutineRead> {
  try {
    const cron = await syncCron(profile)
    // What this read just answered is what the sidebar's Routines dot wears (ADR 0199): the record
    // is the one place the screen and the row agree, and this is the screen's half of it.
    noteRoutineState(profile.id, cron.jobs)
    return {
      profileId: profile.id,
      cron,
      syncedAt: Date.now(),
      error: null,
      pluginMissing: false,
    }
  } catch (reason) {
    return {
      profileId: profile.id,
      syncedAt: 0,
      error: refusalWords(reason, MISSING_JOBS),
      pluginMissing: reason instanceof PluginMissingError,
    }
  }
}

/** The door as a screen holds it: what it has for each bot, and the way to ask again. */
export interface RoutineReads {
  /** The answer held for one bot, where that bot has been read. */
  of(profileId: string): RoutineRead | undefined
  /** Ask one bot's host again; its answer lands on its own. */
  ask(profile: Profile): void
  /** Ask every bot's host again, each one landing on its own — one host never holds another. */
  askAll(profiles: readonly Profile[]): void
}

/**
 * The door, held for one screen's life. Each bot's answer is filed under its id, so one bot's jobs
 * can never stand in for another's while the next read is out, and a read overtaken by a later one
 * for the same bot lands nothing.
 */
export function useRoutineReads(): RoutineReads {
  const [held, setHeld] = useState<Record<string, RoutineRead>>({})
  const latest = useRef(new Map<string, number>())
  const live = useRef(true)

  useEffect(() => {
    // StrictMode mounts, cleans up and mounts again: the door is live whenever its effect is, not
    // only until the first cleanup, or every answer a dev-mode remount asked for lands nowhere and
    // the screen says it is loading for good.
    live.current = true
    return () => {
      live.current = false
    }
  }, [])

  const ask = useCallback((profile: Profile) => {
    const seq = (latest.current.get(profile.id) ?? 0) + 1
    latest.current.set(profile.id, seq)
    void readRoutine(profile).then((answer) => {
      if (!live.current || latest.current.get(profile.id) !== seq) return
      setHeld((prev) => {
        const last = prev[answer.profileId]
        // A read that failed keeps the jobs the bot's last answer landed.
        const kept = answer.error !== null ? last : undefined
        return {
          ...prev,
          [answer.profileId]: {
            ...answer,
            cron: kept?.cron ?? answer.cron,
            syncedAt: kept?.syncedAt ?? answer.syncedAt,
          },
        }
      })
    })
  }, [])

  const askAll = useCallback(
    (profiles: readonly Profile[]) => {
      for (const profile of profiles) ask(profile)
    },
    [ask],
  )

  const of = useCallback((profileId: string) => held[profileId], [held])

  return { of, ask, askAll }
}
