/**
 * The order you arranged Canvas's grid in, as `bot/id` keys. Kept on this device, like which
 * canvases show as their widget. A canvas you haven't placed yet stands before the ones you have,
 * newest first, so a new one is seen.
 */
import { useSyncExternalStore } from "react"

import { readLocal, writeLocal } from "@/lib/local"

const KEY = "canvas-order"
const heard = new Set<() => void>()
let held: string[] | undefined

function read(): string[] {
  if (held) return held
  try {
    const raw = JSON.parse(readLocal(KEY) ?? "[]") as unknown
    held = Array.isArray(raw) ? raw.filter((k): k is string => typeof k === "string") : []
  } catch {
    held = []
  }
  return held
}

export function setCanvasOrder(change: (was: string[]) => string[]) {
  const was = read()
  const next = change(was)
  if (next === was || String(next) === String(was)) return
  held = next
  writeLocal(KEY, JSON.stringify(held))
  for (const f of heard) f()
}

export function useCanvasOrder(): string[] {
  return useSyncExternalStore(
    (f) => {
      heard.add(f)
      return () => heard.delete(f)
    },
    read,
    read,
  )
}

export const orderKey = (c: { bot: string; id: string }) => `${c.bot}/${c.id}`

/** The canvases in your order: the ones not placed yet first, as they came, then the placed. */
export function inOrder<T extends { bot: string; id: string }>(all: T[], order: string[]): T[] {
  const at = new Map(order.map((k, i) => [k, i]))
  return all
    .map((c, i) => ({ c, i, o: at.get(orderKey(c)) ?? -1 }))
    .sort((a, b) => a.o - b.o || a.i - b.i)
    .map((x) => x.c)
}

/**
 * The order with `from` moved to where `to` stands, among the keys on screen in the order they
 * show: after it when it was dragged forward, before it when dragged back. Keys not on screen (a
 * filter hides them) keep their places after the ones that are.
 */
export function moveIn(order: string[], shown: string[], from: string, to: string): string[] {
  const forward = shown.indexOf(from) < shown.indexOf(to)
  const next = shown.filter((k) => k !== from)
  next.splice(next.indexOf(to) + (forward ? 1 : 0), 0, from)
  return [...next, ...order.filter((k) => !shown.includes(k))]
}

/**
 * The order with a key put first, as pinning a canvas does. Every canvas on screen is placed too,
 * in the order it shows, since an unplaced one would otherwise stand before the one put first.
 */
export const toFront = (order: string[], shown: string[], key: string) => [
  key,
  ...shown.filter((k) => k !== key),
  ...order.filter((k) => k !== key && !shown.includes(k)),
]
