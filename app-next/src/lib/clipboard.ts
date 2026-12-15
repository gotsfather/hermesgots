/**
 * The text on the clipboard, for a Paste button. Inside the Android app the phone reads it (the
 * `Clipboard` plugin `MainActivity` registers), since the WebView refuses the page without asking;
 * on the web the browser does, and may ask first. Undefined when neither can.
 */
import { Capacitor, registerPlugin } from "@capacitor/core"

import { isNative } from "@/lib/platform"

const Clipboard = registerPlugin<{ read(): Promise<{ text: string }> }>("Clipboard")

export async function readClipboard(): Promise<string | undefined> {
  if (isNative() && Capacitor.isPluginAvailable("Clipboard")) {
    try {
      return (await Clipboard.read()).text
    } catch {
      // Falls through to the page's own way.
    }
  }
  try {
    return await navigator.clipboard.readText()
  } catch {
    return undefined
  }
}
