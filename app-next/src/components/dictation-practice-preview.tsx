/** Fixture-only simulation; real practice always uses the recorder. */
import { useState } from "react"
import { MicIcon } from "lucide-react"
import { Button } from "./ui/button"
import { LocalVoiceBar } from "./local-voice-bar"
export function PracticeSample({
  index,
  onResult,
  initial = false,
  hosted = true,
}: {
  index: number
  onResult: (s: string) => void
  initial?: boolean
  hosted?: boolean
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
      hosted={hosted}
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
