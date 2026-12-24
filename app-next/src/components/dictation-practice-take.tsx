/** A practice recording uses the composer's real recorder, but a disposable draft and explicit
 * route ensure it can neither send a chat nor record anything in the ordinary dictation history. */
import { useEffect, useMemo } from "react"
import { MicIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Draft, useDraftWords } from "@/lib/draft"
import type { HostConnection } from "@/lib/plugin-info"
import { useVoiceTake, type VoicePractice } from "@/screens/use-voice-take"

export function PracticeTake({
  host,
  botId,
  name,
  practice,
  index,
  onResult,
}: {
  host?: HostConnection
  botId?: string
  name: string
  practice: VoicePractice
  index: number
  onResult: (words: string) => void
}) {
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- one disposable draft per exercise, while the recorder keeps its cancellation guard
  const draft = useMemo(() => new Draft(), [index])
  const words = useDraftWords(draft)
  const take = useVoiceTake({
    botId: botId ?? "local-practice",
    botName: name,
    connection: host ? { server: host.baseUrl, key: host.apiKey } : undefined,
    scope: `dictation-practice:${botId ?? "device"}:${index}`,
    draft,
    practice,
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
