/**
 * Settings › Dictation in the Mac app: the Hold to dictate card wired to the shell, the model sheet
 * and the Bot sheet the phone uses, and the Key sheet that records a shortcut. macOS's permissions are read again
 * whenever the window comes back to the front, which is when one can have been given in System
 * Settings.
 */
import { useLiveQuery } from "dexie-react-hooks"
import { useCallback, useEffect, useState } from "react"

import { BotBubbleSheet } from "@/components/bubble-card"
import { pickHosts, useSpeechLines } from "@/components/bubble-pick"
import { HoldCard, HoldKeyRecorder } from "@/components/hold-card"
import { LocalModelSheet } from "@/components/local-model-sheet"
import { Presence } from "@/components/presence"
import { hasBubbleHost } from "@/lib/bubble-config"
import {
  DEFAULT_HOLD,
  holdLocal,
  liveHoldBridge,
  type DesktopAvailability,
  type HoldBridge,
  type HoldPermission,
  type HoldPermissions,
  type HoldSettings,
} from "@/lib/desktop-dictation"
import { chosenModelId, cleanupRowValue, modelRowValue } from "@/lib/local-model"
import { liveLocalModelBridge, type LocalModelBridge } from "@/lib/local-model-bridge"
import { getBubbleProfile, setBubbleProfile } from "@/lib/device-settings"
import { tell } from "@/lib/tell"
import { useLocalModels } from "@/lib/use-local-models"
import { readAIDictationSetup, rememberAIDictationSetup } from "@/lib/ai-dictation-setup"
import { useSmartCleanupShown } from "@/lib/use-developer-settings"
import { useAllProfiles } from "@/lib/shared-records"

import { NativeAIDictationGuide } from "@/components/ai-dictation-setup"
import { enableReadyAI, useAIDictationGuide } from "@/lib/use-ai-dictation-guide"

/** How often a missing permission is read again while the card shows. */
const PERMISSIONS_POLL_MS = 2000

export function HoldSettingsCard({
  bridge = liveHoldBridge,
  modelBridge = liveLocalModelBridge,
}: {
  bridge?: HoldBridge
  modelBridge?: LocalModelBridge
}) {
  const [settings, setSettings] = useState<HoldSettings>()
  const [permissions, setPermissions] = useState<HoldPermissions>()
  const [availability, setAvailability] = useState<DesktopAvailability>()
  const [recordingKey, setRecordingKey] = useState(false)
  const recording = useCallback(
    (on: boolean) =>
      void bridge
        .recording(on)
        .catch((error: unknown) => console.debug("[gots] pausing the hold key", error)),
    [bridge],
  )
  const [busy, setBusy] = useState(false)
  const [asked, setAsked] = useState<HoldPermission[]>([])
  const models = useLocalModels(modelBridge)
  const ai = useAIDictationGuide()
  const smartOn = useSmartCleanupShown() === true
  const [pickingBot, setPickingBot] = useState(false)
  const profiles = useAllProfiles()
  // The phone's Bubble bot: one pick per device, which the Mac's held key reads too.
  const heardBy = useLiveQuery(getBubbleProfile, [])
  const bots = (profiles ?? []).filter((bot) => !bot.disabled && hasBubbleHost(bot))
  const lines = useSpeechLines(bots, pickingBot)

  const refresh = useCallback(async () => {
    try {
      const [saved, allowed, can] = await Promise.all([
        bridge.settings(),
        bridge.permissions(),
        bridge.availability(),
      ])
      setSettings(saved)
      setPermissions(allowed)
      setAvailability(can)
    } catch (error) {
      console.debug("[gots] reading hold to dictate", error)
      setSettings((now) => now ?? DEFAULT_HOLD)
    }
  }, [bridge])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- refresh awaits the shell before setState
    void refresh()
    const again = () => {
      if (document.visibilityState === "visible") void refresh()
    }
    window.addEventListener("focus", again)
    document.addEventListener("visibilitychange", again)
    return () => {
      window.removeEventListener("focus", again)
      document.removeEventListener("visibilitychange", again)
    }
  }, [refresh])

  // System Settings is a window of its own, and coming back from it may not focus this one: while
  // a permission is missing, read the grants (only they change) again every few seconds.
  const missing = Boolean(
    settings?.enabled &&
    permissions &&
    (!permissions.accessibility || !permissions.inputMonitoring),
  )
  useEffect(() => {
    if (!missing) return
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return
      bridge
        .permissions()
        .then(setPermissions)
        .catch((error: unknown) => console.debug("[gots] reading macOS's grants", error))
    }, PERMISSIONS_POLL_MS)
    return () => clearInterval(timer)
  }, [missing, bridge])

  const save = async (next: HoldSettings) => {
    setBusy(true)
    setSettings(next)
    try {
      await bridge.setSettings(next)
    } catch (error) {
      tell.error(
        error instanceof Error && error.message
          ? error.message
          : "Couldn’t change hold to dictate.",
      )
    }
    await refresh()
    setBusy(false)
  }

  if (!settings) return null
  // The model card's own answer is the one that counts for "no model": the shell's can lag a download.
  const problem =
    availability && !availability.available
      ? (availability.problem ?? "Local transcription isn’t available on this Mac.")
      : undefined
  const selected = chosenModelId(models.state)
  const modelName = modelRowValue(models.state, models.pending)
  // A Mac that can run no model of its own has its takes heard by a bot's host, whatever was saved.
  const local = !problem && holdLocal(settings, models.state)

  const toggle = async (on: boolean) => {
    if (on && local && !selected && !models.pending.speech) {
      models.setPicking(true)
      tell.error("Choose a transcription model first.")
      return
    }
    if (on && !local && !heardBy) {
      tell.error("Link a bot first.")
      return
    }
    if (on && permissions && !permissions.inputMonitoring) void bridge.request("inputMonitoring")
    await save({ ...settings, enabled: on })
  }

  const deviceEnabled = async () => holdLocal(await bridge.settings(), await modelBridge.state())
  const enableAI = async () => {
    const held = await bridge.settings()
    await bridge.setSettings({ ...held, localTranscription: true })
    if (!(await deviceEnabled())) throw new Error("Couldn’t enable AI Dictation. Try again.")
    await refresh()
  }
  const openModel = async () => {
    // When unset, the Mac defaults to a chosen local model. Pin the already-effective off
    // state before the user chooses the first model, not while merely offering help.
    if (!local && settings.localTranscription === undefined) {
      try {
        await bridge.setSettings({ ...settings, localTranscription: false })
        await refresh()
      } catch {
        tell.error("Couldn’t open the speech models.")
        return
      }
    }
    models.setPicking(true)
  }
  const chooseLocal = async (on: boolean) => {
    if (busy) return
    if (on && models.available && !problem) {
      if (!ai.stage && !ai.dismissed && !(await readAIDictationSetup())) {
        ai.setStage("intro")
        return
      }
      if (ai.stage === "intro") return
      if (
        !chosenModelId(await modelBridge.state()) ||
        models.pending.speech ||
        models.pending.smart ||
        models.busy
      ) {
        ai.setManual(true)
        await openModel()
        return
      }
      setBusy(true)
      try {
        await enableReadyAI(modelBridge, enableAI, deviceEnabled)
        ai.setManual(false)
        if (ai.stage === "model") ai.setStage("try")
      } catch (error) {
        tell.error(error instanceof Error ? error.message : "Couldn’t enable AI Dictation.")
      } finally {
        setBusy(false)
      }
      return
    }
    if (!on && local && selected) {
      await rememberAIDictationSetup()
      if (ai.stage) ai.close()
    }
    await save({ ...settings, localTranscription: on })
  }
  return (
    <>
      <HoldCard
        settings={settings}
        permissions={permissions}
        problem={problem}
        localTranscription={local}
        botName={heardBy?.name}
        modelName={modelName}
        cleanupName={cleanupRowValue(models.state, smartOn, models.pending)}
        smartCleanup={smartOn}
        preparingAI={ai.preparing}
        busy={busy}
        onToggle={(on) => void toggle(on)}
        onAllow={(which) => {
          setAsked((now) => (now.includes(which) ? now : [...now, which]))
          void bridge.request(which).then(refresh)
        }}
        asked={asked}
        onRestart={() =>
          void bridge
            .restart()
            .catch((error: unknown) => console.debug("[gots] restarting for a grant", error))
        }
        onPickKey={() => setRecordingKey(true)}
        onLook={(look) => void save({ ...settings, look })}
        onPickModel={() => void openModel()}
        onPickCleanup={() => void openModel()}
        onLocalTranscription={(on) => void chooseLocal(on)}
        onPickBot={() => setPickingBot(true)}
      />
      <Presence>
        {pickingBot && (
          <BotBubbleSheet
            hosts={pickHosts(bots, lines)}
            chosenId={heardBy?.id}
            onPick={(picked) => {
              setPickingBot(false)
              void setBubbleProfile(picked.id)
            }}
            onClose={() => setPickingBot(false)}
          />
        )}
      </Presence>
      <Presence>
        {recordingKey && (
          <HoldKeyRecorder
            chosen={settings.key}
            onRecording={recording}
            onPick={(key) => {
              setRecordingKey(false)
              void save({ ...settings, key })
            }}
            onClose={() => setRecordingKey(false)}
          />
        )}
      </Presence>
      {ai.stage && (
        <NativeAIDictationGuide
          stage={ai.stage}
          setStage={ai.setStage}
          models={models}
          modelBridge={modelBridge}
          smartCleanup={smartOn}
          enabled={deviceEnabled}
          onClose={ai.close}
        />
      )}
      <Presence>
        {models.picking && (
          <LocalModelSheet
            state={models.state}
            pending={models.pending}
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
