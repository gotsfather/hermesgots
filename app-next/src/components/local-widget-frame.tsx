/**
 * A widget's own HTML in the opaque-origin Canvas sandbox. It is never a full page: writes and opens
 * are refused, and what it asks of the host is a narrow read or a tool the reader already allowed.
 */
import { useEffect, useEffectEvent, useRef, useState } from "react"
import { WIDGET_READY_MESSAGE } from "@/lib/canvas-bridge"
import type { CanvasMode } from "@/lib/canvas-document"
import { callCanvas } from "@/lib/canvas-host"
import type { WidgetSource } from "@/lib/widget-snapshot"
import type { WidgetSize } from "@/lib/widget-sizes"
import type { HostConnection } from "@/lib/plugin-info"
import { isNative } from "@/lib/platform"
import { headFirst, widgetBridge, widgetPage } from "@/lib/widget-page"
import { widgetPalette } from "@/lib/widget-palette"
import { DocumentFrame } from "./document-frame"

export function LocalWidgetFrame({
  source,
  host,
  size,
  mode,
  stale,
  onUndrawable,
}: {
  source: WidgetSource
  host: HostConnection
  size: WidgetSize
  mode: CanvasMode
  stale: boolean
  /** The page can't be drawn. */
  onUndrawable: () => void
}) {
  const frame = useRef<HTMLIFrameElement>(null)
  const undrawable = useEffectEvent(onUndrawable)
  const [document, setDocument] = useState<string>()
  useEffect(() => {
    let live = true
    const body = headFirst(source.html)
    if (!body) {
      undrawable()
      return
    }
    widgetPage(body, {
      key: `widget:${host.baseUrl}:${host.apiKey}:${source.id}`,
      version: source.version,
      mode,
      tokens: widgetPalette(mode),
      size,
      native: isNative(),
    })
      .then((page) => {
        if (live) setDocument(page)
      })
      .catch(() => {
        if (live) undrawable()
      })
    return () => {
      live = false
    }
  }, [source, mode, size, host.baseUrl, host.apiKey])
  useEffect(() => {
    const ask = stale
      ? undefined
      : (shape: string, args: Record<string, unknown>) => callCanvas(host, source.id, shape, args)
    const hear = widgetBridge({
      source,
      frame: () => frame.current?.contentWindow ?? null,
      ask,
      tool: async (name, args) => {
        if (!ask) throw new Error("This widget needs its host.")
        return ask(name, args)
      },
    })
    const listen = (e: MessageEvent) => {
      if (e.source === frame.current?.contentWindow && e.data?.type === WIDGET_READY_MESSAGE) return
      hear(e)
    }
    window.addEventListener("message", listen)
    return () => window.removeEventListener("message", listen)
  }, [source, host, stale])
  return (
    <DocumentFrame
      ref={frame}
      title="Widget preview"
      tabIndex={-1}
      sandbox="allow-scripts"
      doc={document}
      className="pointer-events-none block size-full border-0"
      aria-hidden="true"
    />
  )
}
