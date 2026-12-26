/** One resting phone composer: review in the existing writer, never submit from here. */
import { ArrowUpIcon, MicIcon, PaperclipIcon, PlusIcon, SquareIcon } from "lucide-react"
import {
  useCallback,
  useEffect,
  useRef,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react"
import { pastedFiles } from "@/lib/attachment-caps"
import { afterPageMoves } from "@/lib/motion"
import type { SessionMode } from "@/lib/session-work"
import { cn } from "@/lib/utils"
import { ModeBadge } from "./mode-badge"

/** What a resting single-row box opens: the place's start page, named for the field's label. */
export interface PlaceLauncher {
  label: string
  onOpen: () => void
  opener?: RefObject<HTMLButtonElement | null>
}

export interface CompactComposerPlus {
  label: string
  onClick: () => void
  anchor?: RefObject<HTMLButtonElement | null>
  open?: boolean
  mode?: SessionMode
}

/** Spotlight's already-existing list field opens the writer on focus. Keeping its textarea
 * preserves the native board's caret and paste handoff; it is not a second multiline editor. */
interface ActivatingField {
  ref?: RefObject<HTMLTextAreaElement | null>
  onText?: (text: string, caret: number) => void
  onCaret?: (start: number, end: number) => void
  onKey?: (event: KeyboardEvent<HTMLTextAreaElement>) => void
  onPasteFiles?: (files: File[]) => void
  onEscape?: (ready: boolean) => void
  autoFocus?: boolean
}

interface CompactComposerLauncherProps {
  text: string
  placeholder: string
  fieldLabel: string
  /** A known file count, or true where the existing place only reports whether it has files. */
  files?: number | boolean
  ready?: boolean
  /** The + that opens this place's add sheet; left out where the full box has no +. */
  plus?: CompactComposerPlus
  /** The full box's own leading controls, in place of `plus`, so the row offers what the box does. */
  lead?: ReactNode
  /** The full box's own end controls, in place of the launcher's Send, mic or Stop. A submit among
   * them opens the writer for review rather than sending. */
  trail?: ReactNode
  onOpen: () => void
  opener?: RefObject<HTMLButtonElement | null>
  activatingField?: ActivatingField
  /** Only a positively checked, selected dictation route may supply this action. */
  onTalk?: () => void
  /** Existing chat stopping semantics; a place that cannot stop work does not supply it. */
  stop?: { label: string; onClick: () => void }
}

const round = "inline-flex size-11 shrink-0 items-center justify-center rounded-full"
const field =
  "flex h-11 min-w-0 flex-1 items-center gap-1 overflow-hidden rounded-lg text-left text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
const ESCAPE_TWICE_MS = 800

export function CompactComposerLauncher({
  text,
  placeholder,
  fieldLabel,
  files,
  ready,
  plus,
  lead,
  trail,
  onOpen,
  opener,
  activatingField,
  onTalk,
  stop,
}: CompactComposerLauncherProps) {
  const held = Boolean(text.trim() || ready || files)
  const words = useRef<HTMLTextAreaElement>(null)
  const lastEscape = useRef(-Infinity)
  const fieldRef = activatingField?.ref
  const attachField = useCallback(
    (node: HTMLTextAreaElement | null) => {
      words.current = node
      if (fieldRef) fieldRef.current = node
    },
    [fieldRef],
  )
  const autoFocus = activatingField?.autoFocus
  useEffect(() => {
    if (!autoFocus) return
    return afterPageMoves(() => words.current?.focus())
  }, [autoFocus])
  const attachment = files ? (
    <span
      aria-label={
        typeof files === "number"
          ? `${files} file${files === 1 ? "" : "s"} attached`
          : "Files attached"
      }
      className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground"
    >
      <PaperclipIcon aria-hidden className="size-4" />
      {typeof files === "number" && files}
    </span>
  ) : null

  return (
    <form
      data-compact-launcher=""
      data-layout="single-row"
      className="flex h-[52px] shrink-0 items-center gap-1 px-1 py-1"
      onSubmit={(event) => {
        event.preventDefault()
        if (held || trail !== undefined) onOpen()
      }}
    >
      {lead ??
        (plus ? (
          <button
            ref={plus.anchor}
            type="button"
            aria-label={plus.label}
            aria-haspopup="dialog"
            aria-expanded={plus.open}
            onClick={plus.onClick}
            className={cn(round, "relative text-muted-foreground hover:bg-accent")}
          >
            <PlusIcon aria-hidden className="size-5" />
            {plus.mode && <ModeBadge mode={plus.mode} />}
          </button>
        ) : (
          <span aria-hidden className="w-2 shrink-0" />
        ))}
      {activatingField ? (
        <div data-slot="composer-field" className={field}>
          {attachment}
          <textarea
            ref={attachField}
            rows={1}
            wrap="off"
            inputMode="none"
            value={text}
            aria-label={fieldLabel}
            placeholder={placeholder}
            onFocus={onOpen}
            onChange={(event) =>
              activatingField.onText?.(event.target.value, event.target.selectionStart)
            }
            onSelect={(event) =>
              activatingField.onCaret?.(
                event.currentTarget.selectionStart,
                event.currentTarget.selectionEnd,
              )
            }
            onPaste={(event) => {
              if (!activatingField.onPasteFiles) return
              const files = pastedFiles(event.clipboardData)
              if (!files.length) return
              event.preventDefault()
              activatingField.onPasteFiles(files)
            }}
            onKeyDown={(event) => {
              activatingField.onKey?.(event)
              if (event.defaultPrevented) return
              if (event.key === "Escape") {
                if (!text) return activatingField.onEscape?.(held)
                const now = performance.now()
                if (now - lastEscape.current > ESCAPE_TWICE_MS) {
                  lastEscape.current = now
                  return
                }
                lastEscape.current = -Infinity
                event.preventDefault()
                activatingField.onText?.("", 0)
                return
              }
              if (
                event.key !== "Enter" ||
                event.shiftKey ||
                event.nativeEvent.isComposing ||
                !window.matchMedia?.("(hover: hover) and (pointer: fine)").matches
              )
                return
              event.preventDefault()
              if (held) onOpen()
            }}
            className="block h-11 w-full min-w-0 flex-1 resize-none overflow-hidden bg-transparent py-2.5 text-base leading-6 text-ellipsis whitespace-nowrap outline-none placeholder:text-muted-foreground"
          />
        </div>
      ) : (
        <button
          type="button"
          ref={opener}
          data-slot="composer-field"
          aria-label={fieldLabel}
          onClick={onOpen}
          className={field}
        >
          {attachment}
          <span className={cn("truncate", !text.trim() && "text-muted-foreground")}>
            {text || placeholder}
          </span>
        </button>
      )}
      {/* A draft always opens review, then an empty working conversation can stop, then a confirmed
          microphone can talk. Everything else has a disabled Send. No hidden target is submitted. */}
      <span data-slot="composer-controls" className="inline-flex shrink-0 items-center gap-1">
        {trail !== undefined ? (
          trail
        ) : !held && stop ? (
          <button
            type="button"
            aria-label={stop.label}
            onClick={stop.onClick}
            className={cn(round, "bg-foreground text-background")}
          >
            <SquareIcon aria-hidden className="size-3.5 fill-current" />
          </button>
        ) : !held && onTalk ? (
          <button
            type="button"
            aria-label="Talk"
            onClick={onTalk}
            className={cn(round, "bg-background text-foreground ring-1 ring-border")}
          >
            <MicIcon aria-hidden className="size-5" />
          </button>
        ) : (
          <button
            type="submit"
            data-sound="none"
            aria-label={held ? "Review and send" : "Send"}
            disabled={!held}
            className={cn(
              round,
              held
                ? "bg-(--hub) text-primary-foreground"
                : "bg-muted-foreground/25 text-background",
            )}
          >
            <ArrowUpIcon aria-hidden className="size-5" />
          </button>
        )}
      </span>
    </form>
  )
}
