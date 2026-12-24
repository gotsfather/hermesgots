/** Device-only setup coach state and readiness validation used by both native settings cards. */
import { useState } from "react"
import { chosenModelId } from "@/lib/local-model"
import type { LocalModelBridge } from "@/lib/local-model-bridge"
import { rememberAIDictationSetup } from "@/lib/ai-dictation-setup"
import { localTakeSetup } from "@/chat-next/local-take"

export type AIDictationStage = "intro" | "model" | "try" | "practice" | "done"

export function useAIDictationGuide() {
  const [stage, setStage] = useState<AIDictationStage>()
  const [manual, setManual] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const close = () => {
    setStage(undefined)
    setManual(false)
    setDismissed(true)
    void rememberAIDictationSetup().catch((error: unknown) =>
      console.debug("[gots] keeping AI Dictation guide", error),
    )
  }
  return {
    stage,
    setStage,
    dismissed,
    setManual,
    close,
    preparing: manual || stage === "model",
  }
}

export async function enableReadyAI(
  modelBridge: LocalModelBridge,
  enable: () => Promise<void>,
  enabled: () => Promise<boolean>,
) {
  if (!chosenModelId(await modelBridge.state())) throw new Error("Choose a downloaded model first.")
  await enable()
  const setup = await localTakeSetup(modelBridge, enabled)
  if (!setup.local || setup.problem) throw new Error(setup.problem || "AI Dictation isn’t enabled.")
  await rememberAIDictationSetup()
}
