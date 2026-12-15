/**
 * Opens a page outside the app: a pull request or issue on GitHub, or a file the host signed. The
 * phone's own browser on Android, a new tab on the web.
 */
import { Browser } from "@capacitor/browser"

import { isNative } from "@/lib/platform"

export function openLink(url: string) {
  if (isNative()) void Browser.open({ url })
  else window.open(url, "_blank", "noopener,noreferrer")
}
