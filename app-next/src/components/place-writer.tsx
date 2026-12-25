/** A place without a separate start route keeps its controller and presents its existing dock
 * in a phone-only full-page writer. Nothing is submitted from the collapsed launcher. */
import { Dialog } from "@base-ui/react/dialog"
import { ArrowUpIcon, MicIcon, PlusIcon, PaperclipIcon } from "lucide-react"
import { useRef, useState, useEffect, type ReactNode } from "react"
import { useWide } from "@/lib/media"
import { afterPageMoves, morphBox } from "@/lib/motion"
import { cn } from "@/lib/utils"
import type { Bot } from "./bots"
import { ComposerBox } from "./composer"
import { HubScope } from "./hub-scope"
import { InSlot, type Slots } from "./lineup-gather"
import { OverlayFrameContext, useOverlayLayer } from "./overlay"
import { StartBack } from "./thread-bar"

export interface PlaceWriterOptions {
  enabled: boolean
  scope: string
  title: string
  text: string
  placeholder: string
  bot?: Bot
  hasFiles?: boolean
  focus?: boolean
  onPlus?: () => void
  /** Pass only an affirmatively ready, existing voice action. */
  onTalk?: () => void
}
const round = "inline-flex size-11 shrink-0 items-center justify-center rounded-full"

// oxlint-disable-next-line react/only-export-components
export function usePlaceWriter(options: PlaceWriterOptions) {
  const { enabled, scope, title, text, placeholder, bot, hasFiles, onTalk } = options
  const wide = useWide()
  const compact = enabled && !wide
  const [opened, setOpened] = useState<string>()
  const [portal, setPortal] = useState<HTMLDivElement | null>(null)
  const frame = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const action = useRef<"focus" | "plus" | "talk" | undefined>(undefined)
  const recent = useRef(options)
  useEffect(() => {
    recent.current = options
  }, [options])
  const showing = compact && opened === scope
  if (opened !== undefined && (!compact || opened !== scope)) {
    setOpened(undefined)
  }
  const open = (intent: "focus" | "plus" | "talk" = "focus") => {
    action.current = intent
    morphBox(() => setOpened(scope))
  }
  const close = () => {
    action.current = undefined
    morphBox(() => setOpened(undefined))
    afterPageMoves(() => opener.current?.focus({ preventScroll: true }))
  }
  useOverlayLayer(showing, close)
  useEffect(() => {
    if (!showing || !portal) return
    return afterPageMoves(() => {
      const intent = action.current
      action.current = undefined
      if (intent === "plus" && recent.current.onPlus) recent.current.onPlus()
      else if (intent === "talk" && recent.current.onTalk) recent.current.onTalk()
      else if (intent === "focus" && recent.current.focus !== false)
        frame.current
          ?.querySelector<HTMLTextAreaElement>("textarea")
          ?.focus({ preventScroll: true })
    })
  }, [showing, portal])
  return {
    showing,
    open,
    close,
    present(dock: ReactNode, over: ReactNode) {
      if (!compact || !dock) return { dock, over }
      const ready = Boolean(text.trim() || hasFiles)
      const launcher = (
        <div className="px-4" data-place-launcher="" data-start-box="">
          <ComposerBox>
            <div className="flex min-h-[52px] items-center gap-1 px-1 py-1">
              <button
                type="button"
                className={cn(round, "text-muted-foreground hover:bg-accent")}
                aria-label={`Open ${title} actions`}
                onClick={() => open("plus")}
              >
                <PlusIcon className="size-5" />
              </button>
              <button
                type="button"
                ref={opener}
                data-slot="composer-field"
                className={cn(
                  "flex h-11 min-w-0 flex-1 items-center gap-1 text-left",
                  !ready && "text-muted-foreground",
                )}
                aria-label={`Open ${title} composer`}
                onClick={() => open("focus")}
              >
                {hasFiles && <PaperclipIcon className="size-4 shrink-0" />}
                <span className="truncate">
                  {text.trim() || (hasFiles ? "Files attached" : placeholder)}
                </span>
              </button>
              {!ready && onTalk ? (
                <button
                  type="button"
                  aria-label="Talk"
                  className={cn(round, "bg-background ring-1 ring-border")}
                  onClick={() => open("talk")}
                >
                  <MicIcon className="size-5" />
                </button>
              ) : (
                <button
                  type="button"
                  aria-label={ready ? "Review and send" : "Send"}
                  disabled={!ready}
                  className={cn(
                    round,
                    ready
                      ? "bg-(--hub) text-primary-foreground"
                      : "bg-muted-foreground/25 text-background",
                  )}
                  onClick={() => open("focus")}
                >
                  <ArrowUpIcon className="size-5" />
                </button>
              )}
            </div>
          </ComposerBox>
        </div>
      )
      if (!showing) return { dock: launcher, over }
      const content = (
        <div ref={frame} className="flex h-full flex-col">
          <StartBack phone backTo={title} onBack={close} />
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-6 text-center">
            <h1 className="text-xl font-semibold">{title}</h1>
          </div>
          <div className="shrink-0 pb-[max(0.5rem,var(--safe-bottom))]">{dock}</div>
          {over}
        </div>
      )
      return {
        dock: undefined,
        over: (
          <div ref={setPortal} className="contents">
            {portal && (
              <Dialog.Root
                open
                modal
                onOpenChange={(next) => {
                  if (!next) close()
                }}
              >
                <Dialog.Portal container={portal} className="contents">
                  <Dialog.Popup
                    aria-label={`${title} composer`}
                    aria-modal="true"
                    initialFocus={false}
                    finalFocus={false}
                    className="fixed inset-0 z-30 overflow-hidden bg-background text-foreground outline-none"
                  >
                    <OverlayFrameContext.Provider value={portal}>
                      {bot ? (
                        <HubScope bot={bot} className="h-full">
                          {content}
                        </HubScope>
                      ) : (
                        content
                      )}
                    </OverlayFrameContext.Provider>
                  </Dialog.Popup>
                </Dialog.Portal>
              </Dialog.Root>
            )}
          </div>
        ),
      }
    },
  }
}
export function PlaceWriterSlots({
  slots,
  dock,
  over,
  ...options
}: PlaceWriterOptions & {
  slots: Slots
  dock: ReactNode
  over: ReactNode
}) {
  const writer = usePlaceWriter(options)
  const parts = writer.present(dock, over)
  return (
    <>
      <InSlot slot={slots.dock}>{parts.dock}</InSlot>
      <InSlot slot={slots.over}>{parts.over}</InSlot>
    </>
  )
}
