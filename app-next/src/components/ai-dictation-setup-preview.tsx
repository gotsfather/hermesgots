/** Interactive native-only fixture. Neither credentials nor a host appear in AI Dictation setup. */
import { useState } from "react"
import { DictationScreen } from "./dictation-screen"
import { AIDictationSetupFlow, type AIDictationStage } from "./ai-dictation-setup"
import { PracticeSample } from "./dictation-practice-preview"
import { Button } from "./ui/button"
import { useDevice } from "./responsive"
import type { LocalModelId, LocalModelsState, PendingModels } from "@/lib/local-model"

type Start = AIDictationStage | "downloading" | "downloaded" | "heard" | "failed"
export function AIDictationSetupPreview({ start = "intro" }: { start?: Start }) {
  const device = useDevice()
  const [open, setOpen] = useState(true)
  const [state, setState] = useState<LocalModelsState>({
    recommended: "lite",
    selected:
      start === "downloaded" || start === "practice" || start === "heard" || start === "done"
        ? "lite"
        : null,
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
              : start === "downloaded" ||
                  start === "practice" ||
                  start === "heard" ||
                  start === "done"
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
  }
  const remove = (id: LocalModelId) => {
    setState((s) => ({
      ...s,
      selected: s.selected === id ? null : s.selected,
      models: s.models.map((m) => (m.id === id ? { id, phase: "missing" } : m)),
    }))
    setPending({})
  }
  const stage =
    start === "downloaded" || start === "downloading" || start === "failed"
      ? "model"
      : start === "heard"
        ? "practice"
        : start
  return (
    <div className="relative size-full overflow-hidden">
      <DictationScreen start={device === "phone" ? "on" : "hold-bot"} />
      {open ? (
        <AIDictationSetupFlow
          start={stage}
          initialWords={start === "heard" || start === "done" ? "Help me plan my day." : ""}
          models={{
            state,
            pending,
            onPick: pick,
            onDownload: pick,
            onDelete: remove,
            onCleanup: () => {},
          }}
          onRetry={() => {}}
          onEnable={async () => {}}
          onClose={() => setOpen(false)}
          renderPractice={(index, result) => (
            <PracticeSample
              key={index}
              index={index}
              onResult={result}
              initial={start === "heard" && index === 0}
              hosted={false}
            />
          )}
        />
      ) : (
        <Button className="absolute right-4 bottom-10 h-12" onClick={() => setOpen(true)}>
          Set up AI Dictation
        </Button>
      )}
    </div>
  )
}
