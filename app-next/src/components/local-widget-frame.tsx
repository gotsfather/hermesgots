/**
 * A widget's own HTML in the opaque-origin Canvas sandbox. It is never a full page: writes and opens
 * are refused, and the only network reads are narrow host reads. By default a page with tools or
 * unusual markup falls back to the host's picture; with Developer › Draw on this device (`phone`)
 * there is no picture to fall back to, so a tool goes to the host, which answers only one the reader
 * already allowed, and markup ahead of the head is dropped (ADR 0315).
 */
import { useEffect, useEffectEvent, useRef, useState } from "react"
import { WIDGET_READY_MESSAGE } from "@/lib/canvas-bridge"
import type { CanvasMode } from "@/lib/canvas-document"
import { callCanvas } from "@/lib/canvas-host"
import type { WidgetSource } from "@/lib/widget-snapshot"
import type { WidgetSize } from "@/lib/widget-sizes"
import type { HostConnection } from "@/lib/plugin-info"
import { isNative } from "@/lib/platform"
import { findHead } from "@/lib/sandboxed-document"
import { headFirst, widgetBridge, widgetPage } from "@/lib/widget-page"
import { widgetPalette } from "@/lib/widget-palette"
import { DocumentFrame } from "./document-frame"

// The sandbox policy must precede every user script. An unusual legacy source stays with the
// gateway renderer rather than letting pre-head markup bypass CSP on the phone.
function safePrefix(html: string) {
  const head = findHead(html)
  if (!head) return false
  return (
    /^\s*<!doctype\s+html\s*>\s*<html(?:\s+(?:lang|dir|class)=(?:"[^"<>]*"|'[^'<>]*'|[a-zA-Z0-9_-]+))*\s*>\s*$/i.test(
      html.slice(0, head.index),
    ) && /^<head\s*>$/i.test(html.slice(head.index, head.index + head.length))
  )
}
export function LocalWidgetFrame({
  source,
  host,
  size,
  mode,
  stale,
  phone = false,
  onFallback,
}: {
  source: WidgetSource
  host: HostConnection
  size: WidgetSize
  mode: CanvasMode
  stale: boolean
  /** Developer › Draw on this device: everything is drawn here, tools and unusual markup too. */
  phone?: boolean
  /** The widget can't be drawn here. */
  onFallback: () => void
}) {
  const frame = useRef<HTMLIFrameElement>(null),
    fallback = useEffectEvent(onFallback)
  const [document, setDocument] = useState<string>()
  useEffect(() => {
    let live = true
    const body = phone ? headFirst(source.html) : source.html
    if (!body || (!phone && !safePrefix(body))) {
      fallback()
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
        if (live) fallback()
      })
    return () => {
      live = false
    }
  }, [source, mode, size, phone, host.baseUrl, host.apiKey])
  useEffect(() => {
    const ask = stale
      ? undefined
      : (shape: string, args: Record<string, unknown>) => callCanvas(host, source.id, shape, args)
    const unanswered = phone ? undefined : () => fallback()
    const hear = widgetBridge({
      unanswered,
      source,
      frame: () => frame.current?.contentWindow ?? null,
      ask,
      tool: async (name, args) => {
        if (phone && ask) return ask(name, args)
        // Without the switch a tool keeps the host's picture rather than gaining a new caller.
        unanswered?.()
        throw new Error("This widget needs its host.")
      },
    })
    const listen = (e: MessageEvent) => {
      if (e.source === frame.current?.contentWindow && e.data?.type === WIDGET_READY_MESSAGE) return
      hear(e)
    }
    window.addEventListener("message", listen)
    return () => window.removeEventListener("message", listen)
  }, [source, host, stale, phone])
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
