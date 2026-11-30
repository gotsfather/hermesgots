import { useEffect } from "react"

import { createStore } from "@/lib/store"

/**
 * A kept version a canvas's page is showing in place of the current one (ADR 0177): read-only, so
 * the page reads its data as ever and every write is refused.
 */
export interface CanvasPreview {
  canvasId: string
  version: number
  html: string
}

/**
 * The one preview this device is showing, kept outside any screen: on a phone the version is picked
 * on the edit screen and drawn on the page's, so the pick has to outlive the screen it was made on.
 * The page lets it go when it is left.
 */
const previewing = createStore<CanvasPreview | null>(null)

export const showPreview = (preview: CanvasPreview) => previewing.set(preview)

/** Back to the current version; with an id, only where that canvas is the one being previewed. */
export function endPreview(canvasId?: string) {
  const held = previewing.get()
  if (held && (canvasId === undefined || held.canvasId === canvasId)) previewing.set(null)
}

/** How many of a canvas's screens are mounted, so the preview outlives a swap between them. */
const holders = new Map<string, number>()

/**
 * Keeps a canvas's preview while one of its screens is mounted, and lets it go once none is: the
 * release waits a task, so the page taking the edit screen's place (and a development build mounting
 * a screen twice) holds it again before it would end.
 */
export function useHoldPreview(canvasId: string) {
  useEffect(() => {
    holders.set(canvasId, (holders.get(canvasId) ?? 0) + 1)
    return () => {
      const left = (holders.get(canvasId) ?? 1) - 1
      if (left > 0) holders.set(canvasId, left)
      else holders.delete(canvasId)
      setTimeout(() => {
        if (!holders.get(canvasId)) endPreview(canvasId)
      })
    }
  }, [canvasId])
}

/** The preview of this canvas, where it has one. */
export function usePreview(canvasId: string): CanvasPreview | null {
  const held = previewing.use()
  return held && held.canvasId === canvasId ? held : null
}

/** What a page's write is told while it is a preview: nothing it does is kept. */
export const PREVIEW_REFUSAL = "This is a preview of an earlier version. Nothing on it is saved."
