import { useCallback, type MouseEvent } from "react"
import { useLocation, useNavigate } from "react-router"

import { CHATS_PATH } from "@/lib/chat-layout"

/**
 * The app's one home, and the foot of its history: Chats, the app's list of every bot's chats and
 * rooms (ADR 0182, ADR 0213). Every other screen is opened on top of it, so a press that has gone as
 * far back as the app goes stands here — where the press opens the menu and arms the exit rather
 * than finding nothing behind it.
 */
export const HOME_PATH = CHATS_PATH

/**
 * Whether a press is the reader's own: the left button, with nothing held. A press meant for a new
 * tab or window belongs to the browser, so the app leaves it alone.
 */
export const plainPress = (event: MouseEvent<HTMLAnchorElement>) =>
  !event.defaultPrevented &&
  event.button === 0 &&
  !event.metaKey &&
  !event.ctrlKey &&
  !event.shiftKey &&
  !event.altKey

/**
 * The `onClick` for a link that opens a screen from the menu: the plain press opens it on top of
 * Chats, and a press meant for a new tab or window — a modifier held, or a button other than the
 * left — is left to the link the browser already has. Private to the menu's rows, since only a place
 * is opened this way: a row of a bot's list pushes its conversation over that list instead of taking
 * the list's entry (ADR 0154).
 */
const opensFromRoot = (open: () => void) => (event: MouseEvent<HTMLAnchorElement>) => {
  if (!plainPress(event)) return
  event.preventDefault()
  open()
}

/**
 * A row's own press where it also opens from the app's root: what the row does first, then
 * `opensFromRoot`. The menu's rows all do both, so the order lives here rather than in each of them.
 */
export const menuPress =
  (
    place: (to: string) => void,
    to: string,
    first?: (event: MouseEvent<HTMLAnchorElement>) => void,
  ) =>
  (event: MouseEvent<HTMLAnchorElement>) => {
    first?.(event)
    opensFromRoot(() => place(to))(event)
  }

/** How many entries stand behind the one on screen, Chats being the first of them. */
export const depth = () => (window.history.state as { idx?: number } | null)?.idx ?? 0


/**
 * Gives an address opened cold — a notification's chat, a share, a reload — the root behind it, so a
 * press back reaches Chats before it can leave the app (ADR 0213). It runs before the router mounts
 * and rewrites history rather than navigating: the entry the app was handed moves up one place and
 * Chats takes the first, so the address on screen is drawn once and nothing flashes in its place.
 *
 * An address that is already the root, or one already standing on an entry of its own, is left
 * alone.
 */
export function seedRoot() {
  // Read before writing: `window.location` is the page's, so the first rewrite below would already
  // have changed every part of it.
  const here = {
    pathname: window.location.pathname,
    search: window.location.search,
    hash: window.location.hash,
  }
  const state = window.history.state as { idx?: number } | null
  if ((state?.idx ?? 0) > 0) return
  if (here.pathname === HOME_PATH) return
  // The app's own start address is the root under its other name, and nothing is behind it: the entry
  // is renamed to Chats rather than given a copy of itself to step back onto.
  if (here.pathname === "/") {
    window.history.replaceState({ ...state, idx: 0 }, "", HOME_PATH)
    return
  }
  window.history.replaceState({ ...state, idx: 0 }, "", HOME_PATH)
  window.history.pushState({ idx: 1 }, "", `${here.pathname}${here.search}${here.hash}`)
}

export function useNav() {
  const navigate = useNavigate()
  const { pathname } = useLocation()

  /**
   * Opens a screen from the menu: Chats is put back as the only entry behind it, and the screen is
   * pushed over that. `state` rides the entry the screen takes, so a screen that names what it
   * belongs to still can. A press on the row already on show is no move at all, since pushing it
   * again would only give back a step that lands where the reader already stands.
   */
  const place = useCallback(
    (to: string, state?: Record<string, unknown>) => {
      const target = to === "/" ? HOME_PATH : to
      if (target === pathname) return
      const steps = depth()
      // Chats is the root itself, so a press that opens it steps back to the entry already holding
      // it rather than pushing a second copy over the first.
      if (target === HOME_PATH) {
        if (steps) window.history.go(-steps)
        else void navigate(HOME_PATH, { replace: true })
        return
      }
      if (!steps) return void navigate(target, { state })
      window.addEventListener("popstate", () => navigate(target, { state }), { once: true })
      window.history.go(-steps)
    },
    [navigate, pathname],
  )

  /**
   * Returns to the parent screen: back when it opened this one, else in this one's place. `state`
   * rides the entry that takes this one's place, so a screen that both opens and is stepped back
   * onto can tell the two apart.
   *
   * Chats is the only root, and every screen the app opened was pushed by the screen holding it, so
   * from two steps up the parent named here is what stands behind. From the first step it is not:
   * that one entry is the root itself — where a screen an address opened cold stands — so the parent
   * takes this entry's place and the root stays where it is.
   */
  const up = useCallback(
    (to: string, state?: Record<string, unknown>) => {
      if (depth() > 1 || (depth() === 1 && to === HOME_PATH)) window.history.back()
      else void navigate(to, { replace: true, state })
    },
    [navigate],
  )

  /**
   * The guard a screen gives the back button where the menu and a list both open it: whatever
   * opened it stands behind it — at the least Chats — so the press steps back to that. Standing at
   * Chats itself, nothing is behind it, so the press is left to the app, which opens the menu and
   * arms the exit.
   */
  const back = useCallback(
    () => () => {
      if (!depth()) return false
      window.history.back()
      return true
    },
    [],
  )

  return { place, up, back }
}
