/** A legacy HTML widget in the existing opaque-origin Canvas sandbox. It is never a full page: all
 * writes/opens are refused, the only network reads are narrow host reads, and tools fall back to
 * the original host-rendered picture rather than gaining new background privileges. */
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react"
import { answerRead, bridgeHandler, WIDGET_READY_MESSAGE } from "@/lib/canvas-bridge"
import {
  canvasDocument,
  canvasLibraryPlan,
  themeTokens,
  type CanvasMode,
} from "@/lib/canvas-document"
import { canvasCss } from "@/lib/canvas-css"
import { loadLibraries, librarySource } from "@/lib/canvas-library-sources"
import { callCanvas } from "@/lib/canvas-host"
import { snapshotCopy, snapshotQuery, type WidgetSource } from "@/lib/widget-source"
import type { WidgetSize } from "@/lib/widget-sizes"
import type { HostConnection } from "@/lib/plugin-info"
import { isNative } from "@/lib/platform"
import { findHead } from "@/lib/sandboxed-document"
import rawTheme from "@/index.css?raw"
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
function palette(mode: CanvasMode) {
  const root = window.document.documentElement
  const cssRoot = rawTheme.match(/:root\s*\{([^}]*)\}/)?.[1] ?? "",
    cssDark = rawTheme.match(/\.dark\s*\{([^}]*)\}/)?.[1] ?? ""
  const amoled = root.dataset.theme === "amoled"
  const extra = amoled
    ? mode === "dark"
      ? rawTheme.match(/\.dark\[data-theme="amoled"\]\s*\{([^}]*)\}/)?.[1]
      : rawTheme.match(/\[data-theme="amoled"\]\s*\{([^}]*)\}/)?.[1]
    : ""
  const all = cssRoot + (mode === "dark" ? cssDark : "") + (extra ?? "")
  return themeTokens(
    (name) => Array.from(all.matchAll(new RegExp(`${name}:\\s*([^;]+);`, "g"))).at(-1)?.[1] ?? "",
  )
}

export function LocalWidgetFrame({
  source,
  host,
  size,
  mode,
  stale,
  onFallback,
}: {
  source: WidgetSource
  host: HostConnection
  size: WidgetSize
  mode: CanvasMode
  stale: boolean
  onFallback: () => void
}) {
  const frame = useRef<HTMLIFrameElement>(null),
    fallback = useEffectEvent(onFallback)
  const copy = useMemo(() => snapshotCopy(source), [source])
  const [document, setDocument] = useState<string>()
  useEffect(() => {
    let live = true
    const body = source.html
    if (!safePrefix(body)) {
      fallback()
      return
    }
    const tokens = palette(mode)
    Promise.all([
      canvasCss(`widget:${host.baseUrl}:${host.apiKey}:${source.id}`, source.version, body),
      loadLibraries(canvasLibraryPlan(body), librarySource),
    ])
      .then(([css, libraries]) => {
        if (live)
          setDocument(
            canvasDocument(body, {
              mode,
              tokens,
              css,
              libraries,
              foreign: true,
              native: isNative(),
              widgetSize: size,
            }),
          )
      })
      .catch(() => {
        if (live) fallback()
      })
    return () => {
      live = false
    }
  }, [source, mode, size, host.baseUrl, host.apiKey])
  useEffect(() => {
    const denied = () => Promise.reject(new Error("A widget is read-only."))
    let calls = 0
    const hear = bridgeHandler({
      frame: () => frame.current?.contentWindow ?? null,
      read: async (c) => {
        if (++calls > 30) throw new Error("Widget read limit reached.")
        return answerRead(c, copy)
      },
      write: denied,
      call: async (c) => {
        if (++calls > 30) throw new Error("Widget read limit reached.")
        if (c.method === "query") {
          try {
            return await snapshotQuery(source, c)
          } catch (error) {
            if (stale) throw error
            return callCanvas(host, source.id, "data.query", {
              collection: c.collection,
              where: c.where,
              order: c.order,
              limit: c.limit,
              offset: c.offset,
            })
          }
        }
        if (c.method === "read" && !stale) return callCanvas(host, source.id, c.shape, c.args)
        // Calling arbitrary MCP from a background renderer is not safe to expand. Preserve the old renderer.
        fallback()
        throw new Error("This widget needs its host.")
      },
      consent: async () => false,
      open: () => {},
      mayOpen: () => false,
    })
    const listen = (e: MessageEvent) => {
      if (e.source === frame.current?.contentWindow && e.data?.type === WIDGET_READY_MESSAGE) return
      hear(e)
    }
    window.addEventListener("message", listen)
    return () => window.removeEventListener("message", listen)
  }, [source, host, copy, stale])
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
