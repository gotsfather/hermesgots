/**
 * Your board of widgets: which canvases' widgets, from which bots, at which size, in order. Kept on
 * this device, so another phone or computer has its own (the spec's honest needs say so).
 */
import { useSyncExternalStore } from "react"

import type { CanvasWidgetSize } from "@/lib/canvas-document"
import { readLocal, writeLocal } from "@/lib/local"

export interface BoardTile {
  /** The bot whose canvas it is. */
  bot: string
  /** The canvas. */
  id: string
  size: CanvasWidgetSize
  /** Its title and the sizes its widget allows, as last read, so another bot's tile draws too. */
  title?: string
  sizes?: CanvasWidgetSize[]
}

const KEY = "canvas-board"
const SIZES = new Set(["2x2", "4x2", "4x4"])
const heard = new Set<() => void>()
let held: BoardTile[] | undefined

function read(): BoardTile[] {
  if (held) return held
  try {
    const raw = JSON.parse(readLocal(KEY) ?? "[]") as unknown
    held = Array.isArray(raw)
      ? raw.flatMap((t: Record<string, unknown>) =>
          t && typeof t.bot === "string" && typeof t.id === "string" && SIZES.has(t.size as string)
            ? [
                {
                  bot: t.bot,
                  id: t.id,
                  size: t.size as CanvasWidgetSize,
                  ...(typeof t.title === "string" ? { title: t.title } : {}),
                  ...(Array.isArray(t.sizes)
                    ? {
                        sizes: t.sizes.filter((s): s is CanvasWidgetSize => SIZES.has(s as string)),
                      }
                    : {}),
                },
              ]
            : [],
        )
      : []
  } catch {
    held = []
  }
  return held
}

export function setBoard(change: (was: BoardTile[]) => BoardTile[]) {
  const was = read()
  const next = change(was)
  if (next === was) return
  held = next
  writeLocal(KEY, JSON.stringify(held))
  for (const f of heard) f()
}

export const sameTile = (a: { bot: string; id: string }, b: { bot: string; id: string }) =>
  a.bot === b.bot && a.id === b.id

export function useBoard(): BoardTile[] {
  return useSyncExternalStore(
    (f) => {
      heard.add(f)
      return () => heard.delete(f)
    },
    read,
    read,
  )
}

/**
 * The board's tiles for one bot brought up to date with its canvases as just read: titles and
 * sizes copied in, and tiles whose canvas is gone or lost its widget taken off. Unchanged, it is the
 * same array, so nothing is written.
 */
export function syncBoard(
  bot: string,
  canvases: {
    id: string
    title: string
    archived: boolean
    widget: { sizes: CanvasWidgetSize[] } | null
  }[],
) {
  setBoard((was) => {
    let changed = false
    const next = was.flatMap((t) => {
      if (t.bot !== bot) return [t]
      const c = canvases.find((x) => x.id === t.id)
      if (!c?.widget) {
        changed = true
        return []
      }
      const sizes = c.widget.sizes
      const size = sizes.includes(t.size) ? t.size : (sizes[0] ?? t.size)
      if (t.title === c.title && size === t.size && String(t.sizes) === String(sizes)) return [t]
      changed = true
      return [{ ...t, title: c.title, sizes: [...sizes], size }]
    })
    return changed ? next : was
  })
}

const OWNERS = "canvas-owners"

/** Which bot each canvas this device has read belongs to, for a home screen widget's tap. */
export function rememberOwners(bot: string, ids: string[]) {
  let owners: Record<string, string> = {}
  try {
    owners = (JSON.parse(readLocal(OWNERS) ?? "{}") as Record<string, string>) ?? {}
  } catch {
    owners = {}
  }
  let changed = false
  for (const id of ids)
    if (owners[id] !== bot) {
      owners[id] = bot
      changed = true
    }
  if (changed) writeLocal(OWNERS, JSON.stringify(owners))
}

/** The bot a canvas belongs to, where this device has read it. */
export function ownerOf(id: string): string | undefined {
  try {
    const owners = JSON.parse(readLocal(OWNERS) ?? "{}") as Record<string, unknown>
    const bot = owners[id]
    return typeof bot === "string" ? bot : undefined
  } catch {
    return undefined
  }
}
