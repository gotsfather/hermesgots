/**
 * What the Mac app draws at the bottom of the screen while the dictation key is held, and the take
 * behind it. The shell says when the key went down (`start`), up (`stop`) or into a chord (`cancel`);
 * this records with the same `LocalTake` the composer uses — pieces cut at pauses, heard by the Mac's
 * model as the person talks, tidied by Smart cleanup once at the end — hands the words to the shell to
 * copy and paste, and logs the take to History as a composer take that the device heard.
 *
 * Two looks, chosen in Settings: the Dune view, the mound and the words as they are heard, or a
 * compact bar with the level and the clock, like a hosted take's.
 */
import { listen } from "@tauri-apps/api/event"
import { useEffect, useEffectEvent, useRef, useState } from "react"

import { micError, NO_TAKE, type TakeResult } from "@/chat-next/take"
import { LocalTake, localTakeSetup } from "@/chat-next/local-take"
import { HoldOverlayView, type HoldPhase, type HoldTarget } from "@/components/hold-overlay-view"
import { db } from "@/lib/db"
import {
  deliverTake,
  showHoldOverlay,
  type HoldLook,
  type HoldSettings,
} from "@/lib/desktop-dictation"
import { localTakeLogBot, takeLogPlace, takeLogProfile } from "@/lib/dictation-log"
import { composerTake } from "@/lib/dictation-take"
import { postDictation } from "@/lib/dictations-host"
import { readSyncServer } from "@/lib/link-host"
import { liveLocalModelBridge } from "@/lib/local-model-bridge"
import { randomId } from "@/lib/utils"

/** A take stops by itself here, as the phone's Bubble does. */
const LONGEST_TAKE_MS = 10 * 60 * 1000
/** How long the outcome stays up before the overlay goes. */
const OUTCOME_MS = 1100
/** How long a refusal (no model, no microphone) stays up. */
const PROBLEM_MS = 2400
/** The fade out, before the window is hidden under it. */
const FADE_MS = 160

interface HoldEvent {
  action: "start" | "stop" | "cancel"
  settings: HoldSettings
  /** On a start: the app the words will be pasted into, or null for the clipboard. */
  target?: HoldTarget | null
}

/** Logs a take the Mac heard to History, where a composer take the device heard goes (ADR 0288). */
async function keepTake(result: TakeResult) {
  const log = localTakeLogBot(await db.profiles.toArray(), readSyncServer())
  const place = takeLogPlace(true, log, undefined)
  if (!log || !place) return
  const row = composerTake({
    id: randomId(),
    at: Date.now() - Math.max(0, result.ms),
    profileId: takeLogProfile(true, log, log),
    text: result.text,
    heard: result.heard,
    ms: result.ms,
    smart: result.smart,
    level: result.level,
    cleaned: result.cleaned,
    provider: result.provider,
    model: result.model,
  })
  if (row) await postDictation(place, row)
}

export function HoldOverlay({ beforeTake }: { beforeTake?: () => void }) {
  const [look, setLook] = useState<HoldLook>("dune")
  const [target, setTarget] = useState<HoldTarget | null>(null)
  const [phase, setPhase] = useState<HoldPhase>("hidden")
  const [words, setWords] = useState<string[]>([])
  const [levels, setLevels] = useState<number[]>()
  const [startedAt, setStartedAt] = useState<number>()
  const [note, setNote] = useState<string>()
  const take = useRef<LocalTake | undefined>(undefined)
  /** Set while a take is being set up, finished or shown: a new press waits for it to end. */
  const busy = useRef(false)
  const stopAsked = useRef(false)
  /** Moves on each press and each cancel, so a setup that a cancel overtook drops its take. */
  const press = useRef(0)
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const longest = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const hide = (after = 0) => {
    clearTimeout(hideTimer.current)
    hideTimer.current = setTimeout(() => {
      setPhase("hidden")
      setTimeout(() => {
        busy.current = false
        void showHoldOverlay(false).catch(() => undefined)
      }, FADE_MS)
    }, after)
  }

  const say = (words: string, after: number) => {
    setNote(words)
    setPhase("outcome")
    hide(after)
  }

  const stop = async () => {
    const current = take.current
    if (!current) {
      stopAsked.current = true
      return
    }
    clearTimeout(longest.current)
    setPhase("writing")
    let result = NO_TAKE
    try {
      result = await current.finish()
    } catch (error) {
      console.debug("[gots] finishing a held take", error)
    }
    take.current = undefined
    if (!result.text.trim()) return say("Didn’t hear anything", OUTCOME_MS)
    let pasted = false
    try {
      pasted = (await deliverTake(result.text)).pasted
    } catch (error) {
      console.debug("[gots] handing a held take over", error)
    }
    void keepTake(result).catch((error: unknown) =>
      console.debug("[gots] logging a held take", error),
    )
    say(pasted ? "Pasted" : "Copied", OUTCOME_MS)
  }

  const start = async (settings: HoldSettings) => {
    if (busy.current) return
    busy.current = true
    stopAsked.current = false
    const mine = ++press.current
    clearTimeout(hideTimer.current)
    beforeTake?.()
    setLook(settings.look)
    setWords([])
    setLevels(undefined)
    setStartedAt(Date.now())
    setPhase("listening")
    const setup = await localTakeSetup()
    if (press.current !== mine) return
    if (setup.problem) return say(setup.problem, PROBLEM_MS)
    const next = new LocalTake(liveLocalModelBridge, setLevels, setWords, setPhase)
    try {
      await next.start()
    } catch (error) {
      if (press.current !== mine) return
      return say(micError(error), PROBLEM_MS)
    }
    if (press.current !== mine) return void next.cancel()
    take.current = next
    longest.current = setTimeout(() => void stop(), LONGEST_TAKE_MS)
    if (stopAsked.current) void stop()
  }

  const cancel = async () => {
    press.current += 1
    clearTimeout(longest.current)
    const current = take.current
    take.current = undefined
    if (current) await current.cancel()
    else stopAsked.current = false
    hide()
  }

  const onAction = useEffectEvent((event: HoldEvent) => {
    if (event.action === "start") {
      // A press while the last take is still showing is dropped by `start`, so it keeps its own.
      if (!busy.current) setTarget(event.target ?? null)
      void start(event.settings)
    } else if (event.action === "stop") void stop()
    else void cancel()
  })

  useEffect(() => {
    let unlisten: (() => void) | undefined
    let live = true
    void listen<HoldEvent>("hold://action", ({ payload }) => onAction(payload)).then(
      (stopListening) => {
        if (live) unlisten = stopListening
        else stopListening()
      },
    )
    return () => {
      live = false
      unlisten?.()
    }
  }, [])

  return (
    <HoldOverlayView
      look={look}
      target={target}
      phase={phase}
      words={words}
      levels={levels}
      startedAt={startedAt}
      note={note}
    />
  )
}
