/**
 * A canvas's page, live: the version's document drawn in a locked-down frame with the app's theme
 * and its own classes compiled, and the bridge that answers its calls. Its data is read from the host
 * into memory as it opens (`lib/canvas-copy.ts`); a write goes to the host; a host read or a tool
 * waits on the reader's OK where the host asks for one. A library the page asks for is dropped, since
 * the new app doesn't carry them yet, and the screen says so.
 */
import { useEffect, useMemo, useRef, useState } from "react"

import {
  answerRead,
  bridgeHandler,
  foreignOpen,
  pointWatch,
  type BridgeHostCall,
} from "@/lib/canvas-bridge"
import { canvasCss } from "@/lib/canvas-css"
import { canvasDocument, themeTokens } from "@/lib/canvas-document"
import { onlineCopy } from "@/lib/canvas-copy"
import { callCanvas, type HostPage } from "@/lib/canvas-host"
import { openLink } from "@/lib/open-link"
import { isNative } from "@/lib/platform"
import type { HostConnection } from "@/lib/plugin-info"
import type { CanvasPoint } from "@/lib/point-marker"
import { cn } from "@/lib/utils"

/** A tool's call runs on the host, which gives it 30 seconds; this outlasts that. */
const TOOL_MS = 45_000

function readTheme() {
  const styles = getComputedStyle(document.documentElement)
  return (name: string) => styles.getPropertyValue(name)
}

const darkNow = () => document.documentElement.classList.contains("dark")

export function CanvasFrame({
  host,
  page,
  pointing,
  onPoint,
  onConsent,
  className,
}: {
  host: HostConnection
  page: HostPage
  /** A tap names an element instead of using it. */
  pointing: boolean
  onPoint: (point: CanvasPoint) => void
  /** Asks the reader whether the page may use one tool, and answers what they chose. */
  onConsent: (tool: string) => Promise<boolean>
  className?: string
}) {
  const frame = useRef<HTMLIFrameElement>(null)
  const { id, version, html, foreign } = page
  const [css, setCss] = useState<{ key: string; css: string }>()
  const key = `${id}:${version}`
  useEffect(() => {
    if (!html) return
    let live = true
    canvasCss(id, version, html).then(
      (value) => live && setCss({ key, css: value }),
      // A page whose classes couldn't be compiled is still drawn, with its own styles.
      () => live && setCss({ key, css: "" }),
    )
    return () => {
      live = false
    }
  }, [id, version, html, key])
  const compiled = css?.key === key ? css.css : undefined

  const [mode, setMode] = useState<"light" | "dark">(() => (darkNow() ? "dark" : "light"))
  useEffect(() => {
    const watch = new MutationObserver(() => setMode(darkNow() ? "dark" : "light"))
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
    return () => watch.disconnect()
  }, [])

  const drawn = useMemo(() => {
    if (!html || compiled === undefined) return undefined
    try {
      return canvasDocument(html, {
        mode,
        tokens: themeTokens(readTheme()),
        css: compiled,
        foreign,
        native: isNative(),
      })
    } catch {
      return null
    }
  }, [html, compiled, mode, foreign])

  // The data, read once per page drawn: the screen keys this frame by version, so a new version is a
  // new frame and a fresh read.
  const copy = useMemo(() => onlineCopy(host, id), [host, id])
  useEffect(() => () => copy.close(), [copy])

  const consent = useRef(onConsent)
  const point = useRef(onPoint)
  useEffect(() => {
    consent.current = onConsent
    point.current = onPoint
  })
  const [ready, setReady] = useState(0)

  useEffect(() => {
    const call = (c: BridgeHostCall) =>
      c.method === "read"
        ? callCanvas(host, id, c.shape, c.args)
        : c.method === "query"
          ? callCanvas(host, id, "data.query", {
              collection: c.collection,
              where: c.where,
              order: c.order,
              limit: c.limit,
              offset: c.offset,
            })
          : callCanvas(host, id, c.tool, c.args, { write: true, timeout: TOOL_MS })
    const hear = bridgeHandler({
      frame: () => frame.current?.contentWindow ?? null,
      read: (c) => answerRead(c, copy),
      write: (c) =>
        copy.write(
          c.method === "put"
            ? { method: "put", collection: c.collection, id: c.id, doc: c.doc }
            : { method: "remove", collection: c.collection, id: c.id },
        ),
      call,
      consent: (tool) => consent.current(tool),
      open: openLink,
      // A foreign page's link opens only from a tap in its own frame.
      mayOpen: foreign ? () => foreignOpen(frame.current) : () => true,
      point: (p) => point.current(p),
      ready: () => setReady((n) => n + 1),
    })
    window.addEventListener("message", hear)
    return () => window.removeEventListener("message", hear)
  }, [host, id, copy, foreign])

  // Pointing is armed once the page's half is listening, and let go when it ends.
  useEffect(() => {
    frame.current?.contentWindow?.postMessage(pointWatch(pointing), "*")
  }, [pointing, ready])

  if (drawn === null)
    return (
      <p className="p-6 text-sm text-muted-foreground">
        This page can’t be drawn. Ask for a change to fix it.
      </p>
    )
  return (
    <iframe
      ref={frame}
      title={page.title}
      sandbox="allow-scripts"
      srcDoc={drawn ?? ""}
      className={cn("size-full min-h-0 bg-background", !drawn && "opacity-0", className)}
      data-canvas-frame
    />
  )
}
