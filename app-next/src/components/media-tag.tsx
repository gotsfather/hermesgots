/**
 * The files a reply names with `MEDIA:<path>` tags, drawn as chat media: a picture or clip in a
 * tile, a recording, note, page or other file in a chip. A tap opens the existing Previewer on the
 * chat's files. Signing goes through the bot's plugin, as the Previewer's own reads do.
 */
import {
  FileIcon,
  FileTextIcon,
  GlobeIcon,
  ImageIcon,
  MusicIcon,
  VideoIcon,
  type LucideIcon,
} from "lucide-react"
import { useEffect, useState } from "react"

import { drawnCell, fileNameOf, mediaKind, type MediaKind } from "@/lib/media-kind"
import type { HostConnection } from "@/lib/plugin-info"
import { signMedia } from "@/lib/preview-host"
import { cn } from "@/lib/utils"

type SignState =
  { status: "ready"; url: string; type?: string } | { status: "failed" } | { status: "gone" }

const KIND_ICON: Record<MediaKind, LucideIcon> = {
  image: ImageIcon,
  video: VideoIcon,
  audio: MusicIcon,
  page: GlobeIcon,
  note: FileTextIcon,
  file: FileIcon,
}

/**
 * One media part: the files' signed URLs are asked for when the host is there, and a file the host
 * has no copy of draws nothing. A read that failed still draws its row, so a tap can retry it in
 * the Previewer, which shows the host's own reason.
 */
export function MediaTag({
  paths,
  host,
  onOpen,
}: {
  paths: string[]
  host?: HostConnection
  /** Opens one path in the Previewer. */
  onOpen?: (path: string) => void
}) {
  const [signs, setSigns] = useState<Record<string, SignState>>({})
  const key = [...new Set(paths)].join("\u0000")
  useEffect(() => {
    if (!host || !key) return
    let stale = false
    for (const path of key.split("\u0000")) {
      void signMedia(host, path).then(
        (signed) => {
          if (stale) return
          setSigns((all) => ({
            ...all,
            [path]: {
              status: "ready",
              url: signed.url,
              ...(signed.type ? { type: signed.type } : {}),
            },
          }))
        },
        (error: unknown) => {
          if (stale) return
          const gone =
            typeof error === "object" &&
            error !== null &&
            "status" in error &&
            (error as { status?: unknown }).status === 404
          setSigns((all) => ({ ...all, [path]: { status: gone ? "gone" : "failed" } }))
        },
      )
    }
    return () => {
      stale = true
    }
  }, [host, key])

  const items = paths.flatMap((path) => {
    const sign = signs[path]
    if (sign?.status === "gone") return []
    const name = fileNameOf(path)
    const type = sign?.status === "ready" ? (sign.type ?? "") : ""
    const kind = mediaKind(type, name)
    const cell = drawnCell(type, name)
    return [
      {
        path,
        name,
        kind,
        cell,
        src: sign?.status === "ready" ? sign.url : undefined,
        reading: Boolean(host) && !sign,
      },
    ]
  })
  if (!items.length) return null
  return (
    <div role="group" aria-label="Files" className="flex max-w-full flex-wrap items-start gap-2">
      {items.map((item, at) => {
        const Icon = KIND_ICON[item.kind]
        const gallery = item.cell === "gallery"
        const label = item.kind === "audio" ? `Play ${item.name}` : `Open ${item.name}`
        const body = gallery ? (
          item.kind === "image" && item.src ? (
            <img src={item.src} alt="" className="size-full object-cover" draggable={false} />
          ) : (
            <span className="flex size-full flex-col items-center justify-center gap-1 p-2 text-muted-foreground">
              <Icon aria-hidden className="size-6" />
              <span className="w-full truncate text-center text-xs font-medium text-foreground">
                {item.name}
              </span>
            </span>
          )
        ) : (
          <>
            <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            <span className="truncate">{item.name}</span>
          </>
        )
        const look = gallery
          ? "relative block h-24 w-32 overflow-hidden rounded-xl bg-muted text-left ring-1 ring-border"
          : "inline-flex h-11 max-w-full min-w-0 items-center gap-2 rounded-full bg-muted px-3 text-sm font-medium"
        const attrs = {
          "aria-label": label,
          "aria-busy": item.reading || undefined,
          className: cn(look, onOpen && "hover:bg-accent"),
        }
        return onOpen ? (
          <button
            key={`${item.path}-${at}`}
            type="button"
            {...attrs}
            onClick={() => onOpen(item.path)}
          >
            {body}
          </button>
        ) : (
          <span key={`${item.path}-${at}`} {...attrs}>
            {body}
          </span>
        )
      })}
    </div>
  )
}
