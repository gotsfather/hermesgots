/** The resting chat launcher never submits; explicit review takes place in the same writer. */
import type { RefObject, ReactNode } from "react"
import { useDraftWords, type Draft } from "@/lib/draft"
import { ComposerBox } from "./composer"
import { CompactComposerLauncher } from "./compact-composer-launcher"
import { MODE_WORDS, type SessionMode } from "@/lib/session-work"

export function CompactChatComposer({
  draft,
  botName,
  ready,
  files,
  busy,
  onOpen,
  onPlus,
  plusAnchor,
  plusOpen,
  onTalk,
  onStop,
  mode,
  micReady,
  note,
  offline,
}: {
  draft: Draft
  botName: string
  ready: boolean
  files: number
  busy: boolean
  onOpen: () => void
  onPlus: () => void
  plusAnchor: RefObject<HTMLButtonElement | null>
  plusOpen: boolean
  onTalk: () => void
  onStop: () => void
  mode?: SessionMode
  micReady: boolean
  note?: ReactNode
  offline?: boolean
}) {
  const words = useDraftWords(draft)
  return (
    <div className="relative flex flex-col gap-2 px-4" data-compact-chat>
      {note}
      <ComposerBox>
        <CompactComposerLauncher
          text={words}
          placeholder={
            offline
              ? `${botName} is offline`
              : busy
                ? "Add to it, or ask something next"
                : `Message ${botName}`
          }
          fieldLabel={`Message ${botName}. Open full composer`}
          files={files}
          ready={ready}
          plus={{
            label: mode
              ? `Add a photo, file or skill. Mode: ${MODE_WORDS[mode]}`
              : "Add a photo, file or skill",
            onClick: onPlus,
            anchor: plusAnchor,
            open: plusOpen,
            mode,
          }}
          onOpen={onOpen}
          onTalk={micReady ? onTalk : undefined}
          stop={busy ? { label: `Stop ${botName}`, onClick: onStop } : undefined}
        />
      </ComposerBox>
    </div>
  )
}
