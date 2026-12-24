/**
 * Tells Android whether it draws every home screen widget itself (Developer › Widgets, ADR 0315), now
 * and whenever the switch moves: the launcher's refreshes run with the app closed, so they read the
 * phone's own copy of the setting.
 */
import { liveQuery } from "dexie"

import { setCanvasWidgetDrawHere } from "@/lib/canvas-widget-native"
import { phoneWidgetsShown } from "@/lib/developer-settings"
import { getSettings } from "@/lib/device-settings"

export function watchPhoneWidgets() {
  liveQuery(async () => phoneWidgetsShown(await getSettings())).subscribe((on) => {
    void setCanvasWidgetDrawHere(on)
  })
}
