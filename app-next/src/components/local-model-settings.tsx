/**
 * Settings › Dictation's Transcription model card, wired to the phone's model store: it reads what
 * is downloaded, starts a download and polls while one runs, deletes a model, and lets the reader
 * choose the one the Bubble uses.
 */
import { useCallback, useEffect, useState } from "react"

import { LocalModelCard, LocalModelSheet } from "@/components/local-model-card"
import { Presence } from "@/components/presence"
import type { LocalModelId, LocalModelsState } from "@/lib/local-model"
import { liveLocalModelBridge, type LocalModelBridge } from "@/lib/local-model-bridge"

export function LocalModelSettings({ bridge = liveLocalModelBridge }: { bridge?: LocalModelBridge }) {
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

  if (!available) return null

  const download = async (id: LocalModelId) => {
    setBusy(true)
    await bridge.download(id)
    await refresh()
    setBusy(false)
  }

  const remove = async (id: LocalModelId) => {
    setBusy(true)
    await bridge.remove(id)
    await refresh()
    setBusy(false)
  }

  const choose = async (id: LocalModelId) => {
    setPicking(false)
    await bridge.select(id)
    await refresh()
  }

  return (
    <>
      <LocalModelCard
        state={state}
        busy={busy}
        onDownload={(id) => void download(id)}
        onDelete={(id) => void remove(id)}
        onOpenPicker={() => setPicking(true)}
      />
      <Presence>
        {picking && (
          <LocalModelSheet
            state={state}
            onPick={(id) => void choose(id)}
            onClose={() => setPicking(false)}
          />
        )}
      </Presence>
    </>
  )
}
