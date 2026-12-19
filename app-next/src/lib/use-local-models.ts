/**
 * The model picker's state for Settings › Dictation: what the phone holds, which model is
 * selected, and the Download, Delete and pick actions. Polls while a download runs.
 */
import { useCallback, useEffect, useState } from "react"

import type { CleanupMode, LocalModelId, LocalModelsState } from "@/lib/local-model"
import { liveLocalModelBridge, type LocalModelBridge } from "@/lib/local-model-bridge"
import { tell } from "@/lib/tell"

export function useLocalModels(bridge: LocalModelBridge = liveLocalModelBridge) {
  const [state, setState] = useState<LocalModelsState>()
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState(false)
  const available = bridge.available()

  const refresh = useCallback(async () => {
    const next = await bridge.state()
    if (next) setState(next)
  }, [bridge])

  useEffect(() => {
    if (!available) return
    let live = true
    void bridge.state().then((next) => {
      if (live && next) setState(next)
    })
    return () => {
      live = false
    }
  }, [available, bridge])

  const downloading = state?.models.some((one) => one.phase === "downloading") ?? false
  useEffect(() => {
    if (!available || !downloading) return
    const timer = setInterval(() => void refresh(), 800)
    return () => clearInterval(timer)
  }, [available, downloading, refresh])

  const download = useCallback(
    async (id: LocalModelId) => {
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
        await refresh()
      } finally {
        setBusy(false)
      }
    },
    [bridge, refresh],
  )

  const remove = useCallback(
    async (id: LocalModelId) => {
      setBusy(true)
      try {
        await bridge.remove(id)
      } catch {
        tell.error("Couldn’t delete the model.")
      }
      await refresh()
      setBusy(false)
    },
    [bridge, refresh],
  )

  const choose = useCallback(
    async (id: LocalModelId) => {
      setPicking(false)
      try {
        await bridge.select(id)
      } catch {
        tell.error("Couldn’t choose the model.")
      }
      await refresh()
    },
    [bridge, refresh],
  )

  /** Turns Smart cleanup on or off; choosing Smart needs its flag on and its downloaded model. */
  const chooseCleanup = useCallback(
    async (mode: CleanupMode) => {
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
    [bridge, refresh],
  )

  return {
    available,
    state,
    picking,
    setPicking,
    busy,
    download,
    remove,
    choose,
    chooseCleanup,
  }
}
