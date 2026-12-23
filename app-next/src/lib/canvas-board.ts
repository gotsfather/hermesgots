/**
 * Your board of widgets: which canvases' widgets, from which bots, at which size, in order. Kept on
 * this device, so another phone or computer has its own (the spec's honest needs say so).
 */
import { useSyncExternalStore } from "react"

import { WIDGET_SIZES, type WidgetSize } from "@/lib/widget-sizes"
import { readLocal, writeLocal } from "@/lib/local"

export interface BoardTile {
  /** The bot whose canvas it is. */
  bot: string
  /** The canvas. */
  id: string
  size: WidgetSize
  /** Its title and the sizes its widget allows, as last read, so another bot's tile draws too. */
  title?: string
  sizes?: WidgetSize[]
  /** Its version and how often its widget is drawn again, as last read, for its picture's freshness. */
  version?: number
  docsAt?: number
  at?: number
  refresh?: number
}

const KEY = "canvas-board"
const SIZES = new Set<string>(WIDGET_SIZES)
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
                  size: t.size as WidgetSize,
                  ...(typeof t.title === "string" ? { title: t.title } : {}),
                  ...(typeof t.version === "number" ? { version: t.version } : {}),
                  ...(typeof t.docsAt === "number" ? { docsAt: t.docsAt } : {}),
                  ...(typeof t.at === "number" ? { at: t.at } : {}),
                  ...(typeof t.refresh === "number" ? { refresh: t.refresh } : {}),
                  ...(Array.isArray(t.sizes)
                    ? {
                        sizes: t.sizes.filter((s): s is WidgetSize => SIZES.has(s as string)),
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
 * The board's tiles for one bot brought up to date with its canvases as just read: titles, sizes,
 * versions and refreshes copied in, and tiles whose canvas is gone or lost its widget taken off. Unchanged, it is the
 * same array, so nothing is written.
 */
export function syncBoard(
  bot: string,
  canvases: {
    id: string
    title: string
    archived: boolean
    version: number
    docsAt?: number
    at?: number
    widget: { sizes: WidgetSize[]; refreshMinutes: number } | null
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
      const { sizes, refreshMinutes: refresh } = c.widget
      const size = sizes.includes(t.size) ? t.size : (sizes[0] ?? t.size)
      if (
        t.title === c.title &&
        size === t.size &&
        String(t.sizes) === String(sizes) &&
        t.version === c.version &&
        t.docsAt === c.docsAt &&
        t.at === c.at &&
        t.refresh === refresh
      )
        return [t]
      changed = true
      return [
        {
          ...t,
          title: c.title,
          sizes: [...sizes],
          size,
          version: c.version,
          ...(c.docsAt !== undefined ? { docsAt: c.docsAt } : {}),
          ...(c.at !== undefined ? { at: c.at } : {}),
          refresh,
        },
      ]
    })
    return changed ? next : was
  })
}

/** The list with the first item that matches moved one place earlier; unchanged when it is first. */
export function moveEarlier<T>(all: T[], match: (t: T) => boolean): T[] {
  const at = all.findIndex(match)
  if (at < 1) return all
  const next = [...all]
  ;[next[at - 1], next[at]] = [next[at], next[at - 1]]
  return next
}
