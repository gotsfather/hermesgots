/**
 * A widget as its host draws it: a picture fetched with the bot's key, at its size and in light or
 * dark, kept for the session so the board draws at once. A board tile finds its own bot's host, so
 * the board holds every bot's widgets.
 */
import { useLiveQuery } from "dexie-react-hooks"
import { useEffect, useMemo, useState } from "react"

import type { WidgetSize } from "@/components/canvas-data"
import { WorkSpinner } from "@/components/work-marks"
import type { BoardTile } from "@/lib/canvas-board"
import type { CanvasMode } from "@/lib/canvas-document"
import { widgetPicture } from "@/lib/canvas-host"
import { WIDGET_DEFAULT_REFRESH_MINUTES } from "@/lib/canvas-widget"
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

/**
 * When a widget's picture is drawn again, one rule for the board and the widget sheet: a new version,
 * its own refresh coming round (never, for one drawn by hand), or Refresh now (`nudge`).
 */
export function pictureStamp(
  version: number | undefined,
  refresh: number | undefined,
  now: number,
  nudge = 0,
) {
  const every = (refresh ?? WIDGET_DEFAULT_REFRESH_MINUTES) * 60_000
  return `${version ?? 0}:${every > 0 ? Math.floor(now / every) : 0}:${nudge}`
}

/** A widget's picture as its host draws it, with a spinner until it comes. */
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
  /** Changes when the picture should be drawn again: a new version, or Refresh now. */
  stamp: string
  title: string
}) {
  const key = `${host.baseUrl}\n${id}\n${size}\n${mode}\n${stamp}`
  const [shown, setShown] = useState<{ key: string; url?: string; failed?: boolean }>()
  const held = pictures.get(key)
  useEffect(() => {
    if (pictures.has(key)) return
    const stop = new AbortController()
    widgetPicture(host, id, size, mode, stop.signal).then(
      (blob) => {
        const url = URL.createObjectURL(blob)
        keep(key, url)
        setShown({ key, url })
      },
      () => {
        if (!stop.signal.aborted) setShown({ key, failed: true })
      },
    )
    return () => stop.abort()
  }, [host, id, size, mode, key])
  const url = held ?? (shown?.key === key ? shown.url : undefined)
  if (url) return <img alt={title} src={url} className="block size-full object-cover" />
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
  const stamp = pictureStamp(tile.version, tile.refresh, useMinute())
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
