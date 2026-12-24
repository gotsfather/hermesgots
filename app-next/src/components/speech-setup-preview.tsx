/** Interactive fixture-only stories. Real setup uses the same flow with host and native adapters. */
import { useState } from "react"
import { MicIcon } from "lucide-react"
import { ProfileScreen } from "./profile-screen"
import { SpeechSetupFlow, DEVICE, type SpeechSetupStage } from "./speech-setup"
import { Button } from "./ui/button"
import { LocalModelSheet } from "./local-model-sheet"
import {
  localModel,
  pickerDetail,
  type LocalModelsState,
  type LocalModelId,
} from "@/lib/local-model"
import { LocalVoiceBar } from "./local-voice-bar"
import { speechSetupOf } from "@/lib/speech-setup"

const SPEECH_SETUP_FIXTURE = {
  speech: {
    model: "base",
    models: [
      { name: "tiny", size_mb: 75, recommended: true },
      { name: "base", size_mb: 142, in_use: true, downloading: false },
      { name: "small", size_mb: 466, measured: { realtime: 8.2 } },
    ],
    provider: { name: "none", cloud: false },
    stt: {
      choices: [
        { name: "local" },
        { name: "openai", key_set: true },
        { name: "groq", key_set: false },
        { name: "elevenlabs", key_set: true },
        { name: "mistral", key_set: false },
      ],
      values: { "stt.provider": "openai" },
      defaults: {
        "stt.openai.model": "gpt-4o-transcribe",
        "stt.groq.model": "whisper-large-v3-turbo",
        "stt.elevenlabs.model_id": "scribe_v2",
        "stt.mistral.model": "voxtral-mini-latest",
      },
      models: {
        openai: ["gpt-4o-transcribe", "gpt-4o-mini-transcribe", "whisper-1"],
        groq: ["whisper-large-v3-turbo", "whisper-large-v3"],
        elevenlabs: ["scribe_v2", "scribe_v2_realtime"],
        mistral: ["voxtral-mini-latest"],
      },
      providers: [
        {
          name: "openai",
          key_set: true,
          masked: "sk-t***demo",
          env: "OPENAI_API_KEY",
          base_url: "",
        },
        { name: "groq", key_set: false, env: "GROQ_API_KEY" },
        {
          name: "elevenlabs",
          key_set: true,
          masked: "***",
          env: "ELEVENLABS_API_KEY",
          base_url: "",
        },
        { name: "mistral", key_set: false, env: "MISTRAL_API_KEY" },
      ],
    },
  },
}

type Start = SpeechSetupStage | "new-key" | "device" | "heard" | "loading" | "failed"
function Sample({
  index,
  onResult,
  initial = false,
}: {
  index: number
  onResult: (s: string) => void
  initial?: boolean
}) {
  const [recording, setRecording] = useState(false)
  const [heard, setHeard] = useState(initial)
  const phrase = index
    ? "Make a list: review my notes, reply to emails, and take a break."
    : "Help me plan my day."
  const stop = () => {
    setRecording(false)
    setHeard(true)
    onResult(phrase)
  }
  return recording ? (
    <LocalVoiceBar
      state="listening"
      words={phrase.split(" ")}
      levels={[0.2, 0.3, 0.4]}
      hosted
      onCancel={() => setRecording(false)}
      onStop={stop}
      onSend={stop}
      end={<span />}
    />
  ) : (
    <div className="flex items-center gap-2 rounded-[24px] bg-card p-3 ring-1 ring-border">
      <span className="min-w-0 flex-1 text-sm">{heard ? phrase : "Your words appear here…"}</span>
      <Button
        className="size-12"
        aria-label="Record practice take"
        size="icon-lg"
        onClick={() => {
          setRecording(true)
          onResult("")
        }}
      >
        <MicIcon />
      </Button>
    </div>
  )
}
export function SpeechSetupPreview({ start = "intro" }: { start?: Start }) {
  const [open, setOpen] = useState(true)
  const [deviceModel, setDeviceModel] = useState<LocalModelsState["selected"]>(
    start === "device" ? null : "lite",
  )
  const [picking, setPicking] = useState(false)
  const deviceReady = Boolean(deviceModel)
  const deviceState: LocalModelsState = {
    recommended: "lite",
    selected: deviceModel,
    cleanup: "normal",
    models: [
      { id: "full", phase: deviceModel === "full" ? "ready" : "missing" },
      { id: "lite", phase: deviceModel === "lite" ? "ready" : "missing" },
    ],
  }
  const chooseModel = (id: LocalModelId) => {
    if (id === "full" || id === "lite" || id === "apple") setDeviceModel(id)
    setPicking(false)
  }
  const stage =
    start === "new-key" || start === "device"
      ? "configure"
      : start === "heard"
        ? "practice"
        : start === "loading" || start === "failed"
          ? "choose"
          : start
  return (
    <div className="relative size-full overflow-hidden">
      <ProfileScreen start="middle" />
      {open ? (
        <SpeechSetupFlow
          name="Hermes"
          read={
            start === "loading"
              ? { state: "reading" }
              : start === "failed"
                ? { state: "failed", said: "Couldn’t read this bot’s speech options." }
                : { state: "read", value: speechSetupOf(SPEECH_SETUP_FIXTURE) }
          }
          keyWrites
          start={stage}
          initialProvider={start === "new-key" ? "groq" : start === "device" ? DEVICE : "openai"}
          initialWords={start === "heard" || start === "done" ? "Help me plan my day." : ""}
          device={{
            model: deviceModel ? localModel(deviceModel)?.title : undefined,
            detail:
              deviceModel && localModel(deviceModel)
                ? pickerDetail(localModel(deviceModel)!)
                : undefined,
            ready: deviceReady,
            active: false,
            choose: () => setPicking(true),
          }}
          onRetry={() => {}}
          onApply={async () => {}}
          onDeviceApply={async () => {}}
          onClose={() => setOpen(false)}
          renderPractice={(_mode, index, result) => (
            <Sample
              key={index}
              index={index}
              onResult={result}
              initial={start === "heard" && index === 0}
            />
          )}
        />
      ) : (
        <Button className="absolute right-4 bottom-10 h-12" onClick={() => setOpen(true)}>
          Set up speech-to-text
        </Button>
      )}
      {picking && (
        <LocalModelSheet
          state={deviceState}
          onPick={chooseModel}
          onDownload={chooseModel}
          onDelete={() => setDeviceModel(null)}
          onCleanup={() => {}}
          onClose={() => setPicking(false)}
        />
      )}
    </div>
  )
}
