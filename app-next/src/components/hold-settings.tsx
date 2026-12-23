/**
 * Settings › Dictation in the Mac app: the Hold to dictate card wired to the shell, the model sheet
 * the phone uses, and the two picks of its own (key and overlay). macOS's permissions are read again
 * whenever the window comes back to the front, which is when one can have been given in System
 * Settings.
 */
import { useCallback, useEffect, useState } from "react"

import { HoldCard, HoldKeySheet, HoldLookSheet } from "@/components/hold-card"
import { LocalModelSheet } from "@/components/local-model-sheet"
import { Presence } from "@/components/presence"
import {
  DEFAULT_HOLD,
  liveHoldBridge,
  type DesktopAvailability,
  type HoldBridge,
  type HoldPermissions,
  type HoldSettings,
} from "@/lib/desktop-dictation"
import { chosenModelId, cleanupName, localModel } from "@/lib/local-model"
import { liveLocalModelBridge, type LocalModelBridge } from "@/lib/local-model-bridge"
import { tell } from "@/lib/tell"
import { useLocalModels } from "@/lib/use-local-models"
import { useSmartCleanupShown } from "@/lib/use-developer-settings"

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
  const [picking, setPicking] = useState<"key" | "look" | null>(null)
  const [busy, setBusy] = useState(false)
  const models = useLocalModels(modelBridge)
  const smartOn = useSmartCleanupShown() === true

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
  const modelName = (selected && localModel(selected)?.title) || "Not selected"

  const toggle = async (on: boolean) => {
    if (on && !selected) {
      models.setPicking(true)
      tell.error("Choose a transcription model first.")
      return
    }
    if (on && permissions && !permissions.inputMonitoring) void bridge.request("inputMonitoring")
    await save({ ...settings, enabled: on })
  }

  return (
    <>
      <HoldCard
        settings={settings}
        permissions={permissions}
        problem={problem}
        modelName={modelName}
        cleanupName={cleanupName(models.state, smartOn)}
        smartCleanup={smartOn}
        busy={busy}
        onToggle={(on) => void toggle(on)}
        onAllow={(which) => void bridge.request(which).then(refresh)}
        onPickKey={() => setPicking("key")}
        onPickLook={() => setPicking("look")}
        onPickModel={() => models.setPicking(true)}
        onPickCleanup={() => models.setPicking(true)}
      />
      <Presence>
        {picking === "key" && (
          <HoldKeySheet
            chosen={settings.key}
            onPick={(key) => {
              setPicking(null)
              void save({ ...settings, key })
            }}
            onClose={() => setPicking(null)}
          />
        )}
      </Presence>
      <Presence>
        {picking === "look" && (
          <HoldLookSheet
            chosen={settings.look}
            onPick={(look) => {
              setPicking(null)
              void save({ ...settings, look })
            }}
            onClose={() => setPicking(null)}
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
