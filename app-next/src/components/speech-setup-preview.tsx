/** Interactive host-only fixture; no native model is offered in this board. */
import { useState } from "react"
import { ProfileScreen } from "./profile-screen"
import { SpeechSetupFlow, type SpeechSetupStage } from "./speech-setup"
import { Button } from "./ui/button"
import { PracticeSample } from "./dictation-practice-preview"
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

type Start = SpeechSetupStage | "new-key" | "heard" | "loading" | "failed"
export function SpeechSetupPreview({ start = "intro" }: { start?: Start }) {
  const [open, setOpen] = useState(true)
  const [recovered, recover] = useState(false)
  const stage =
    start === "new-key"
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
            !recovered && start === "loading"
              ? { state: "reading" }
              : !recovered && start === "failed"
                ? { state: "failed", said: "Couldn’t read this bot’s speech options." }
                : { state: "read", value: speechSetupOf(SPEECH_SETUP_FIXTURE) }
          }
          keyWrites
          start={stage}
          initialProvider={start === "new-key" ? "groq" : "openai"}
          initialWords={start === "heard" || start === "done" ? "Help me plan my day." : ""}
          onRetry={() => recover(true)}
          onApply={async () => {}}
          onClose={() => setOpen(false)}
          renderPractice={(index, result) => (
            <PracticeSample
              key={index}
              index={index}
              onResult={result}
              initial={start === "heard" && index === 0}
            />
          )}
        />
      ) : (
        <Button className="absolute right-4 bottom-10 h-12" onClick={() => setOpen(true)}>
          Set up Host STT
        </Button>
      )}
    </div>
  )
}
