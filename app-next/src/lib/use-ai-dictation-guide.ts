/** Device-only guide and activation shared by Android Bubble and macOS Hold. */
import { useEffect, useRef, useState } from "react"
import { chosenModelId, statusOf } from "@/lib/local-model"
import type { LocalModelBridge } from "@/lib/local-model-bridge"
import { readAIDictationSetup, rememberAIDictationSetup } from "@/lib/ai-dictation-setup"
import type { useLocalModels } from "@/lib/use-local-models"
import { tell } from "@/lib/tell"

export type AIDictationStage = "intro" | "model" | "try" | "practice" | "done"

type Activation = {
  /** Native cards keep their own service/permission handling and refresh. */
  canEnable: boolean
  busy: boolean
  active: boolean
  enable: () => Promise<void>
  enabled: () => Promise<boolean>
  change: (on: boolean) => Promise<void>
  setBusy: (busy: boolean) => void
}

export function useAIDictationGuide(
  models: ReturnType<typeof useLocalModels>,
  modelBridge: LocalModelBridge,
  replay = false,
  onReplayExit?: () => void,
) {
  const [stage, showStage] = useState<AIDictationStage | undefined>(replay ? "intro" : undefined)
  const [dismissed, setDismissed] = useState(false)
  const generation = useRef(0)
  const activating = useRef(false)
  useEffect(
    () => () => {
      generation.current++
    },
    [],
  )
  const setStage = (next: AIDictationStage | undefined) => {
    generation.current++
    showStage(next)
  }
  const close = () => {
    setStage(undefined)
    if (replay) onReplayExit?.()
  }
  const decline = () => {
    close()
    if (replay) return
    setDismissed(true)
    void rememberAIDictationSetup().catch((error: unknown) =>
      console.debug("[gots] keeping AI Dictation guide", error),
    )
  }
  const toggle = async (on: boolean, native: Activation) => {
    if (activating.current || native.busy) return
    activating.current = true
    native.setBusy(true)
    const issued = generation.current
    const current = () => issued === generation.current
    try {
      if (on && native.canEnable) {
        if (!stage && !dismissed && !(await readAIDictationSetup())) {
          if (current()) setStage("intro")
          return
        }
        if (!current() || stage === "intro") return
        // Read the native inventory, not stale card text. A picker mutation can
        // complete while this read is pending, so recheck its live lock too.
        if (!chosenModelId(await modelBridge.state()) || models.isSettling()) {
          if (current()) models.setPicking(true)
          return
        }
        if (!current()) return
        await native.enable()
        const { localTakeSetup } = await import("@/chat-next/local-take")
        const setup = await localTakeSetup(modelBridge, native.enabled)
        if (!setup.local || setup.problem)
          throw new Error(setup.problem || "AI Dictation isn’t enabled.")
        await rememberAIDictationSetup()
        if (current() && stage === "model") setStage("try")
      } else {
        const wasConfigured = !on && native.active && chosenModelId(models.state)
        await native.change(on)
        if (wasConfigured) {
          await rememberAIDictationSetup()
          if (current() && stage) close()
        }
      }
    } catch (error) {
      if (current())
        tell.error(error instanceof Error ? error.message : "Couldn’t change AI Dictation.")
    } finally {
      native.setBusy(false)
      activating.current = false
    }
  }

  // The actual picker (or an explicitly started, still-active download) owns the
  // temporary Model row. A canceled or settled manual pick never leaves it on.
  const pendingPhase = models.pending.speech
    ? statusOf(models.state, models.pending.speech)?.phase
    : undefined
  const preparing =
    stage === "model" ||
    models.picking ||
    Boolean(
      models.pending.speech &&
      (pendingPhase === "downloading" || pendingPhase === "ready" || models.busy),
    )
  return { stage, setStage, close, decline, preparing, toggle }
}
