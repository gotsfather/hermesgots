/**
 * The model picker's state for Settings › Dictation: what the phone holds, which model is
 * selected, and the Download, Delete and pick actions. Polls while a download runs.
 */
import { useCallback, useEffect, useState } from "react"

import type { LocalModelId, LocalModelsState } from "@/lib/local-model"
import { liveLocalModelBridge, type LocalModelBridge } from "@/lib/local-model-bridge"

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
    if (available) void refresh()
  }, [available, refresh])

  const downloading = state?.models.some((one) => one.phase === "downloading") ?? false
  useEffect(() => {
    if (!available || !downloading) return
    const timer = setInterval(() => void refresh(), 800)
    return () => clearInterval(timer)
  }, [available, downloading, refresh])

  const download = useCallback(
    async (id: LocalModelId) => {
      setBusy(true)
      await bridge.download(id)
      await refresh()
      setBusy(false)
    },
    [bridge, refresh],
  )

  const remove = useCallback(
    async (id: LocalModelId) => {
      setBusy(true)
      await bridge.remove(id)
      await refresh()
      setBusy(false)
    },
    [bridge, refresh],
  )

  const choose = useCallback(
    async (id: LocalModelId) => {
      setPicking(false)
      await bridge.select(id)
      await refresh()
    },
    [bridge, refresh],
  )

  return { available, state, picking, setPicking, busy, download, remove, choose }
}
