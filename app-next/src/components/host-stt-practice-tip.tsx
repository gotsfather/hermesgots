/** Coachmarks on the real new thread's composer. No recording starts from the tip itself. */
import { GuideTip } from "@/components/setup-guide-tip"
import { Button } from "@/components/ui/button"
import type { VoiceState } from "@/components/voice-bar"

export function HostSttPracticeTip({
  phase,
  heard,
  onExit,
}: {
  phase?: VoiceState
  heard: boolean
  onExit: () => void
}) {
  const hint =
    phase === "listening"
      ? {
          anchor: "host-stt-stop",
          title: "Stop when you’re done",
          body: "Say something, then tap Stop to put your words in the message box.",
        }
      : phase === "hearing"
        ? {
            anchor: "host-stt-draft",
            title: "Writing your words…",
            body: "Your host is turning the recording into text.",
          }
        : phase === "failed"
          ? {
              anchor: "host-stt-draft",
              title: "Try again",
              body: "Retry this recording, or dismiss it and make another.",
            }
          : heard
            ? {
                anchor: "host-stt-draft",
                title: "You’ve dictated a draft",
                body: "Nothing was sent. You can edit or clear your draft, or send it when you’re ready.",
              }
            : {
                anchor: "host-stt-mic",
                title: "Try dictation",
                body: "Tap the mic and say a few words. Your host hears this test, even if AI Dictation is on. Nothing goes to the chat automatically.",
              }
  return (
    <GuideTip
      {...hint}
      onClose={onExit}
      actions={
        !phase ? (
          <Button size="sm" variant={heard ? "default" : "ghost"} onClick={onExit}>
            {heard ? "Done" : "Skip"}
          </Button>
        ) : undefined
      }
    />
  )
}
