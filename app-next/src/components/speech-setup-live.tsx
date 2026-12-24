/** The live Host STT wizard only accesses the selected bot's host. */
import type { GeneralSettings } from "@/lib/general-settings"
import type { HostConnection } from "@/lib/plugin-info"
import { applySpeechSetup, readSpeechSetup } from "@/lib/speech-setup"
import { useRead } from "@/lib/use-read"
import { SpeechSetupFlow } from "./speech-setup"
import { PracticeTake } from "./dictation-practice-take"

export default function SpeechSetupLive({
  host,
  botId,
  name,
  canWriteKeys,
  onHostEnabled,
  onHostReady,
  onClose,
}: {
  host: HostConnection
  botId: string
  name: string
  canWriteKeys: boolean
  onHostEnabled: (block: GeneralSettings) => void
  onHostReady: () => void
  onClose: () => void
}) {
  const catalog = useRead(
    (signal) => readSpeechSetup(host, signal),
    "Couldn’t read this bot’s speech options.",
    `${host.baseUrl}\n${host.apiKey}`,
  )
  return (
    <SpeechSetupFlow
      name={name}
      read={catalog.read}
      keyWrites={canWriteKeys}
      onRetry={catalog.again}
      onClose={onClose}
      onApply={async (choice) => {
        if (catalog.read.state !== "read") throw new Error("Read the options before continuing.")
        await applySpeechSetup(host, choice, catalog.read.value, onHostEnabled)
        onHostReady()
      }}
      renderPractice={(index, onResult) => (
        <PracticeTake
          host={host}
          botId={botId}
          name={name}
          practice={{ route: "host" }}
          index={index}
          onResult={onResult}
        />
      )}
    />
  )
}
