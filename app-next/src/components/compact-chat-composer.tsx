/** The resting chat launcher never submits; explicit review takes place in the same writer. */
import { ArrowUpIcon, MicIcon, PlusIcon, SquareIcon, PaperclipIcon } from "lucide-react"
import type { RefObject, ReactNode } from "react"
import { useDraftWords, type Draft } from "@/lib/draft"
import { cn } from "@/lib/utils"
import { ComposerBox } from "./composer"
import { ModeBadge } from "./mode-badge"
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
  const typed = words.trim().length > 0 || ready
  const addLabel = mode
    ? `Add a photo, file or skill. Mode: ${MODE_WORDS[mode]}`
    : "Add a photo, file or skill"
  const round = "inline-flex size-11 shrink-0 items-center justify-center rounded-full"
  return (
    <div className="relative flex flex-col gap-2 px-4" data-compact-chat>
      {note}
      <ComposerBox>
        <div className="flex min-h-[52px] items-center gap-1 px-1 py-1">
          <button
            ref={plusAnchor}
            type="button"
            aria-label={addLabel}
            aria-haspopup="dialog"
            aria-expanded={plusOpen}
            onClick={onPlus}
            className={cn(round, "relative text-muted-foreground hover:bg-accent")}
          >
            <PlusIcon className="size-5" />
            {mode && <ModeBadge mode={mode} />}
          </button>
          <button
            type="button"
            data-slot="composer-field"
            aria-label={`Message ${botName}. Open full composer`}
            onClick={onOpen}
            className="flex h-11 min-w-0 flex-1 items-center gap-1 overflow-hidden rounded-lg text-left text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {files > 0 && (
              <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                <PaperclipIcon className="size-4" />
                {files}
              </span>
            )}
            <span className={cn("truncate", !words && "text-muted-foreground")}>
              {words ||
                (offline
                  ? `${botName} is offline`
                  : busy
                    ? "Add to it, or ask something next"
                    : `Message ${botName}`)}
            </span>
          </button>
          {busy && !typed ? (
            <button
              type="button"
              aria-label={`Stop ${botName}`}
              onClick={onStop}
              className={cn(round, "bg-foreground text-background")}
            >
              <SquareIcon className="size-3.5 fill-current" />
            </button>
          ) : micReady && !typed ? (
            <button
              type="button"
              aria-label="Talk"
              onClick={onTalk}
              className={cn(round, "bg-background text-foreground ring-1 ring-border")}
            >
              <MicIcon className="size-5" />
            </button>
          ) : (
            <button
              type="button"
              aria-label={typed ? "Review and send" : "Send"}
              disabled={!typed}
              onClick={onOpen}
              className={cn(
                round,
                typed
                  ? "bg-(--hub) text-primary-foreground"
                  : "bg-muted-foreground/25 text-background",
              )}
            >
              <ArrowUpIcon className="size-5" />
            </button>
          )}
        </div>
      </ComposerBox>
    </div>
  )
}
