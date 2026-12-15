import { App } from "@capacitor/app"
import { Browser } from "@capacitor/browser"

import { isNative } from "@/lib/platform"

/**
 * The Android app's ties to the device that sign-in needs: which site it talks to, how a link opens
 * outside the app, and the `gots://` links that hand a sign-in back. The back button and the tray's
 * links join it in later milestones.
 */

/**
 * A URL opened outside the app: the platform's browser in the Android app, a new tab on the web.
 * The tab gets no opener and no referrer: a canvas or a message is not the app, and nothing it opens
 * is told where it came from.
 */
export function openExternal(url: string) {
  if (isNative()) {
    void Browser.open({ url })
    return
  }
  window.open(url, "_blank", "noopener,noreferrer")
}

/** The Netlify deploy the app signs in and syncs through, baked in by `pnpm build:android`. */
export const SITE_URL = (import.meta.env.VITE_SITE_URL ?? "").replace(/\/+$/, "")

/**
 * The site this build is served from: the deploy baked into the app, whose webview sits on
 * `https://localhost`, or the origin of the page serving the site. One rule for everything that has
 * to name this site — the registry link, a Server access flow's return page, the start that hands the
 * host its address — since a copy per caller is an answer that drifts.
 */
export function siteUrl() {
  return SITE_URL || (typeof window === "undefined" ? "" : window.location.origin)
}

const NATIVE_AUTH = "gots-next:native-auth"

/**
 * Identity returns to the page that started sign-in, `/auth/native.html`. If it lands on the site
 * root instead, send the tokens on to that page so they reach the app, not this browser.
 */
export function handBackNativeSignIn() {
  if (isNative() || !location.hash.includes("access_token=")) return false
  let started: number
  try {
    started = Number(localStorage.getItem(NATIVE_AUTH))
    localStorage.removeItem(NATIVE_AUTH)
  } catch {
    return false
  }
  if (!started || Date.now() - started > 10 * 60_000) return false
  location.replace(`/auth/native.html${location.hash}`)
  return true
}

/** One module's answer to a link: whether the address was its own to act on. */
type AppLink = (url: string) => boolean

/** The handlers, in the order they were registered: the first to take an address ends it. */
const appLinks = new Set<AppLink>()

let listeningForLinks = false

/** The address the app was started with, kept until a handler takes it. */
let launchAddress: string | undefined

function handLink(url: string | undefined) {
  if (!url?.startsWith("gots://")) return false
  for (const take of appLinks) if (take(url)) return true
  return false
}

/**
 * Hands the app's links to the modules that answer for them: the address that starts a cold app, and
 * every `gots://` address it is opened with while it runs. One listener for the whole app, since
 * three each registering their own drifted apart — and the launch address is read here too, because
 * a tap that starts the app from cold is no new intent and no `appUrlOpen` event ever carries it.
 *
 * A handler answers whether the address was its own: `gots://auth` is the sign-in's, `gots://mcp` is
 * a Server access handoff, and the push links are the tray's. The first handler to take an address
 * ends it, so two modules can never act on one link — each keeps its own rule about which addresses
 * are that one's, and this only decides who is asked.
 *
 * The launch address is also kept until a handler takes it, so a module that starts a moment later
 * still sees the tap that opened the app.
 */
export function onAppLink(take: AppLink) {
  if (!isNative()) return
  appLinks.add(take)
  if (listeningForLinks) {
    // A handler that arrives after the launch address was read is still owed it.
    if (launchAddress !== undefined && take(launchAddress)) launchAddress = undefined
    return
  }
  listeningForLinks = true
  void App.addListener("appUrlOpen", ({ url }) => {
    handLink(url)
  })
  void App.getLaunchUrl()
    .then((started) => {
      if (started?.url?.startsWith("gots://") && !handLink(started.url)) launchAddress = started.url
    })
    .catch((error: unknown) => console.debug("[gots] launch address unread", error))
}
