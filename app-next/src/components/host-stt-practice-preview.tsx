/** Storybook-only simulated recording states in the real thread chrome and composer. */
import { useState } from "react"
import { BOTS } from "./bots"
import { Composer } from "./composer"
import { Hub } from "./hub"
import { useDevice } from "./responsive"
import { StartEmpty } from "./start-empty"
import { StartBack } from "./thread-bar"
import { VoiceBar, type VoiceState } from "./voice-bar"
import { HostSttPracticeTip } from "./host-stt-practice-tip"

export type HostPracticeMoment = "mic" | "listening" | "heard" | "failed"

export function HostSttPracticePreview({ start = "mic" }: { start?: HostPracticeMoment }) {
  const bot = BOTS[0]
  const phone = useDevice() === "phone"
  const [guided, setGuided] = useState(true)
  const [phase, setPhase] = useState<VoiceState | undefined>(
    start === "listening" || start === "failed" ? start : undefined,
  )
  const [heard, setHeard] = useState(start === "heard")
  const [words, setWords] = useState(start === "heard" ? "Help me plan my day." : "")
  const exit = () => {
    setGuided(false)
    setPhase(undefined)
  }
  const finish = () => {
    setPhase(undefined)
    setWords("Help me plan my day.")
    setHeard(true)
  }
  const voice = phase ? (
    <VoiceBar
      state={phase}
      levels={[4, 8, 12, 6, 9, 15, 8, 4]}
      startedAt={1735000000000 - 3_000}
      failure={phase === "failed" ? "Couldn’t write down what you said." : undefined}
      onCancel={() => setPhase(undefined)}
      onStop={finish}
      onRetry={finish}
      onSend={finish}
      end={<span aria-hidden />}
      stopGuideAnchor="host-stt-stop"
    />
  ) : undefined
  return (
    <Hub
      bot={bot}
      place="threads"
      bare={phone}
      noRow
      head={<StartBack phone={phone} backTo="Profile" onBack={exit} />}
      dock={
        <Composer
          botName={bot.name}
          value={words}
          onChange={setWords}
          onTalk={() => setPhase("listening")}
          onSend={() => {
            setWords("")
            exit()
          }}
          voice={voice}
          micGuideAnchor={guided ? "host-stt-mic" : undefined}
          draftGuideAnchor={guided ? "host-stt-draft" : undefined}
          edge={
            guided ? <HostSttPracticeTip phase={phase} heard={heard} onExit={exit} /> : undefined
          }
        />
      }
    >
      <StartEmpty bot={bot} />
    </Hub>
  )
}
