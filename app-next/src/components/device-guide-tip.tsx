/** A small, non-modal coachmark. The highlighted control remains the real, clickable control. */
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { SparklesIcon, XIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import "./device-guide-tip.css"

type Position = { top: number; left: number; width: number }

/** Guidance deliberately does not own navigation, focus, scroll locks or provider actions. */
export function DeviceGuideTip({
  anchor,
  title,
  body,
  actions,
  onClose,
}: {
  anchor: string
  title: string
  body: string
  actions?: ReactNode
  onClose: () => void
}) {
  const titleId = useId()
  const tip = useRef<HTMLElement>(null)
  const [dialog, setDialog] = useState<HTMLElement | null>(null)
  const [position, setPosition] = useState<Position>()
  useLayoutEffect(() => {
    let target: HTMLElement | null = null
    function update() {
      const match =
        Array.from(document.querySelectorAll<HTMLElement>("[data-setup-anchor]")).find(
          (element) =>
            element.dataset.setupAnchor === anchor && element.getClientRects().length > 0,
        ) ?? null
      if (target !== match) {
        target?.removeAttribute("data-ai-dictation-highlight")
        target = match
        if (target) {
          target.setAttribute("data-ai-dictation-highlight", "")
          target.scrollIntoView?.({ block: "nearest", inline: "nearest" })
        }
      }
      const container = target?.closest<HTMLElement>('[role="dialog"]') ?? null
      setDialog(container)
      if (container) return
      const margin = 12
      const width = Math.min(320, window.innerWidth - 2 * margin)
      const height = tip.current?.offsetHeight || 156
      const rect = target?.getBoundingClientRect()
      const left = Math.max(
        margin,
        Math.min(
          window.innerWidth - width - margin,
          rect ? rect.left : window.innerWidth - width - margin,
        ),
      )
      const below = (rect?.bottom ?? 0) + 10
      const above = (rect?.top ?? window.innerHeight) - height - 10
      const top =
        rect && below + height <= window.innerHeight - margin
          ? below
          : Math.max(margin, Math.min(above, window.innerHeight - height - margin))
      setPosition((previous) =>
        previous?.top === top && previous.left === left && previous.width === width
          ? previous
          : { top, left, width },
      )
    }
    update()
    const observer = new MutationObserver(update)
    observer.observe(document.body, { childList: true, subtree: true })
    const resize = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(update)
    if (tip.current) resize?.observe(tip.current)
    window.addEventListener("resize", update)
    window.addEventListener("scroll", update, true)
    return () => {
      observer.disconnect()
      resize?.disconnect()
      window.removeEventListener("resize", update)
      window.removeEventListener("scroll", update, true)
      target?.removeAttribute("data-ai-dictation-highlight")
    }
  }, [anchor])
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) onClose()
    }
    window.addEventListener("keydown", escape)
    return () => window.removeEventListener("keydown", escape)
  }, [onClose])
  return createPortal(
    <aside
      ref={tip}
      role="region"
      aria-labelledby={titleId}
      data-setup-tip
      className={cn(
        "z-[60] rounded-2xl border border-primary/40 bg-popover p-3 text-popover-foreground shadow-lg",
        dialog ? "sticky bottom-0 mx-1 mt-2 shrink-0" : "fixed",
      )}
      style={
        dialog
          ? undefined
          : position
            ? { ...position, maxHeight: "calc(100dvh - 24px)", overflowY: "auto" }
            : { visibility: "hidden" }
      }
    >
      <div className="flex items-start gap-2">
        <SparklesIcon className="mt-1 size-4 shrink-0 text-primary" aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-sm leading-5 font-semibold" aria-live="polite">
            {title}
          </h2>
          <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{body}</p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Exit setup guide"
          className="-mt-1 -mr-1 size-8 shrink-0"
          onClick={onClose}
        >
          <XIcon className="size-4" />
        </Button>
      </div>
      {actions && (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">{actions}</div>
      )}
    </aside>,
    dialog ?? document.body,
  )
}
