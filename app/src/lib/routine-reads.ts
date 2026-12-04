/**
 * The routines reads door: one bot's routines, read through `cron.ts` and held with the bot it was
 * read for. It turns a failure into the refusal's own words and the plugin-missing flag, keeps one
 * answer per bot stamped with that bot and the moment it landed, and answers the read again for one
 * bot or for all of them. No screen reaches Hermes's client for a routine itself.
 *
 * A read that fails keeps the jobs the last one landed for the same bot, so a refresh that could not
 * be answered draws over what was there rather than blanking it — the behaviour the page has always
 * had. A bot re-linked to another server is a different read: its answer is held for the connection
 * it came from, and the screen asks the new host rather than drawing the old host's jobs.
 */
import { useCallback, useEffect, useRef, useState } from "react"

import { connectionKey } from "@/lib/connection"
import { refusalWords, syncCron, type CronState, type CronSync } from "@/lib/cron"
import type { Profile } from "@/lib/db"
import { noteRoutineState } from "@/lib/routine-dot"

/**
 * What a 404 from Hermes's jobs route means where the reader is: the route is not on this host at
 * all. It is the sentence a read's refusal is drawn in, and the one a card's write is refused in.
 */
export const MISSING_JOBS = "This Hermes version can't list routines yet."

/** One read of a bot's routines, held with the bot and connection it was read for. */
export interface RoutineRead {
  profileId: string
  /** The connection (`connectionKey`) the answer came from: a re-linked bot's old answer is not it. */
  connection: string
  cron?: CronState
  /** When the jobs were fetched; relative times count from it. */
  syncedAt: number
  /** The sentence a failed read is drawn in. */
  error: string | null
  /** The host has no Gots plugin at all, which is drawn as its own page rather than a refusal. */
  pluginMissing: boolean
  /** How the ledger half answered, where the jobs half did: a failed ledger keeps its jobs. */
  ledger?: CronSync["ledger"]
}

/** One bot's routines as its host answered, or the words it refused in. */
async function readRoutine(profile: Profile): Promise<RoutineRead> {
  const connection = connectionKey(profile)
  try {
    const sync = await syncCron(profile)
    // What this read just answered is what the sidebar's Routines dot wears (ADR 0199): the record
    // is the one place the screen and the row agree, and this is the screen's half of it. The jobs
    // are reported whether or not the ledger could be read.
    noteRoutineState(profile.id, sync.jobs)
    return {
      profileId: profile.id,
      connection,
      // A missing plugin has no jobs to draw — its absence is the section's whole story — while a
      // failed ledger still has the jobs its read answered, so those cards stand.
      cron: sync.ledger === "missing" ? undefined : { jobs: sync.jobs, runs: sync.runs },
      syncedAt: Date.now(),
      error: null,
      pluginMissing: sync.ledger === "missing",
      ledger: sync.ledger,
    }
  } catch (reason) {
    return {
      profileId: profile.id,
      connection,
      syncedAt: 0,
      error: refusalWords(reason, MISSING_JOBS),
      // A jobs refusal is not a missing plugin: the ledger was never the half that refused.
      pluginMissing: false,
    }
  }
}

/** The door as a screen holds it: what it has for each bot, and the way to ask again. */
export interface RoutineReads {
  /**
   * The answer held for one bot, where that bot has been read from this connection. An answer read
   * from another host after a re-link is not this bot's answer.
   */
  of(profileId: string, connection?: string): RoutineRead | undefined
  /** Ask one bot's host again; its answer lands on its own. */
  ask(profile: Profile): void
  /** Ask every bot's host again, each one landing on its own — one host never holds another. */
  askAll(profiles: readonly Profile[]): void
}

/**
 * The door, held for one screen's life. Each bot's answer is filed under its id and the connection it
 * was read from, so one bot's jobs can never stand in for another's while the next read is out, a
 * read overtaken by a later one for the same bot lands nothing, and a bot re-linked to another
 * server never draws the old host's answer.
 */
export function useRoutineReads(): RoutineReads {
  const [held, setHeld] = useState<Record<string, RoutineRead>>({})
  const latest = useRef(new Map<string, number>())
  /** The connection each bot was most recently asked at; an older one's answer is dropped. */
  const current = useRef(new Map<string, string>())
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
    const connection = connectionKey(profile)
    const key = `${profile.id}\n${connection}`
    const seq = (latest.current.get(key) ?? 0) + 1
    latest.current.set(key, seq)
    current.current.set(profile.id, connection)
    void readRoutine(profile).then((answer) => {
      if (!live.current || latest.current.get(key) !== seq) return
      if (current.current.get(answer.profileId) !== answer.connection) return
      setHeld((prev) => {
        const last = prev[answer.profileId]
        // A read that failed keeps the jobs the bot's last answer landed, and how that ledger half
        // answered, so a refresh's failure says its own line rather than the ledger's.
        const kept = answer.error !== null ? last : undefined
        return {
          ...prev,
          [answer.profileId]: {
            ...answer,
            cron: kept?.cron ?? answer.cron,
            syncedAt: kept?.syncedAt ?? answer.syncedAt,
            ledger: answer.ledger ?? kept?.ledger,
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

  const of = useCallback(
    (profileId: string, connection?: string) => {
      const answer = held[profileId]
      if (!answer) return undefined
      if (connection !== undefined && answer.connection !== connection) return undefined
      return answer
    },
    [held],
  )

  return { of, ask, askAll }
}
