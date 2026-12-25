/**
 * The model picker's state for Settings › Dictation: what the phone holds, which model is
 * selected, and the Download, Delete and pick actions. Polls while a download runs.
 *
 * Pressing a model that isn't downloaded chooses it and downloads it at once: the choice is kept
 * as pending (in device settings, so a reload keeps it) and made on the device when the download
 * lands, since the device only selects a model it holds. Smart cleanup works the same way.
 */
import { useCallback, useEffect, useEffectEvent, useState } from "react"

import { getSettings, saveSettings } from "@/lib/device-settings"
import {
  SMART_MODEL_ID,
  statusOf,
  type CleanupMode,
  type LocalModelId,
  type LocalModelsState,
  type PendingModels,
} from "@/lib/local-model"
import { liveLocalModelBridge, type LocalModelBridge } from "@/lib/local-model-bridge"
import { tell } from "@/lib/tell"

export function useLocalModels(bridge: LocalModelBridge = liveLocalModelBridge) {
  const [state, setState] = useState<LocalModelsState>()
  const [readError, setReadError] = useState(false)
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState(false)
  const available = bridge.available()
  const [pending, setPendingNow] = useState<PendingModels>({})

  const setPending = useCallback((change: (now: PendingModels) => PendingModels) => {
    setPendingNow((now) => {
      const next = change(now)
      void saveSettings({ pendingModel: next.speech, pendingSmart: next.smart }).catch(
        (error: unknown) => console.debug("[gots] keeping a pending model", error),
      )
      return next
    })
  }, [])

  useEffect(() => {
    if (!available) return
    let live = true
    void getSettings().then((saved) => {
      if (!live) return
      setPendingNow({
        ...(saved.pendingModel ? { speech: saved.pendingModel as LocalModelId } : {}),
        ...(saved.pendingSmart ? { smart: true } : {}),
      })
    })
    return () => {
      live = false
    }
  }, [available])

  const refresh = useCallback(async () => {
    const next = await bridge.state().catch(() => undefined)
    setReadError(!next)
    if (next) setState(next)
  }, [bridge])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- refresh awaits bridge.state() before setState
    if (available) void refresh()
  }, [available, refresh])

  const downloading = state?.models.some((one) => one.phase === "downloading") ?? false
  useEffect(() => {
    if (!available || !downloading) return
    const timer = setInterval(() => void refresh(), 800)
    return () => clearInterval(timer)
  }, [available, downloading, refresh])

  // A pending choice is made once its model is on the device, and dropped if its download failed.
  const settle = useEffectEvent(async (now: LocalModelsState) => {
    const speech = pending.speech ? statusOf(now, pending.speech)?.phase : undefined
    const smart = pending.smart ? statusOf(now, SMART_MODEL_ID)?.phase : undefined
    // Only a failure drops it: a download just started can still read as missing for a moment.
    if (speech === "ready" || speech === "error") {
      setPending((was) => ({ ...was, speech: undefined }))
      if (speech === "ready" && pending.speech) {
        await bridge.select(pending.speech).catch(() => tell.error("Couldn’t choose the model."))
        await refresh()
      }
    }
    if (smart === "ready" || smart === "error") {
      setPending((was) => ({ ...was, smart: undefined }))
      if (smart === "ready") {
        await bridge.setCleanup("smart").catch(() => undefined)
        await refresh()
      }
    }
  })
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- the device's answer is the outside system the choice waits on
    if (state && !busy) void settle(state)
  }, [state, busy])

  const download = useCallback(
    async (id: LocalModelId) => {
      setPending((now) =>
        id === SMART_MODEL_ID ? { ...now, smart: true } : { ...now, speech: id },
      )
      // Choosing a transcription model closes the sheet as a pick does; the card shows the percent.
      if (id !== SMART_MODEL_ID) setPicking(false)
      setBusy(true)
      // The service may not have written its first progress tick yet: mark it here so the poll starts.
      setState((now) =>
        now
          ? {
              ...now,
              models: now.models.map((one) =>
                one.id === id ? { id, phase: "downloading", progress: 0 } : one,
              ),
            }
          : now,
      )
      try {
        await bridge.download(id)
        const next = await bridge.state()
        if (next) {
          const started = next.models.find((one) => one.id === id)
          // The service may not have written its first progress tick by the time `state` answers:
          // keep the row downloading so the poll keeps asking until the phone reports it.
          const startedYet = started?.phase === "downloading" || started?.phase === "ready"
          if (!startedYet) {
            setState({
              ...next,
              models: next.models.map((one) =>
                one.id === id ? { id, phase: "downloading", progress: 0 } : one,
              ),
            })
          } else {
            setState(next)
          }
        }
      } catch (error) {
        tell.error(
          error instanceof Error && error.message ? error.message : "Couldn’t download the model.",
        )
        // A rejected start cannot fulfill its pending choice. Preserve any other download.
        setPending((now) =>
          id === SMART_MODEL_ID
            ? { ...now, smart: undefined }
            : now.speech === id
              ? { ...now, speech: undefined }
              : now,
        )
        await refresh()
      } finally {
        setBusy(false)
      }
    },
    [bridge, refresh, setPending],
  )

  const remove = useCallback(
    async (id: LocalModelId) => {
      setPending((now) =>
        id === SMART_MODEL_ID
          ? { ...now, smart: undefined }
          : now.speech === id
            ? { ...now, speech: undefined }
            : now,
      )
      setBusy(true)
      try {
        await bridge.remove(id)
      } catch {
        tell.error("Couldn’t delete the model.")
      }
      await refresh()
      setBusy(false)
    },
    [bridge, refresh, setPending],
  )

  const choose = useCallback(
    async (id: LocalModelId) => {
      // A model already here, chosen over one still downloading: the download no longer chooses.
      setPending((now) => ({ ...now, speech: undefined }))
      setPicking(false)
      try {
        await bridge.select(id)
      } catch {
        tell.error("Couldn’t choose the model.")
      }
      await refresh()
    },
    [bridge, refresh, setPending],
  )

  /** Turns Smart cleanup on or off; choosing Smart needs its flag on and its downloaded model. */
  const chooseCleanup = useCallback(
    async (mode: CleanupMode) => {
      if (mode === "normal") setPending((now) => ({ ...now, smart: undefined }))
      try {
        await bridge.setCleanup(mode)
      } catch (error) {
        const words = error instanceof Error ? error.message.trim() : ""
        tell.error(
          words ||
            (mode === "smart"
              ? "Download Smart first."
              : "Couldn’t change how your words are cleaned up."),
        )
      }
      await refresh()
    },
    [bridge, refresh, setPending],
  )

  return {
    available,
    readError,
    state,
    pending,
    picking,
    setPicking,
    busy,
    refresh,
    download,
    remove,
    choose,
    chooseCleanup,
  }
}
