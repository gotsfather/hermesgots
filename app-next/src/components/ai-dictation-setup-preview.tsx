/** Interactive native-only coaching fixture over the exact existing settings cards and model sheet. */
import { ArrowLeftIcon } from "lucide-react"
import { useState } from "react"
import { AIDictationGuide } from "./ai-dictation-setup"
import type { AIDictationStage } from "@/lib/use-ai-dictation-guide"
import { BubbleCard } from "./bubble-card"
import { HoldCard } from "./hold-card"
import { LocalModelSheet } from "./local-model-sheet"
import { PracticeSample } from "./dictation-practice-preview"
import { useDevice } from "./responsive"
import {
  cleanupRowValue,
  modelRowValue,
  chosenModelId,
  type LocalModelId,
  type LocalModelsState,
  type PendingModels,
} from "@/lib/local-model"

type Start = AIDictationStage | "picker" | "downloading" | "downloaded" | "heard" | "failed"
const READY = new Set<Start>(["downloaded", "try", "practice", "heard", "done"])
const ENABLED = new Set<Start>(["try", "practice", "heard", "done"])
export function AIDictationSetupPreview({ start = "intro" }: { start?: Start }) {
  const device = useDevice()
  const [stage, setStage] = useState<AIDictationStage | undefined>(
    start === "picker" || start === "downloading" || start === "downloaded" || start === "failed"
      ? "model"
      : start === "heard"
        ? "practice"
        : start,
  )
  const [enabled, setEnabled] = useState(ENABLED.has(start))
  const [picking, setPicking] = useState(start === "picker")
  const [state, setState] = useState<LocalModelsState>({
    recommended: "lite",
    selected: READY.has(start) ? "lite" : null,
    cleanup: "normal",
    models: [
      { id: "full", phase: "missing" },
      {
        id: "lite",
        phase:
          start === "downloading"
            ? "downloading"
            : start === "failed"
              ? "error"
              : READY.has(start)
                ? "ready"
                : "missing",
        ...(start === "downloading" ? { progress: 46 } : {}),
      },
    ],
  })
  const [pending, setPending] = useState<PendingModels>(
    start === "downloading" ? { speech: "lite" } : {},
  )
  const pick = (id: LocalModelId) => {
    if (id !== "full" && id !== "lite" && id !== "apple") return
    setState((s) => ({
      ...s,
      selected: id,
      models: s.models.map((m) => (m.id === id ? { id, phase: "ready" } : m)),
    }))
    setPending({})
    setPicking(false)
  }
  const remove = (id: LocalModelId) => {
    setState((s) => ({
      ...s,
      selected: s.selected === id ? null : s.selected,
      models: s.models.map((m) => (m.id === id ? { id, phase: "missing" } : m)),
    }))
    setPending({})
  }
  const toggle = (on: boolean) => {
    if (!on) {
      setEnabled(false)
      return
    }
    if (!stage) {
      setStage("intro")
      return
    }
    if (stage === "intro") return
    if (!chosenModelId(state)) {
      setPicking(true)
      return
    }
    setEnabled(true)
    setStage("try")
  }
  const shared = {
    preparingAI: stage === "model",
    modelName: modelRowValue(state, pending),
    cleanupName: cleanupRowValue(state, false, pending),
    onLocalTranscription: toggle,
    onPickModel: () => setPicking(true),
    onPickCleanup: () => setPicking(true),
    onPickBot: () => {},
    onToggle: () => {},
  }
  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-background text-foreground">
      <header className="flex h-15 shrink-0 items-center gap-2 px-2">
        <button
          type="button"
          aria-label="Back to Settings"
          className="inline-flex size-11 items-center justify-center rounded-full hover:bg-accent"
        >
          <ArrowLeftIcon className="size-[22px]" />
        </button>
        <h2 className="text-xl font-semibold">Dictation</h2>
      </header>
      <div className="flex flex-1 flex-col gap-3 overflow-auto px-4 pt-1 pb-6">
        <div className="mx-auto flex w-full max-w-[600px] flex-col gap-5">
          {device === "phone" ? (
            <BubbleCard
              {...shared}
              state={{
                enabled: true,
                running: true,
                localTranscription: enabled,
                microphone: true,
                overlay: true,
                accessibility: true,
                battery: true,
              }}
              onGrant={() => {}}
              onNotNow={() => {}}
            />
          ) : (
            <HoldCard
              {...shared}
              settings={{
                enabled: true,
                key: ["AltRight"],
                look: "dune",
                localTranscription: enabled,
              }}
              localTranscription={enabled}
              botName="Hermes"
              permissions={{ accessibility: true, inputMonitoring: true }}
              onAllow={() => {}}
              onPickKey={() => {}}
              onLook={() => {}}
            />
          )}
          {stage && (
            <AIDictationGuide
              stage={stage}
              setStage={setStage}
              models={{ state, pending, picking, busy: false }}
              smartCleanup={false}
              onClose={() => setStage(undefined)}
              renderPractice={(index, result) => (
                <PracticeSample
                  key={index}
                  index={index}
                  onResult={result}
                  initial={start === "heard" && index === 0}
                  hosted={false}
                />
              )}
              initialHeard={start === "heard"}
            />
          )}
          <section aria-label="Today" className="flex flex-col gap-2">
            <h3 className="px-4 text-[13px] font-semibold text-muted-foreground">Today</h3>
            <div className="rounded-[20px] bg-card p-4 ring-1 ring-border">
              <p className="text-base">Let’s put the next steps together.</p>
              <p className="text-sm text-muted-foreground">Hermes · 6 words</p>
            </div>
          </section>
        </div>
      </div>
      {picking && (
        <LocalModelSheet
          state={state}
          pending={pending}
          onPick={pick}
          onDownload={pick}
          onDelete={remove}
          onCleanup={() => {}}
          onClose={() => setPicking(false)}
        />
      )}
    </div>
  )
}
