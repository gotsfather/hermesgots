/**
 * A widget as its host draws it: a picture fetched with the bot's key, at its size and in light or
 * dark, kept for the session so the board draws at once. A board tile finds its own bot's host, so
 * the board holds every bot's widgets.
 */
import { useLiveQuery } from "dexie-react-hooks"
import { useEffect, useMemo, useRef, useState } from "react"
import { LocalWidgetFrame } from "@/components/local-widget-frame"
import { LocalWidgetLayout } from "@/components/local-widget-layout"
import { readWidgetSource, widgetAuthKey } from "@/lib/widget-source"
import type { WidgetSource } from "@/lib/widget-snapshot"
import { usePhoneWidgets } from "@/lib/use-developer-settings"
import { onReconnect } from "@/lib/reach"
import { pluginInfo, PluginRefused } from "@/lib/plugin-info"
import { cachedMedia, rememberMediaBlob, forgetCached } from "@/lib/media-cache"

import type { WidgetSize } from "@/components/canvas-data"
import { WorkSpinner } from "@/components/work-marks"
import type { BoardTile } from "@/lib/canvas-board"
import type { CanvasMode } from "@/lib/canvas-document"
import { refreshWidget, widgetPicture } from "@/lib/canvas-host"
import { pictureStamp } from "@/lib/canvas-widget"
import { db } from "@/lib/db"
import type { HostConnection } from "@/lib/plugin-info"
import { useMinute } from "@/lib/use-minute"

/** Pictures already fetched, by host, canvas, size, mode and stamp, so the board draws at once. */
const pictures = new Map<string, string>()
const PICTURES_MAX = 48

function keep(key: string, url: string) {
  pictures.set(key, url)
  while (pictures.size > PICTURES_MAX) {
    const [oldest, gone] = pictures.entries().next().value as [string, string]
    pictures.delete(oldest)
    URL.revokeObjectURL(gone)
  }
}

/** A widget's picture as its host draws it, with a spinner until it comes. */
function LegacyPicture({
  host,
  id,
  size,
  mode,
  stamp,
  title,
  refreshNow = 0,
}: {
  host: HostConnection
  id: string
  size: WidgetSize
  mode: CanvasMode
  /** Changes when the picture should be drawn again: a new version, or Refresh now. */
  stamp: string
  title: string
  refreshNow?: number
}) {
  const key = `${host.baseUrl}\n${host.apiKey}\n${id}\n${size}\n${mode}\n${stamp}`
  const [shown, setShown] = useState<{
    key: string
    url?: string
    failed?: boolean
    stale?: boolean
  }>()
  const nudged = useRef(0)
  const held = pictures.get(key)
  useEffect(() => {
    if (pictures.has(key)) return
    const stop = new AbortController()
    const draw = async () => {
      const path = globalThis.crypto?.subtle
        ? `widget:${await widgetAuthKey(host, id)}:${size}:${mode}`
        : undefined
      try {
        if (refreshNow && refreshNow !== nudged.current) {
          nudged.current = refreshNow
          await refreshWidget(host, id)
        }
        if (stop.signal.aborted) return
        const blob = await widgetPicture(host, id, size, mode, stop.signal)
        if (stop.signal.aborted) return
        const url = URL.createObjectURL(blob)
        keep(key, url)
        setShown({ key, url })
        if (path) await rememberMediaBlob(host.baseUrl, path, blob).catch(() => {})
      } catch (error) {
        if (stop.signal.aborted) return
        if (
          error instanceof PluginRefused &&
          (error.status === 401 || error.status === 403 || error.status === 404)
        ) {
          if (path) await forgetCached(host.baseUrl, path).catch(() => {})
          setShown({ key, failed: true })
          return
        }
        const saved = path
          ? await cachedMedia(host.baseUrl, path).catch(() => undefined)
          : undefined
        if (!stop.signal.aborted)
          setShown(saved ? { key, url: saved.url, stale: true } : { key, failed: true })
      }
    }
    void draw()
    return () => stop.abort()
  }, [host, id, size, mode, key, refreshNow])
  const url = held ?? (shown?.key === key ? shown.url : undefined)
  if (url)
    return (
      <span className="relative block size-full">
        <img alt={title} src={url} className="block size-full object-cover" />
        {shown?.key === key && shown.stale && (
          <span className="absolute bottom-1 left-2 rounded-full bg-background/95 px-2 py-0.5 text-[10px] text-muted-foreground ring-1 ring-border">
            Saved data
          </span>
        )}
      </span>
    )
  return (
    <span className="flex size-full items-center justify-center p-3 text-center text-[13px] text-muted-foreground">
      {shown?.key === key && shown.failed ? (
        `Couldn’t draw ${title}`
      ) : (
        <WorkSpinner className="size-5" />
      )}
    </span>
  )
}

/** A widget this device couldn't draw, where there is no host picture to stand in. */
function NotDrawn({ title }: { title: string }) {
  return (
    <span className="flex size-full items-center justify-center p-3 text-center text-[13px] text-muted-foreground">
      {`Couldn’t draw ${title}`}
    </span>
  )
}

/** Local source preferred; legacy host rasterization stays available for old gateways and
 * HTML widgets whose tools or unusual markup need the supplied compatibility renderer. With Developer › Draw on this device, everything is drawn here from the
 * widget's own HTML and the host is never asked for a picture (ADR 0315). */
export function HostPicture(props: {
  host: HostConnection
  id: string
  size: WidgetSize
  mode: CanvasMode
  stamp: string
  title: string
  refreshNow?: number
}) {
  const { host, id, size, mode, stamp, title } = props
  const phone = usePhoneWidgets()
  const identity = `${host.baseUrl}\n${host.apiKey}\n${id}\n${phone}`
  const [back, setBack] = useState(0)
  const [held, setHeld] = useState<{
    identity: string
    stamp: string
    source?: WidgetSource
    renderedAt?: number
    stale?: boolean
    legacy?: boolean
    removed?: boolean
  }>()
  const [fallback, setFallback] = useState("")
  useEffect(() => onReconnect(() => setBack((n) => n + 1)), [])
  useEffect(() => {
    // Which way to draw isn't known until the settings are read, and a guess could ask the host.
    if (phone === undefined) return
    let live = true
    pluginInfo(host)
      .then((info) => {
        if (!live) return
        if (info && !info.features.includes("canvas_widget_local")) {
          setHeld({ identity, stamp, legacy: true })
          return
        }
        return readWidgetSource(host, id, phone)
      })
      .then(
        (answer) => {
          if (live && answer)
            setHeld({
              identity,
              stamp,
              source: answer.value,
              renderedAt: Date.now(),
              stale: answer.kept,
            })
        },
        (error) => {
          if (!live) return
          if (
            error instanceof PluginRefused &&
            (error.status === 401 || error.status === 403 || error.code === "no_widget")
          )
            setHeld({ identity, stamp, removed: true })
          else setHeld({ identity, stamp, legacy: true })
        },
      )
    return () => {
      live = false
    }
  }, [host, id, identity, stamp, back, phone])
  const value = held?.identity === identity ? held : undefined
  const source = value?.source
  const localKey = `${identity}:${value?.stamp}:${size}:${mode}`
  if (value?.removed)
    return (
      <span className="flex size-full items-center justify-center p-3 text-xs text-muted-foreground">
        Widget unavailable
      </span>
    )
  if (value?.legacy || fallback === localKey)
    return phone ? <NotDrawn title={title} /> : <LegacyPicture {...props} />
  if (source)
    return (
      <span className="relative block size-full" data-local-widget>
        {source.layout && !(phone && source.whole) ? (
          <LocalWidgetLayout
            layout={source.layout}
            documents={source.documents}
            partial={source.partial}
            size={size}
            mode={mode}
            now={new Date(value.renderedAt ?? 0)}
          />
        ) : (
          <LocalWidgetFrame
            key={localKey}
            source={source}
            host={host}
            size={size}
            mode={mode}
            stale={Boolean(value?.stale)}
            phone={phone}
            onFallback={() => setFallback(localKey)}
          />
        )}
        {(value?.stale || source.partial) && (
          <span className="pointer-events-none absolute bottom-1 left-2 rounded-full bg-background/95 px-2 py-0.5 text-[10px] text-muted-foreground ring-1 ring-border">
            {source.partial ? "Partial data" : "Saved data"}
          </span>
        )}
      </span>
    )
  return (
    <span className="flex size-full items-center justify-center" aria-label={`Loading ${title}`}>
      <WorkSpinner className="size-5" />
    </span>
  )
}

/** One tile's picture, from whichever bot's host it belongs to, drawn again as its widget asks. */
export function BoardPicture({
  tile,
  mode,
  title,
}: {
  tile: BoardTile
  mode: CanvasMode
  title: string
}) {
  const profile = useLiveQuery(() => db.profiles.get(tile.bot), [tile.bot])
  const baseUrl = profile?.baseUrl
  const apiKey = profile?.apiKey
  const host = useMemo<HostConnection | undefined>(
    () => (baseUrl !== undefined && apiKey !== undefined ? { baseUrl, apiKey } : undefined),
    [baseUrl, apiKey],
  )
  const stamp = `${pictureStamp(tile.version, tile.refresh, useMinute())}:${tile.docsAt ?? 0}:${tile.at ?? 0}`
  if (!host) return <span className="block size-full" />
  return (
    <HostPicture
      host={host}
      id={tile.id}
      size={tile.size}
      mode={mode}
      stamp={stamp}
      title={title}
    />
  )
}
