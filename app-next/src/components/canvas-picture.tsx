/**
 * A widget as this device draws it, from its own HTML and the canvas's data (ADR 0317): the source is
 * read with the bot's key and kept, so a board opens on what it last read with the host away. A board
 * tile finds its own bot's host, so the board holds every bot's widgets.
 */
import { useLiveQuery } from "dexie-react-hooks"
import { useEffect, useMemo, useState } from "react"
import { LocalWidgetFrame } from "@/components/local-widget-frame"
import { readWidgetSource } from "@/lib/widget-source"
import type { WidgetSource } from "@/lib/widget-snapshot"
import { onReconnect } from "@/lib/reach"
import { pluginInfo, PluginRefused } from "@/lib/plugin-info"

import type { WidgetSize } from "@/components/canvas-data"
import { WorkSpinner } from "@/components/work-marks"
import type { BoardTile } from "@/lib/canvas-board"
import type { CanvasMode } from "@/lib/canvas-document"
import { CANVAS_FEATURES } from "@/lib/canvas-host"
import { pictureStamp } from "@/lib/canvas-widget"
import { db } from "@/lib/db"
import type { HostConnection } from "@/lib/plugin-info"
import { useMinute } from "@/lib/use-minute"

/** A widget this device couldn't draw. */
function NotDrawn({ title }: { title: string }) {
  return (
    <span className="flex size-full items-center justify-center p-3 text-center text-[13px] text-muted-foreground">
      {`Couldn’t draw ${title}`}
    </span>
  )
}

/** One widget at a size and mode, read again when its stamp moves or the host comes back. */
export function HostPicture({
  host,
  id,
  size,
  mode,
  stamp,
  title,
}: {
  host: HostConnection
  id: string
  size: WidgetSize
  mode: CanvasMode
  stamp: string
  title: string
}) {
  const identity = `${host.baseUrl}\n${host.apiKey}\n${id}`
  const [back, setBack] = useState(0)
  const [held, setHeld] = useState<{
    identity: string
    stamp: string
    source?: WidgetSource
    stale?: boolean
    failed?: boolean
    removed?: boolean
  }>()
  const [undrawable, setUndrawable] = useState("")
  useEffect(() => onReconnect(() => setBack((n) => n + 1)), [])
  useEffect(() => {
    let live = true
    pluginInfo(host)
      .then((info) => {
        if (!live) return
        if (info && !info.features.includes(CANVAS_FEATURES.widgets)) {
          setHeld({ identity, stamp, failed: true })
          return
        }
        return readWidgetSource(host, id)
      })
      .then(
        (answer) => {
          if (live && answer)
            setHeld({
              identity,
              stamp,
              source: answer.value,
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
          else setHeld({ identity, stamp, failed: true })
        },
      )
    return () => {
      live = false
    }
  }, [host, id, identity, stamp, back])
  const value = held?.identity === identity ? held : undefined
  const source = value?.source
  const localKey = `${identity}:${value?.stamp}:${size}:${mode}`
  if (value?.removed)
    return (
      <span className="flex size-full items-center justify-center p-3 text-xs text-muted-foreground">
        Widget unavailable
      </span>
    )
  if (value?.failed || undrawable === localKey) return <NotDrawn title={title} />
  if (source)
    return (
      <span className="relative block size-full" data-local-widget>
        <LocalWidgetFrame
          key={localKey}
          source={source}
          host={host}
          size={size}
          mode={mode}
          stale={Boolean(value?.stale)}
          onUndrawable={() => setUndrawable(localKey)}
        />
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
