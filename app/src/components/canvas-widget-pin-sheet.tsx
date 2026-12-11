/**
 * Size picker and live preview sheet for pinning a Canvas widget to the Android home screen.
 *
 * Fetches the host-rendered PNG for the selected size in the current theme mode, then passes the
 * PNG alongside the canvas and bot credentials to `CanvasWidgetPlugin.pinWidget` so the pinned
 * widget renders immediately with zero blank flash.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { Banner } from "@/components/banner"
import { Chip, ChipRow } from "@/components/chip"
import { Popup, PopupContent, PopupHeader, PopupTitle } from "@/components/popup"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import type { CanvasMode, CanvasWidgetSize } from "@/lib/canvas-document"
import { formatWidgetSize, type CanvasWidgetMeta } from "@/lib/canvas-widget"
import { blobToDataUrl, pinCanvasWidget } from "@/lib/canvas-widget-native"
import type { Canvas } from "@/lib/canvases"
import { serverConfig } from "@/lib/connection"
import type { Profile } from "@/lib/db"
import { renderCanvasWidget } from "@/lib/hermes"

const ASPECT: Record<CanvasWidgetSize, string> = {
  "2x2": "aspect-square max-w-[200px]",
  "4x2": "aspect-[356/170] max-w-[356px]",
  "4x4": "aspect-square max-w-[320px]",
}

export function CanvasWidgetPinSheet({
  open,
  onOpenChange,
  canvas,
  widget,
  profile,
  mode,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  canvas: Canvas
  widget: CanvasWidgetMeta
  profile: Profile
  mode: CanvasMode
}) {
  const [size, setSize] = useState<CanvasWidgetSize>(widget.defaultSize)
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [pinning, setPinning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const blobRef = useRef<Blob | null>(null)

  const activeSize: CanvasWidgetSize = widget.sizes.includes(size) ? size : widget.defaultSize
  const config = useMemo(
    () => serverConfig({ baseUrl: profile.baseUrl, apiKey: profile.apiKey }),
    [profile.baseUrl, profile.apiKey],
  )

  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    let objectUrl: string | null = null
    blobRef.current = null
    setLoading(true)
    setError(null)
    void renderCanvasWidget(config, canvas.id, {
      size: activeSize,
      mode,
      signal: controller.signal,
    })
      .then((blob) => {
        if (controller.signal.aborted) return
        blobRef.current = blob
        objectUrl = URL.createObjectURL(blob)
        setImageUrl(objectUrl)
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        blobRef.current = null
        setImageUrl(null)
        setError(err instanceof Error && err.message ? err.message : "Couldn't render widget.")
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [open, config, canvas.id, activeSize, mode])

  const handlePin = useCallback(async () => {
    if (pinning) return
    setPinning(true)
    setError(null)
    try {
      const previewPng = blobRef.current
        ? await blobToDataUrl(blobRef.current).catch(() => undefined)
        : undefined
      await pinCanvasWidget(
        { id: profile.id, baseUrl: profile.baseUrl, apiKey: profile.apiKey },
        canvas,
        {
          size: activeSize,
          previewPng,
          previewMode: mode,
        },
      )
      onOpenChange(false)
    } catch (err: unknown) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : "Couldn't add this widget to your home screen.",
      )
    } finally {
      setPinning(false)
    }
  }, [pinning, profile.id, profile.baseUrl, profile.apiKey, canvas, activeSize, mode, onOpenChange])

  return (
    <Popup open={open} onOpenChange={onOpenChange}>
      <PopupContent>
        <PopupHeader>
          <PopupTitle>Add widget to Home Screen</PopupTitle>
        </PopupHeader>
        <div data-canvas-widget-pin-sheet className="flex flex-col gap-4 px-4 pb-4">
          {widget.sizes.length > 1 && (
            <ChipRow label="Widget size" role="radiogroup">
              {widget.sizes.map((one) => (
                <Chip key={one} active={activeSize === one} onClick={() => setSize(one)}>
                  {formatWidgetSize(one)}
                </Chip>
              ))}
            </ChipRow>
          )}

          {error && <Banner tone="error">{error}</Banner>}

          <div
            className={`flex min-h-[190px] items-center justify-center rounded-2xl p-4 ${
              mode === "dark" ? "bg-background" : "bg-muted/60"
            }`}
          >
            {loading && !imageUrl ? (
              <Skeleton
                data-widget-pin-skeleton
                className={`w-full rounded-2xl ${ASPECT[activeSize]}`}
              />
            ) : imageUrl ? (
              <img
                src={imageUrl}
                alt={`${canvas.title} ${formatWidgetSize(activeSize)} ${mode} widget`}
                data-widget-pin-image
                className={`w-full rounded-2xl border border-border/60 shadow-sm ${ASPECT[activeSize]}`}
              />
            ) : (
              <p className="text-sm text-muted-foreground">No preview available.</p>
            )}
          </div>

          <div className="flex justify-end">
            <Button
              type="button"
              data-widget-pin-confirm
              disabled={pinning}
              onClick={() => void handlePin()}
            >
              {pinning ? <Spinner className="size-4" /> : null}
              Add widget
            </Button>
          </div>
        </div>
      </PopupContent>
    </Popup>
  )
}
