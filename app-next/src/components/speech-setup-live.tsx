/** Live setup uses the host's catalogue and credential routes, the native model picker, and the
 * same recorder as the composer. Practice stays in a disposable draft, never sends a chat or logs. */
import { useEffect, useMemo, useState } from "react"
import { MicIcon } from "lucide-react"
import { useLiveQuery } from "dexie-react-hooks"
import { getSettings } from "@/lib/device-settings"
import { LocalModelSheet } from "@/components/local-model-sheet"
import { Button } from "@/components/ui/button"
import { localTakeSetup, localTranscriptionOn } from "@/chat-next/local-take"
import { bubbleAvailable, setBubbleLocalTranscription } from "@/lib/bubble"
import { isDesktop } from "@/lib/desktop"
import { liveHoldBridge } from "@/lib/desktop-dictation"
import { Draft, useDraftWords } from "@/lib/draft"
import type { GeneralSettings } from "@/lib/general-settings"
import { chosenModelId, pickerDetail, speechModelsFor, statusOf } from "@/lib/local-model"
import type { HostConnection } from "@/lib/plugin-info"
import { applySpeechSetup, readSpeechSetup } from "@/lib/speech-setup"
import { useLocalModels } from "@/lib/use-local-models"
import { useRead } from "@/lib/use-read"
import { useVoiceTake } from "@/screens/use-voice-take"
import { SpeechSetupFlow, type PracticeMode } from "./speech-setup"

async function setDeviceTranscription(on: boolean) {
  if (isDesktop()) {
    const current = await liveHoldBridge.settings()
    await liveHoldBridge.setSettings({ ...current, localTranscription: on })
  } else {
    await setBubbleLocalTranscription(on)
  }
  if ((await localTranscriptionOn()) !== on)
    throw new Error("Couldn’t change transcription on this device. Try again.")
}

export function PracticeTake({
  host,
  botId,
  name,
  mode,
  index,
  onResult,
}: {
  host: HostConnection
  botId: string
  name: string
  mode: PracticeMode
  index: number
  onResult: (words: string) => void
}) {
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- one disposable draft per exercise, while the recorder keeps its cancellation guard
  const draft = useMemo(() => new Draft(), [index])
  const words = useDraftWords(draft)
  const take = useVoiceTake({
    botId,
    botName: name,
    connection: { server: host.baseUrl, key: host.apiKey },
    scope: `speech-practice:${botId}:${index}`,
    draft,
    practice: mode,
    onSend: draft.set,
    end: <span aria-hidden />,
  })
  useEffect(() => onResult(words), [words, onResult])
  return (
    <div className="flex flex-col gap-2">
      {take.voice ? (
        <div className="overflow-hidden rounded-[26px] bg-card ring-1 ring-border">
          {take.voice}
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-[24px] bg-card p-2 ring-1 ring-border">
          <div className="min-w-0 flex-1 px-2 text-sm leading-relaxed">
            {words || <span className="text-muted-foreground">Your words appear here…</span>}
          </div>
          <Button
            size="icon-lg"
            aria-label="Record practice take"
            className="size-12"
            onClick={() => {
              draft.set("")
              take.onTalk()
            }}
          >
            <MicIcon />
          </Button>
        </div>
      )}
      {take.note && (
        <p role="status" className="text-sm text-destructive-ink">
          {take.note}
        </p>
      )}
      {words && !take.voice && (
        <p className="text-xs text-muted-foreground">Hear something different? Try another take.</p>
      )}
    </div>
  )
}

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
  const models = useLocalModels()
  const smartCleanup = useLiveQuery(
    async () => (models.available ? (await getSettings()).smartCleanup === true : false),
    [models.available],
  )
  const [deviceActive, setDeviceActive] = useState(false)
  const [deviceAvailable, setDeviceAvailable] = useState(!isDesktop())
  useEffect(() => {
    if (!models.available) return
    let alive = true
    void localTranscriptionOn()
      .then((on) => {
        if (alive) setDeviceActive(on)
      })
      .catch(() => undefined)
    if (isDesktop())
      void liveHoldBridge
        .availability()
        .then((answer) => {
          if (alive) setDeviceAvailable(answer.available)
        })
        .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [models.available])
  const selected = chosenModelId(models.state)
  const current = speechModelsFor(models.state).find(
    (model) => model.id === (models.pending.speech ?? selected),
  )
  const status = current ? statusOf(models.state, current.id) : undefined
  const offered = models.available && deviceAvailable && (isDesktop() || bubbleAvailable())
  return (
    <>
      <SpeechSetupFlow
        name={name}
        read={catalog.read}
        keyWrites={canWriteKeys}
        onRetry={catalog.again}
        onClose={onClose}
        device={
          offered
            ? {
                model: current?.title,
                ready: Boolean(selected && !models.pending.speech),
                active: deviceActive,
                detail:
                  status?.phase === "downloading"
                    ? `Downloading · ${Math.round(status.progress ?? 0)}%`
                    : current && pickerDetail(current),
                choose: () => models.setPicking(true),
              }
            : undefined
        }
        onApply={async (choice, useHostHere) => {
          if (catalog.read.state !== "read") throw new Error("Read the options before continuing.")
          await applySpeechSetup(host, choice, catalog.read.value, onHostEnabled)
          if (useHostHere) {
            await setDeviceTranscription(false)
            setDeviceActive(false)
          }
          onHostReady()
        }}
        onDeviceApply={async () => {
          if (!selected || models.pending.speech) throw new Error("Choose a model first.")
          await setDeviceTranscription(true)
          const setup = await localTakeSetup()
          if (!setup.local || setup.problem)
            throw new Error(setup.problem || "On-device transcription isn’t ready.")
          setDeviceActive(true)
        }}
        renderPractice={(mode, index, onResult) => (
          <PracticeTake
            host={host}
            botId={botId}
            name={name}
            mode={mode}
            index={index}
            onResult={onResult}
          />
        )}
      />
      {models.picking && offered && (
        <LocalModelSheet
          state={models.state}
          pending={models.pending}
          smartCleanup={smartCleanup}
          busy={models.busy}
          onPick={(id) => void models.choose(id)}
          onCleanup={(mode) => void models.chooseCleanup(mode)}
          onDownload={(id) => void models.download(id)}
          onDelete={(id) => void models.remove(id)}
          onClose={() => models.setPicking(false)}
        />
      )}
    </>
  )
}
