/**
 * The app's half of a canvas's home-screen shortcut (ADR 0233): a tap opens
 * `gots://canvas?id=<canvas>`, and this turns it into the canvas's own address with the flag that
 * says it stands as its own app.
 *
 * One handler beside `PushLinks`, for the same reason: the app has one listener for the links it is
 * opened with, and each module answers only for the addresses that are its own.
 */
import { useEffect, useRef } from "react"
import { useNavigate } from "react-router"

import { canvasShortcutPath } from "@/lib/canvas-shortcut"
import { onAppLink } from "@/lib/native"

export function CanvasShortcutLinks() {
  const navigate = useNavigate()
  // The handler is registered once per mount, and the navigation it makes is the router's current
  // one: a remount replaces the function the link is handed rather than registering another.
  const path = useRef<(url: string) => boolean>(() => false)
  path.current = (url) => {
    const to = canvasShortcutPath(url)
    if (!to) return false
    navigate(to)
    return true
  }
  useEffect(
    () =>
      onAppLink((url) => path.current(url)),
    [],
  )
  return null
}
