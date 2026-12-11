/**
 * Preview and refresh-interval sheets for a Canvas's home-screen widget view (`canvas_widgets.py`).
 *
 * `CanvasWidgetPreview` fetches the host-rendered PNG (`GET canvases/{id}/widget/render`) for the
 * selected size and colour mode, lets the user switch between supported sizes and light/dark modes,
 * and offers a Refresh button (`POST canvases/{id}/widget/refresh`). `CanvasWidgetRefreshPicker`
 * lets the user choose the background refresh interval via a standard `PickGroup`.
 */
import { useCallback, useEffect, useState } from "react"
import { RefreshCwIcon } from "lucide-react"

import { Banner } from "@/components/banner"
import { Chip, ChipRow } from "@/components/chip"
import { PickGroup, PickRow } from "@/components/pick-row"
import { Popup, PopupContent, PopupHeader, PopupTitle } from "@/components/popup"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import type { CanvasMode, CanvasWidgetSize } from "@/lib/canvas-document"
import {
  WIDGET_REFRESH_OPTIONS,
  formatWidgetSize,
  type CanvasWidgetMeta,
} from "@/lib/canvas-widget"
import { serverConfig } from "@/lib/connection"
import type { Profile } from "@/lib/db"
import { refreshCanvasWidget, renderCanvasWidget } from "@/lib/hermes"
import { tell } from "@/lib/tell"

const ASPECT: Record<CanvasWidgetSize, string> = {
  "2x2": "aspect-square max-w-[200px]",
  "4x2": "aspect-[356/170] max-w-[356px]",
  "4x4": "aspect-square max-w-[320px]",
}

/**
 * Preview pop-up for a canvas's widget view: fetches and displays the host-rendered PNG across
 * supported sizes and light/dark modes, with an explicit Refresh action.
 */
export function CanvasWidgetPreview({
  open,
  onOpenChange,
  canvasId,
  canvasTitle,
  widget,
  profile,
  initialMode,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  canvasId: string
  canvasTitle: string
  widget: CanvasWidgetMeta
  profile: Profile
  initialMode: CanvasMode
}) {
  const [size, setSize] = useState<CanvasWidgetSize>(widget.defaultSize)
  const [mode, setMode] = useState<CanvasMode>(initialMode)
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)

  // Keep selected size valid if the widget's supported sizes change.
  const activeSize: CanvasWidgetSize = widget.sizes.includes(size) ? size : widget.defaultSize

  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    let objectUrl: string | null = null
    setLoading(true)
    setError(null)
    void renderCanvasWidget(serverConfig(profile), canvasId, {
      size: activeSize,
      mode,
      signal: controller.signal,
    })
      .then(({ blob }) => {
        if (controller.signal.aborted) return
        objectUrl = URL.createObjectURL(blob)
        setImageUrl(objectUrl)
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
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
  }, [open, profile, canvasId, activeSize, mode, nonce])

  const handleRefresh = useCallback(async () => {
    if (refreshing) return
    setRefreshing(true)
    setError(null)
    try {
      await refreshCanvasWidget(serverConfig(profile), canvasId, { size: activeSize, mode })
      setNonce((n) => n + 1)
      tell.success("Widget refreshed")
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.message ? err.message : "Couldn't refresh widget."
      setError(message)
    } finally {
      setRefreshing(false)
    }
  }, [refreshing, profile, canvasId, activeSize, mode])

  return (
    <Popup open={open} onOpenChange={onOpenChange}>
      <PopupContent>
        <PopupHeader>
          <PopupTitle>Widget preview</PopupTitle>
        </PopupHeader>
        <div data-canvas-widget-preview className="flex flex-col gap-4 px-4 pb-4">
          <div className="flex flex-col gap-2">
            {widget.sizes.length > 1 && (
              <ChipRow label="Widget size" role="radiogroup">
                {widget.sizes.map((one) => (
                  <Chip key={one} active={activeSize === one} onClick={() => setSize(one)}>
                    {formatWidgetSize(one)}
                  </Chip>
                ))}
              </ChipRow>
            )}
            <ChipRow label="Widget appearance" role="radiogroup">
              <Chip active={mode === "light"} onClick={() => setMode("light")}>
                Light
              </Chip>
              <Chip active={mode === "dark"} onClick={() => setMode("dark")}>
                Dark
              </Chip>
            </ChipRow>
          </div>

          {error && <Banner tone="error">{error}</Banner>}

          <div
            className={`flex min-h-[190px] items-center justify-center rounded-2xl p-4 ${
              mode === "dark" ? "bg-zinc-950" : "bg-muted/60"
            }`}
          >
            {loading && !imageUrl ? (
              <Skeleton
                data-widget-preview-skeleton
                className={`w-full rounded-2xl ${ASPECT[activeSize]}`}
              />
            ) : imageUrl ? (
              <img
                src={imageUrl}
                alt={`${canvasTitle} ${formatWidgetSize(activeSize)} ${mode} widget`}
                data-widget-preview-image
                className={`w-full rounded-2xl border border-border/60 shadow-sm ${ASPECT[activeSize]}`}
              />
            ) : (
              <p className="text-sm text-muted-foreground">No preview available.</p>
            )}
          </div>

          <div className="flex justify-end">
            <Button
              type="button"
              variant="secondary"
              data-widget-preview-refresh
              disabled={loading || refreshing}
              onClick={() => void handleRefresh()}
            >
              {refreshing ? (
                <Spinner className="size-4" />
              ) : (
                <RefreshCwIcon className="size-4" />
              )}
              Refresh
            </Button>
          </div>
        </div>
      </PopupContent>
    </Popup>
  )
}

/**
 * Radio picker sheet for a canvas widget's background refresh interval (`settings-ux` / `PickGroup`).
 */
export function CanvasWidgetRefreshPicker({
  open,
  onOpenChange,
  value,
  disabled,
  onPick,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  value: number
  disabled?: boolean
  onPick: (minutes: number) => void
}) {
  return (
    <Popup open={open} onOpenChange={onOpenChange}>
      <PopupContent size="md">
        <PopupHeader>
          <PopupTitle>Refresh interval</PopupTitle>
        </PopupHeader>
        <div data-canvas-widget-refresh-picker className="px-4 pb-4">
          <PickGroup mode="choose" label="Refresh interval">
            {WIDGET_REFRESH_OPTIONS.map((option) => (
              <PickRow
                key={option.minutes}
                title={option.label}
                selected={option.minutes === value}
                disabled={disabled}
                onPick={() => {
                  onPick(option.minutes)
                  onOpenChange(false)
                }}
              />
            ))}
          </PickGroup>
        </div>
      </PopupContent>
    </Popup>
  )
}
