/** A small coaching layer over the real native settings, never a second model picker. */
import { useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { DeviceGuideTip } from "@/components/device-guide-tip"
import { AIDictationPracticeTake } from "@/components/ai-dictation-practice-take"
import { chosenModelId } from "@/lib/local-model"
import type { LocalModelBridge } from "@/lib/local-model-bridge"
import type { useLocalModels } from "@/lib/use-local-models"
import type { AIDictationStage } from "@/lib/use-ai-dictation-guide"

type Models = ReturnType<typeof useLocalModels>

type GuideProps = {
  stage: AIDictationStage
  setStage: (stage: AIDictationStage) => void
  models: Pick<Models, "state" | "pending" | "busy" | "picking">
  smartCleanup: boolean
  onClose: () => void
  renderPractice: (index: number, result: (words: string) => void) => ReactNode
  initialHeard?: boolean
}

export function AIDictationGuide({
  stage,
  setStage,
  models,
  smartCleanup,
  onClose,
  renderPractice,
  initialHeard = false,
}: GuideProps) {
  const [index, setIndex] = useState(0)
  const [words, setWords] = useState(initialHeard ? "Help me plan my day." : "")
  const [count, setCount] = useState(stage === "done" ? 1 : 0)
  const ready = Boolean(
    chosenModelId(models.state) && !models.pending.speech && !models.pending.smart && !models.busy,
  )
  const failed = models.state?.models.some((m) => m.phase === "error")
  const advance = () => {
    setCount((n) => n + (words.trim() ? 1 : 0))
    if (index === 0) {
      setIndex(1)
      setWords("")
    } else setStage("done")
  }
  if (stage === "intro")
    return (
      <DeviceGuideTip
        anchor="ai-dictation-toggle"
        title="Set up AI Dictation?"
        body="We can help you choose a speech model on this device. Your audio stays here, even offline."
        onClose={onClose}
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={onClose}>
              Not now
            </Button>
            <Button size="sm" onClick={() => setStage("model")}>
              Show me
            </Button>
          </>
        }
      />
    )
  if (stage === "model") {
    if (models.picking)
      return (
        <DeviceGuideTip
          anchor="ai-dictation-picker"
          title="Choose a speech model"
          body={
            smartCleanup
              ? "Choose or download a model here. Cleanup is optional; Normal keeps your words as spoken."
              : "Choose or download a model here. The sizes help you decide."
          }
          onClose={onClose}
        />
      )
    if (ready)
      return (
        <DeviceGuideTip
          anchor="ai-dictation-toggle"
          title="Turn on AI Dictation"
          body="Your speech model is ready. Turn on the switch to start using it on this device."
          onClose={onClose}
        />
      )
    if (models.pending.speech || models.pending.smart || models.busy)
      return (
        <DeviceGuideTip
          anchor="ai-dictation-model"
          title="Getting your model ready"
          body="The Model row shows download progress. You can leave and return when it's ready."
          onClose={onClose}
        />
      )
    return (
      <DeviceGuideTip
        anchor="ai-dictation-model"
        title={failed ? "Try the download again" : "Choose a speech model"}
        body={
          failed
            ? "The model download failed. Open Model to try again or choose another."
            : "Tap Model to see the speech models available on this device."
        }
        onClose={onClose}
      />
    )
  }
  if (stage === "try")
    return (
      <DeviceGuideTip
        anchor="ai-dictation-toggle"
        title="AI Dictation is on"
        body="Try saying a phrase to check that your local model hears you. Nothing is sent or saved in practice."
        onClose={onClose}
        actions={
          <>
            <Button size="sm" variant="ghost" onClick={onClose}>
              Skip practice
            </Button>
            <Button size="sm" onClick={() => setStage("practice")}>
              Try it
            </Button>
          </>
        }
      />
    )
  if (stage === "done")
    return (
      <DeviceGuideTip
        anchor="ai-dictation-toggle"
        title="You're ready"
        body={`AI Dictation is on. ${count} of 2 practice takes completed.`}
        onClose={onClose}
        actions={
          <Button size="sm" onClick={onClose}>
            Done
          </Button>
        }
      />
    )
  return (
    <>
      <div
        className="flex flex-col gap-3 rounded-3xl bg-card p-[18px] ring-1 ring-border"
        data-setup-anchor="ai-dictation-practice"
      >
        <p className="text-sm font-semibold">Practice · {index + 1} of 2</p>
        <p className="text-sm text-muted-foreground">
          {index
            ? "Make a list: review my notes, reply to emails, and take a break."
            : "Help me plan my day."}
        </p>
        {renderPractice(index, setWords)}
      </div>
      <DeviceGuideTip
        anchor="ai-dictation-practice"
        title={words ? "Your words are here" : "Press the microphone"}
        body={
          words
            ? "You can try recording again or go on."
            : "Say the example or use your own words. Practice stays on this device."
        }
        onClose={onClose}
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={advance}>
              Skip test
            </Button>
            <Button size="sm" disabled={!words.trim()} onClick={advance}>
              {index ? "Finish" : "Next test"}
            </Button>
          </>
        }
      />
    </>
  )
}

/** Actual recorder, no host or bot. Every exercise uses its own disposable draft. */
export function NativeAIDictationGuide({
  modelBridge,
  enabled,
  ...props
}: Omit<GuideProps, "renderPractice"> & {
  modelBridge: LocalModelBridge
  enabled: () => Promise<boolean>
}) {
  return (
    <AIDictationGuide
      {...props}
      renderPractice={(index, onResult) => (
        <AIDictationPracticeTake
          key={index}
          bridge={modelBridge}
          enabled={enabled}
          onResult={onResult}
        />
      )}
    />
  )
}
