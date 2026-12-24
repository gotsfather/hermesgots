/** AI Dictation is a device-wide native setting. Its model and test need neither a bot nor a host. */
import { useState } from "react"
import { AudioWaveformIcon, CpuIcon, ShieldCheckIcon } from "lucide-react"
import { Banner, Retry } from "@/components/banner"
import { LocalModelChoices } from "@/components/local-model-sheet"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { chosenModelId, speechModelsFor } from "@/lib/local-model"
import type { LocalModelBridge } from "@/lib/local-model-bridge"
import { rememberAIDictationSetup } from "@/lib/ai-dictation-setup"
import { localTakeSetup } from "@/chat-next/local-take"
import type { useLocalModels } from "@/lib/use-local-models"
import {
  DictationSetupFrame,
  SETUP_ACTION as action,
  SETUP_GROUP as group,
  SetupPractice,
  SetupPracticeActions,
  SetupReady,
  SetupReadyArt,
  useSetupPractice,
  type PracticeRenderer,
} from "./dictation-setup-frame"
import { PracticeTake } from "./dictation-practice-take"

export type AIDictationStage = "intro" | "model" | "practice" | "done"
const STAGES: AIDictationStage[] = ["intro", "model", "practice", "done"]
const STEPS = ["Welcome", "Model", "Practice", "Ready"]
const HEADINGS = {
  intro: "Your voice, on this device",
  model: "Choose your speech model",
  practice: "Try AI Dictation",
  done: "AI Dictation is ready",
}
interface Props {
  models: React.ComponentProps<typeof LocalModelChoices>
  onRetry: () => void
  onEnable: () => Promise<void>
  onClose: () => void
  renderPractice: PracticeRenderer
  start?: AIDictationStage
  initialWords?: string
}
export function AIDictationSetupFlow({
  models,
  onRetry,
  onEnable,
  onClose,
  renderPractice,
  start = "intro",
  initialWords = "",
}: Props) {
  const [stage, setStage] = useState(start)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const practice = useSetupPractice(() => setStage("done"), initialWords, start === "done")
  const selected = chosenModelId(models.state)
  const model = speechModelsFor(models.state).find((m) => m.id === selected)
  const ready = Boolean(
    selected && !models.pending?.speech && !models.pending?.smart && !models.busy,
  )
  const enable = async () => {
    if (!ready || busy) return
    setBusy(true)
    setError("")
    try {
      await onEnable()
      setStage("practice")
    } catch (e) {
      setError(
        e instanceof Error && e.message ? e.message : "Couldn’t enable AI Dictation. Try again.",
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <DictationSetupFrame
      title="AI Dictation"
      context="This device"
      step={STAGES.indexOf(stage)}
      steps={STEPS}
      heading={HEADINGS[stage]}
      centered={stage === "intro" || stage === "done"}
      onClose={onClose}
      art={
        stage === "intro" ? (
          <div className="mx-auto mt-2 flex size-24 items-center justify-center rounded-full bg-primary/10 text-primary">
            <AudioWaveformIcon className="size-12" strokeWidth={1.4} />
          </div>
        ) : stage === "done" ? (
          <SetupReadyArt />
        ) : undefined
      }
      actions={
        stage === "intro" ? (
          <>
            <Button variant="ghost" className={action} onClick={onClose}>
              Not now
            </Button>
            <Button className={action} onClick={() => setStage("model")}>
              Get started
            </Button>
          </>
        ) : stage === "model" ? (
          <>
            <Button
              variant="ghost"
              className={action}
              disabled={busy}
              onClick={() => setStage("intro")}
            >
              Back
            </Button>
            <Button className={action} disabled={!ready || busy} onClick={() => void enable()}>
              {busy ? (
                <>
                  <Spinner /> Setting up…
                </>
              ) : (
                "Enable & test"
              )}
            </Button>
          </>
        ) : stage === "practice" ? (
          <SetupPracticeActions practice={practice} />
        ) : (
          <Button className={action} onClick={onClose}>
            Done
          </Button>
        )
      }
    >
      {stage === "intro" && (
        <>
          <p className="text-center text-[14px] leading-relaxed text-muted-foreground">
            Speak naturally and let a model on your device write the words. No cloud account or
            Hermes host is needed to transcribe.
          </p>
          <div className={group}>
            <div className="flex items-center gap-3 p-3">
              <ShieldCheckIcon className="size-5 shrink-0 text-primary" />
              <span className="text-sm">Audio stays on this device</span>
            </div>
            <div className="flex items-center gap-3 p-3">
              <CpuIcon className="size-5 shrink-0 text-primary" />
              <span className="text-sm">Works offline after model download</span>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            AI Dictation applies to all bots on this device. Regular saved dictation history may
            sync as text; practice is never saved.
          </p>
        </>
      )}
      {stage === "model" && (
        <>
          <p className="text-sm text-muted-foreground">
            Choose a downloaded model or download one. It is stored here and can be changed later.
          </p>
          {!models.state ? (
            <Banner tone="info" action={<Retry onRetry={async () => onRetry()} />}>
              Checking device models…
            </Banner>
          ) : (
            <div className="rounded-[20px] bg-card p-1 ring-1 ring-border">
              <LocalModelChoices {...models} />
            </div>
          )}
          {models.state?.models.some((m) => m.phase === "error") && (
            <Banner tone="warning">A model download failed. Select Download to try again.</Banner>
          )}
          {models.pending?.speech && (
            <p className="text-xs text-muted-foreground">
              Wait for the selected model to finish downloading before testing.
            </p>
          )}
        </>
      )}
      {stage === "practice" && (
        <SetupPractice
          practice={practice}
          route={model?.title || "On this device"}
          note="Only the local model hears this practice. No recording or transcript is sent or saved."
          render={renderPractice}
        />
      )}
      {stage === "done" && (
        <>
          <p className="text-center text-sm text-muted-foreground">
            {model?.title || "Your local model"} is set up on this device. It will hear your next
            dictation.
          </p>
          <SetupReady label="AI Dictation" completed={practice.completed} />
        </>
      )}
      {error && <Banner tone="error">{error}</Banner>}
    </DictationSetupFrame>
  )
}

/** Reuses the settings screen's one native-model hook: one pending selection and download, never
 * a second polling hook while the wizard is open. The parent owns the actual device preference. */
export default function AIDictationSetup({
  models,
  modelBridge,
  smartCleanup,
  enable,
  enabled,
  onClose,
}: {
  models: ReturnType<typeof useLocalModels>
  modelBridge: LocalModelBridge
  smartCleanup: boolean
  enable: () => Promise<void>
  enabled: () => Promise<boolean>
  onClose: () => void
}) {
  return (
    <AIDictationSetupFlow
      models={{
        state: models.state,
        pending: models.pending,
        busy: models.busy,
        smartCleanup,
        onPick: (id) => void models.choose(id),
        onCleanup: (mode) => void models.chooseCleanup(mode),
        onDownload: (id) => void models.download(id),
        onDelete: (id) => void models.remove(id),
      }}
      onRetry={() => void models.refresh()}
      onEnable={async () => {
        if (!chosenModelId(await modelBridge.state()))
          throw new Error("Choose a downloaded model first.")
        await enable()
        const setup = await localTakeSetup(modelBridge, enabled)
        if (!setup.local || setup.problem)
          throw new Error(setup.problem || "AI Dictation isn’t enabled.")
        await rememberAIDictationSetup()
      }}
      onClose={onClose}
      renderPractice={(index, onResult) => (
        <PracticeTake
          name="AI Dictation"
          practice={{ route: "device", bridge: modelBridge, enabled }}
          index={index}
          onResult={onResult}
        />
      )}
    />
  )
}
