/**
 * What the app says in passing. Inside the Android app it is the phone's own toast, through the
 * `Toast` plugin `MainActivity` registers, so it sits above the keyboard and a sheet and reads as the
 * platform's own; on the web it is the page's toaster (sonner). A phone that can't show it, or an APK
 * built without the plugin, leaves the words to the page, since saying nothing is worse.
 */
import { Capacitor, registerPlugin } from "@capacitor/core"
import { toast } from "sonner"

import { isNative } from "@/lib/platform"

const TOAST_PLUGIN = "Toast"

/** How long a toast that matters is held: Android's long toast, and the page's for the same words. */
const LONG_MS = 3500

const Toast = registerPlugin<{ show(options: { text: string; long?: boolean }): Promise<void> }>(
  TOAST_PLUGIN,
)

function say(text: string, error: boolean) {
  if (!text.trim()) return
  const inThePage = () => (error ? toast.error(text, { duration: LONG_MS }) : toast(text))
  if (!isNative() || !Capacitor.isPluginAvailable(TOAST_PLUGIN)) {
    inThePage()
    return
  }
  void Promise.race([
    Toast.show({ text, long: error }),
    // A call the phone never answers is a WebView torn down mid-call: say it in the page instead.
    new Promise((_, refuse) => setTimeout(() => refuse(new Error("no answer")), LONG_MS)),
  ]).catch(inThePage)
}

/** A line in passing; `tell.error` for something that went wrong, held a little longer. */
export const tell = Object.assign((text: string) => say(text, false), {
  error: (text: string) => say(text, true),
})
