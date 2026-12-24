/**
 * What Places draws for a canvas added to it: its title and mark as this device last read them, per
 * bot. A canvas's list is read only while Canvas shows, so Places keeps its own copy and draws from it
 * on every screen. A bot whose list this device has read says which of its canvases are gone; a bot
 * it hasn't read yet (a synced order from another device) draws its canvases with the frame until it is.
 */
import { useSyncExternalStore } from "react"

import { readLocal, writeLocal } from "@/lib/local"
import { canvasOfPlace, isCanvasPlace, type PlaceId } from "@/lib/place-order"

export interface PlaceCanvas {
  title: string
  mark?: string
  /** Its own hue, where it has one; else the one its id gives, as its card's. */
  hue?: number
}

/** Per bot, its canvases by id, as last read. */
export type PlaceCanvases = Record<string, Record<string, PlaceCanvas>>

const KEY = "place-canvases"
const heard = new Set<() => void>()
let held: PlaceCanvases | undefined

function read(): PlaceCanvases {
  if (held) return held
  try {
    const raw = JSON.parse(readLocal(KEY) ?? "{}") as unknown
    held = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as PlaceCanvases) : {}
  } catch {
    held = {}
  }
  return held
}

/** One bot's canvases as just read. Unchanged, nothing is written. */
export function notePlaceCanvases(
  bot: string,
  canvases: readonly { id: string; title: string; mark?: string; hue?: number }[],
) {
  const was = read()
  const next: Record<string, PlaceCanvas> = {}
  for (const c of canvases)
    next[c.id] = {
      title: c.title,
      ...(c.mark ? { mark: c.mark } : {}),
      ...(c.hue !== undefined ? { hue: c.hue } : {}),
    }
  if (JSON.stringify(was[bot]) === JSON.stringify(next)) return
  held = { ...was, [bot]: next }
  writeLocal(KEY, JSON.stringify(held))
  for (const f of heard) f()
}

export function usePlaceCanvases(): PlaceCanvases {
  return useSyncExternalStore(
    (f) => {
      heard.add(f)
      return () => heard.delete(f)
    },
    read,
    read,
  )
}

/** The canvas a place names, as last read; nothing where this device hasn't read its bot yet. */
export function placeCanvas(known: PlaceCanvases, place: PlaceId): PlaceCanvas | undefined {
  if (!isCanvasPlace(place)) return
  const of = canvasOfPlace(place)
  return of ? known[of.bot]?.[of.id] : undefined
}

/**
 * The places a hub draws: a canvas whose bot is gone, or whose bot's list was read without it, is
 * left out. `bots` is every bot the hub may show a canvas of.
 */
export function shownPlaces(
  order: readonly PlaceId[],
  known: PlaceCanvases,
  bots: readonly string[],
): PlaceId[] {
  return order.filter((place) => {
    if (!isCanvasPlace(place)) return true
    const of = canvasOfPlace(place)
    if (!of || !bots.includes(of.bot)) return false
    const list = known[of.bot]
    return !list || Boolean(list[of.id])
  })
}

/** Each canvas in Places named by its title, as this device last read it, for a hub's lines. */
export function canvasLines(
  order: readonly PlaceId[],
  known: PlaceCanvases,
): Partial<Record<PlaceId, { name: string; line: string }>> {
  const lines: Partial<Record<PlaceId, { name: string; line: string }>> = {}
  for (const id of order)
    if (isCanvasPlace(id)) lines[id] = { name: placeCanvas(known, id)?.title ?? "Canvas", line: "" }
  return lines
}
