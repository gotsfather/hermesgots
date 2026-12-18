import { App } from "@capacitor/app"

import { isNative } from "@/lib/platform"

/**
 * How long the app must have been out of view before coming back counts as waking. Hermes sends a
 * keepalive every 10s, so a shorter absence rarely costs a connection, and the stream's own idle
 * check still covers one that did.
 */
const AWAY_MS = 5_000

/** One event, one announcement: Android's `resume` and the page's `visibilitychange` both say it. */
const AGAIN_MS = 1_000

const listeners = new Set<() => void>()
let last = 0
let hiddenAt: number | undefined

function announce() {
  const now = Date.now()
  if (now - last < AGAIN_MS) return
  last = now
  for (const listener of [...listeners]) listener()
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    hiddenAt ??= Date.now()
    return
  }
  const away = hiddenAt === undefined ? 0 : Date.now() - hiddenAt
  hiddenAt = undefined
  if (away >= AWAY_MS) announce()
})
window.addEventListener("online", () => announce())
if (isNative()) {
  // `resume` is the phone's own word for coming back, with no minimum absence: the webview does not
  // always report its own visibility, and a phone that slept may not count the time towards a
  // timeout that would end the stream. The debounce keeps the page's own return and this one as
  // one wake.
  void App.addListener("resume", () => announce())
}

/**
 * Calls `listener` when the app comes back after a while away (the screen was off, another app was
 * in front) or the network returns. A connection open from before can be dead without anything
 * having noticed, and a phone that slept may not count that time towards the timeout that would end
 * it. Returns the cleanup.
 */
export function onWake(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
