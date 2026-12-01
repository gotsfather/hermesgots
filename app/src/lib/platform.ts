import { Capacitor } from "@capacitor/core"

/** Whether this is the Android app, where the page is served from `https://localhost`. */
export const isNative = () => Capacitor.isNativePlatform()

/**
 * Marks the document as the Android app's, which is what `index.css` reads to leave the scrollbar to
 * the platform. The app's own thin rail is the web's — drawn on every element, 8px in the WebKit
 * path and thin in the standard one — while Android draws overlay bars that appear as a screen
 * scrolls and take no room from it. Called once, before the app's first render.
 */
export function markNativeScrollbars(doc: Document = document) {
  if (!isNative()) return
  doc.documentElement.setAttribute("data-native", "")
}
