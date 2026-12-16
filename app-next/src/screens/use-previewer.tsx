/**
 * The Previewer with a real host: a screen opens it on a list of the host's files and one of them,
 * and the hook signs the file shown, reads a note's or a page's words, and keeps what it read while
 * the panel is open. Signed links last ten minutes, so one older than nine is signed again.
 */
import { useEffect, useState, type ReactNode } from "react"

import { Presence } from "@/components/presence"
import { Previewer, type PreviewFile } from "@/components/previewer"
import type { HostConnection } from "@/lib/plugin-info"
import { previewView, readsText } from "@/lib/preview-file"
import { readFileText, signMedia } from "@/lib/preview-host"

/** A file on the host, as the screen that lists it knows it. */
export interface HostFile {
  path: string
  name: string
  type?: string
  size?: number
  from?: string
  at?: number
  where?: string
  width?: number
  height?: number
}

interface Read {
  got: Pick<PreviewFile, "src" | "text" | "folder" | "type" | "size" | "failed">
  signedAt: number
}

/** A signed link is good for ten minutes; one older than nine is signed again. */
const FRESH_MS = 9 * 60_000

export function usePreviewer({
  host,
  hostName,
  others,
  onAsk,
}: {
  host: HostConnection | undefined
  /** The host's name, for the sentence a failed read says. */
  hostName: string
  /** The tab beside Details on a picture: Same chat or Same folder. */
  others: string
  /** Says whether the chat took the question; the panel closes only when it did. */
  onAsk?: (file: HostFile, words: string) => boolean
}): {
  open: (files: HostFile[], index: number) => void
  close: () => void
  node: ReactNode
} {
  const [shown, setShown] = useState<{ files: HostFile[]; index: number }>()
  const [reads, setReads] = useState<Record<string, Read>>({})
  const [again, setAgain] = useState(0)
  const [now] = useState(() => Date.now())

  const file = shown?.files[shown.index]
  const path = file?.path

  // Whether the file shown needs signing is read here, not while drawing, as it asks the clock. A
  // read landing runs this again, which then finds it fresh and stops.
  useEffect(() => {
    if (!host || !file) return
    const read = reads[file.path]
    if (read && (read.got.failed || Date.now() - read.signedAt <= FRESH_MS)) return
    const stop = new AbortController()
    const { path, name, type } = file
    void (async () => {
      try {
        const signed = await signMedia(host, path)
        const view = previewView(signed.type ?? type, name)
        const text = readsText(view) ? await readFileText(signed.url, stop.signal) : undefined
        if (stop.signal.aborted) return
        setReads((all) => ({
          ...all,
          [path]: {
            got: {
              src: signed.url,
              ...(signed.type ? { type: signed.type } : {}),
              ...(signed.size !== undefined ? { size: signed.size } : {}),
              ...(signed.folder ? { folder: signed.folder } : {}),
              ...(text !== undefined ? { text } : {}),
            },
            signedAt: Date.now(),
          },
        }))
      } catch (error) {
        if (stop.signal.aborted) return
        const said = error instanceof Error && error.message ? error.message : ""
        setReads((all) => ({
          ...all,
          [path]: {
            got: {
              failed:
                said.startsWith("The host") || said.startsWith("This file")
                  ? said
                  : `Couldn’t reach ${hostName}.`,
            },
            signedAt: Date.now(),
          },
        }))
      }
    })()
    return () => stop.abort()
    // `again` reads a failed file a second time.
  }, [host, file, reads, hostName, again])

  const files: PreviewFile[] = (shown?.files ?? []).map((one) => {
    const got = reads[one.path]?.got
    return {
      key: one.path,
      name: one.name,
      ...(one.type ? { type: one.type } : {}),
      ...(one.size !== undefined ? { size: one.size } : {}),
      ...(one.from ? { from: one.from } : {}),
      ...(one.at !== undefined ? { at: one.at } : {}),
      ...(one.where ? { where: one.where } : {}),
      ...(one.width ? { width: one.width, height: one.height } : {}),
      ...got,
      loading: !got && one.path === path,
    }
  })

  const node = (
    <Presence>
      {shown && (
        <Previewer
          files={files}
          index={shown.index}
          now={now}
          others={others}
          onIndex={(index) => setShown({ ...shown, index })}
          onClose={() => setShown(undefined)}
          onRetry={() => {
            if (!path) return
            setReads((all) => {
              const rest = { ...all }
              delete rest[path]
              return rest
            })
            setAgain(again + 1)
          }}
          onAsk={
            onAsk && file
              ? (words) => {
                  const took = onAsk(file, words)
                  if (took) setShown(undefined)
                  return took
                }
              : undefined
          }
        />
      )}
    </Presence>
  )

  return {
    open: (list, index) => {
      if (list[index]) setShown({ files: list, index })
    },
    close: () => setShown(undefined),
    node,
  }
}
