/**
 * Settings › Dictation's Bubble section: the Bubble card wired to the phone's grants and
 * the bot picker. The four-grant walk reads the phone on every return, skips what is already
 * allowed, and asks one missing grant at a time before it starts the service.
 */
import { useLiveQuery } from "dexie-react-hooks"
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react"

import { DictationHistory } from "@/components/dictation-history"
import {
  BotBubbleSheet,
  BubbleCard,
  type BubblePickBot,
  type BubblePickHost,
} from "@/components/bubble-card"
import { Presence } from "@/components/presence"
import { hostLabel } from "@/lib/bots"
import { readBubbleSpeechLine } from "@/lib/bubble"
import { LocalModelSheet } from "@/components/local-model-sheet"
import { liveLocalModelBridge, type LocalModelBridge } from "@/lib/local-model-bridge"
import { chosenModelId, cleanupName, localModel } from "@/lib/local-model"
import { useLocalModels } from "@/lib/use-local-models"
import { useSmartCleanupShown } from "@/lib/use-developer-settings"
import { liveBubbleBridge, type BubbleBridge } from "@/lib/bubble-bridge"
import { hasBubbleHost } from "@/lib/bubble-config"
import { firstMissing, type BubbleGrant, type BubbleState } from "@/lib/bubble-setup"
import { db, type Profile } from "@/lib/db"
import { getBubbleProfile } from "@/lib/device-settings"
import { faceOf } from "@/lib/face"
import { tell } from "@/lib/tell"

/** What the phone said when it would not start, in the words the setup showed why for. */
const REFUSED: Record<BubbleGrant, string> = {
  microphone: "Allow the microphone first.",
  overlay: "Without drawing over other apps there is no Bubble to tap.",
  accessibility: "Without the accessibility service the Bubble cannot type, so there is no Bubble.",
  battery: "Allow the Bubble to run in the background.",
}

/** What each bot hears with, read from its host only when the picker opens. */
function useSpeechLines(bots: Profile[], on: boolean) {
  const [lines, setLines] = useState<Record<string, string>>({})
  const key = bots.map((bot) => `${bot.id}\n${bot.baseUrl}\n${bot.apiKey}`).join("\u0000")
  const readAll = useEffectEvent(() =>
    Promise.all(bots.map(async (bot) => [bot.id, await readBubbleSpeechLine(bot)] as const)),
  )
  useEffect(() => {
    if (!on || !key) return
    let live = true
    void readAll().then((found) => {
      if (live) setLines(Object.fromEntries(found))
    })
    return () => {
      live = false
    }
  }, [on, key])
  return lines
}

function pickHosts(bots: Profile[], lines: Record<string, string>): BubblePickHost[] {
  const byHost = new Map<string, BubblePickBot[]>()
  const sorted = [...bots].sort((a, b) => a.name.localeCompare(b.name))
  for (const bot of sorted) {
    const host = hostLabel(bot.baseUrl)
    const list = byHost.get(host) ?? []
    list.push({
      id: bot.id,
      name: bot.name,
      face: faceOf(bot.face, bot.id),
      speech: lines[bot.id] ?? "Checking…",
    })
    byHost.set(host, list)
  }
  return [...byHost].map(([name, list]) => ({ name, bots: list }))
}

export function DictationSection({
  bridge = liveBubbleBridge,
  modelBridge = liveLocalModelBridge,
}: {
  bridge?: BubbleBridge
  modelBridge?: LocalModelBridge
} = {}) {
  if (!bridge.available()) return null
  return (
    <div className="flex flex-col gap-5">
      <BubbleSettings bridge={bridge} modelBridge={modelBridge} />
      <DictationHistory />
    </div>
  )
}

export function BubbleSettings({
  bridge = liveBubbleBridge,
  modelBridge = liveLocalModelBridge,
}: {
  bridge?: BubbleBridge
  modelBridge?: LocalModelBridge
}) {
  const [state, setState] = useState<BubbleState>()
  const [asking, setAsking] = useState<BubbleGrant | null>(null)
  const [waiting, setWaiting] = useState<BubbleGrant | null>(null)
  const [busy, setBusy] = useState(false)
  const checking = useRef(false)
  const [picking, setPicking] = useState(false)
  const models = useLocalModels(modelBridge)
  const smartOn = useSmartCleanupShown() === true
  const profiles = useLiveQuery(() => db.profiles.toArray(), [])
  const bubbleBot = useLiveQuery(getBubbleProfile, [])
  const bots = (profiles ?? []).filter((bot) => !bot.disabled && hasBubbleHost(bot))
  const lines = useSpeechLines(bots, picking)
  const available = bridge.available()

  const refresh = useCallback(async () => {
    const next = await bridge.state()
    setState(next)
    return next
  }, [bridge])

  useEffect(() => {
    if (!available) return
    let live = true
    void bridge.state().then((next) => {
      if (live) setState(next)
    })
    return () => {
      live = false
    }
  }, [available, bridge])

  const start = useCallback(
    async (finishedStep: boolean) => {
      setBusy(true)
      const ended = await bridge.enable()
      if (ended.started) {
        tell(finishedStep ? "Bubble is on. Open any app and start typing." : "Bubble is on")
      } else {
        const why = REFUSED[ended.reason as BubbleGrant]
        tell.error(why ?? "The Bubble couldn’t start.")
      }
      await refresh()
      setBusy(false)
    },
    [bridge, refresh],
  )

  /** After one grant is given: ask the next missing one, or start the Bubble when none is left. */
  const advance = useCallback(
    async (now: BubbleState, finishedStep: boolean) => {
      const missing = firstMissing(now)
      if (missing) {
        setAsking(missing)
        setBusy(false)
        return
      }
      setAsking(null)
      await start(finishedStep)
    },
    [start],
  )

  // Coming back from one of the phone's screens is the only moment its grant can be read as given.
  // A resume and a tab shown again can both fire for one return, hence the synchronous guard.
  const returned = useEffectEvent(async () => {
    if (!waiting || checking.current) return
    checking.current = true
    try {
      const now = await refresh()
      const asked = waiting
      setWaiting(null)
      if (!now) {
        setBusy(false)
        return
      }
      if (now[asked]) await advance(now, true)
      else {
        setBusy(false)
        tell.error(REFUSED[asked])
      }
    } finally {
      checking.current = false
    }
  })
  useEffect(() => {
    if (!waiting) return
    return bridge.onReturn(() => void returned())
  }, [waiting, bridge])

  const toggle = async (on: boolean) => {
    if (busy) return
    // The card's switch is drawn on while it walks the grants: a press there puts the walk away.
    if (asking) {
      setAsking(null)
      return
    }
    if (!on) {
      setBusy(true)
      setAsking(null)
      setWaiting(null)
      await bridge.disable()
      await refresh()
      setBusy(false)
      tell("Bubble turned off")
      return
    }
    const now = (await refresh()) ?? state
    if (!now) return
    const missing = firstMissing(now)
    if (missing) setAsking(missing)
    else await start(false)
  }

  const grant = async (asked: BubbleGrant) => {
    if (busy) return
    setBusy(true)
    if (asked === "microphone") {
      const allowed = await bridge.requestMicrophone()
      const now = await refresh()
      if (!allowed || !now?.microphone) {
        setBusy(false)
        tell.error(REFUSED.microphone)
        return
      }
      await advance(now, true)
      return
    }
    setWaiting(asked)
    const trouble =
      asked === "overlay"
        ? await bridge.openOverlay()
        : asked === "accessibility"
          ? await bridge.openAccessibility()
          : await bridge.openBattery()
    if (trouble) {
      setWaiting(null)
      setBusy(false)
      tell.error(trouble)
    }
  }

  const pick = async (picked: BubblePickBot) => {
    setPicking(false)
    if (picked.id === bubbleBot?.id) return
    await bridge.setBot(picked.id)
  }

  const local = async (on: boolean) => {
    await bridge.setLocalTranscription(on)
    await refresh()
  }

  if (!available || !state) return null
  const bot = bubbleBot
    ? { name: bubbleBot.name, face: faceOf(bubbleBot.face, bubbleBot.id) }
    : undefined
  const selectedModel = chosenModelId(models.state)
  const modelName = (selectedModel && localModel(selectedModel)?.title) || "Not selected"
  const chosenCleanupName = cleanupName(models.state, smartOn)
  return (
    <>
      <BubbleCard
        state={state}
        bot={bot}
        modelName={modelName}
        cleanupName={chosenCleanupName}
        smartCleanup={smartOn}
        asking={asking}
        busy={busy}
        onToggle={(on) => void toggle(on)}
        onLocalTranscription={(on) => void local(on)}
        onPickModel={() => models.setPicking(true)}
        onPickCleanup={() => models.setPicking(true)}
        onGrant={(one) => void grant(one)}
        onNotNow={() => {
          setAsking(null)
          tell("Bubble stays off")
        }}
        onPickBot={() => setPicking(true)}
      />
      <Presence>
        {picking && (
          <BotBubbleSheet
            hosts={pickHosts(bots, lines)}
            chosenId={bubbleBot?.id}
            onPick={(picked) => void pick(picked)}
            onClose={() => setPicking(false)}
          />
        )}
      </Presence>
      <Presence>
        {models.picking && (
          <LocalModelSheet
            state={models.state}
            smartCleanup={smartOn}
            busy={models.busy}
            onPick={(id) => void models.choose(id)}
            onCleanup={(mode) => void models.chooseCleanup(mode)}
            onDownload={(id) => void models.download(id)}
            onDelete={(id) => void models.remove(id)}
            onClose={() => models.setPicking(false)}
          />
        )}
      </Presence>
    </>
  )
}
