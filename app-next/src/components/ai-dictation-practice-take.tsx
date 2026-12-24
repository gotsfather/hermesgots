/** A disposable device practice recording over the same native LocalTake and Dune bar as chat.
 * No host connection, composer draft, Send, or dictation-history writer participates. */
import { useEffect, useRef, useState } from "react"
import { MicIcon } from "lucide-react"
import { LocalVoiceBar } from "@/components/local-voice-bar"
import { VoiceBar, type VoiceState } from "@/components/voice-bar"
import { Button } from "@/components/ui/button"
import { LocalTake, localTakeSetup, type LocalTakeStage } from "@/chat-next/local-take"
import { micError } from "@/chat-next/take"
import type { LocalModelBridge } from "@/lib/local-model-bridge"

// A skipped exercise may unmount while its native model is finishing. Wait for that work before
// letting another practice recording reach this device's model.
let retired = Promise.resolve()

export function AIDictationPracticeTake({
  bridge,
  enabled,
  onResult,
}: {
  bridge: LocalModelBridge
  enabled: () => Promise<boolean>
  onResult: (words: string) => void
}) {
  const [words, setWords] = useState("")
  const [state, setState] = useState<VoiceState>()
  const [levels, setLevels] = useState<number[]>()
  const [streamed, setStreamed] = useState<string[]>([])
  const [stage, setStage] = useState<LocalTakeStage>("writing")
  const [note, setNote] = useState<string>()
  const [failure, setFailure] = useState<string>()
  const take = useRef<LocalTake>(undefined)
  const finishing = useRef<Promise<void>>(undefined)
  const generation = useRef(0)
  const starting = useRef(false)
  const retire = () => {
    generation.current++
    starting.current = false
    const current = take.current
    const work = finishing.current
    take.current = undefined
    finishing.current = undefined
    if (current)
      retired = Promise.allSettled([retired, current.cancel(), work]).then(() => undefined)
  }
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- retire reads only refs; always cancel on unmount
  useEffect(() => () => retire(), [])
  useEffect(() => onResult(words), [words, onResult])

  const reset = () => {
    retire()
    setState(undefined)
    setStreamed([])
    setLevels(undefined)
    setStage("writing")
    setFailure(undefined)
  }
  const start = async () => {
    if (starting.current || take.current) return
    starting.current = true
    const issued = ++generation.current
    setWords("")
    setNote(undefined)
    try {
      await retired
      const setup = await localTakeSetup(bridge, enabled)
      if (issued !== generation.current) return
      if (!setup.local || setup.problem) {
        setNote(setup.problem || "AI Dictation isn’t enabled.")
        return
      }
      const current = new LocalTake(
        bridge,
        (next) => {
          if (issued === generation.current) setLevels(next)
        },
        (next) => {
          if (issued === generation.current) setStreamed(next)
        },
        (next) => {
          if (issued === generation.current) setStage(next)
        },
      )
      take.current = current
      setState("listening")
      await current.start()
      if (issued !== generation.current) await current.cancel()
    } catch (error) {
      if (issued !== generation.current) return
      reset()
      setNote(micError(error))
    } finally {
      if (issued === generation.current) starting.current = false
    }
  }

  const stop = () => {
    const current = take.current
    if (!current || finishing.current) return
    setState("hearing")
    setStage("writing")
    let work!: Promise<void>
    work = (async () => {
      try {
        const result = await current.finish()
        if (take.current !== current) return
        take.current = undefined
        setState(undefined)
        setStreamed([])
        setLevels(undefined)
        setStage("writing")
        if (result.text.trim()) setWords(result.text.trim())
        else setNote("Nothing was heard. Try again.")
      } catch (error) {
        if (take.current !== current) return
        setFailure(
          error instanceof Error && error.message
            ? error.message
            : "Couldn’t write down what you said.",
        )
        setState("failed")
      } finally {
        if (finishing.current === work) finishing.current = undefined
      }
    })()
    finishing.current = work
  }

  return (
    <div className="flex flex-col gap-2">
      {state ? (
        <div className="overflow-hidden rounded-[26px] bg-card ring-1 ring-border">
          {state === "failed" ? (
            <VoiceBar
              state="failed"
              failure={failure}
              onCancel={reset}
              onStop={stop}
              onSend={stop}
              onRetry={stop}
              end={<span aria-hidden />}
            />
          ) : (
            <LocalVoiceBar
              state={state}
              words={streamed}
              levels={levels}
              cleaning={stage === "cleaning"}
              onCancel={reset}
              onStop={stop}
              onSend={stop}
              end={<span aria-hidden />}
            />
          )}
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
            onClick={() => void start()}
          >
            <MicIcon />
          </Button>
        </div>
      )}
      {note && (
        <p role="status" className="text-sm text-destructive-ink">
          {note}
        </p>
      )}
      {words && !state && (
        <p className="text-xs text-muted-foreground">Hear something different? Try another take.</p>
      )}
    </div>
  )
}
