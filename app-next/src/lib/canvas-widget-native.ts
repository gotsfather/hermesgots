/**
 * The Android app's home screen widgets for canvases (`CanvasWidgetPlugin.kt`): pin one, and keep
 * the launcher's picker and pinned widgets in step with each bot's canvases. The widget draws itself
 * from the host on its own clock, so all the app hands over is where the host is, its key, and the
 * canvas's sizes and refresh.
 *
 * On the web, or an older Android build without the bridge, `canPinCanvasWidget()` is false and
 * nothing here does anything.
 */
import { Capacitor, registerPlugin } from "@capacitor/core"

import { WIDGET_SIZES, type CanvasMode, type CanvasWidgetSize } from "@/lib/canvas-document"
import type { HostCanvas } from "@/lib/canvas-host"
import { clampWidgetRefresh } from "@/lib/canvas-widget"
import { pluginRoot } from "@/lib/host-url"
import { isNative } from "@/lib/platform"

const PLUGIN = "CanvasWidget"

interface CatalogItem {
  canvasId: string
  title: string
  defaultSize: CanvasWidgetSize
  sizes: CanvasWidgetSize[]
  refreshMinutes: number
}

interface CanvasWidgetBridge {
  pinWidget(options: {
    canvasId: string
    botId: string
    title: string
    botRoot: string
    apiKey: string
    size: CanvasWidgetSize
    sizes: CanvasWidgetSize[]
    refreshMinutes: number
    previewPng?: string
    previewMode?: CanvasMode
  }): Promise<void>
  syncCanvasWidget(options: {
    canvasId: string
    title?: string
    refreshMinutes?: number
  }): Promise<{ updated: number }>
  syncCatalog(options: {
    botId: string
    botName: string
    botRoot: string
    apiKey: string
    canvases: CatalogItem[]
  }): Promise<{ count: number }>
}

const CanvasWidget = registerPlugin<CanvasWidgetBridge>(PLUGIN)

/** The bot a widget belongs to: its id, name, and how to reach its host. */
export interface WidgetBot {
  id: string
  name: string
  baseUrl: string
  apiKey: string
}

type WidgetCanvas = Pick<HostCanvas, "id" | "title" | "archived" | "widget">

/** Whether this is the Android app with the widget bridge in it. */
export function canPinCanvasWidget(): boolean {
  return isNative() && Capacitor.getPlatform() === "android" && Capacitor.isPluginAvailable(PLUGIN)
}

/** A canvas as the launcher's picker lists it. */
export function catalogItem(canvas: WidgetCanvas): CatalogItem {
  const sizes = canvas.widget?.sizes.length ? [...canvas.widget.sizes] : [...WIDGET_SIZES]
  const wanted = canvas.widget?.defaultSize
  return {
    canvasId: canvas.id,
    title: canvas.title.trim() || "Canvas",
    defaultSize: wanted && sizes.includes(wanted) ? wanted : sizes[0],
    sizes,
    refreshMinutes: clampWidgetRefresh(canvas.widget?.refreshMinutes ?? 30),
  }
}

/** Asks the launcher to put a canvas's widget on the home screen, at the size picked. */
export async function pinCanvasWidget(
  bot: WidgetBot,
  canvas: WidgetCanvas,
  options: { size: CanvasWidgetSize; previewPng?: string; previewMode?: CanvasMode },
) {
  if (!canPinCanvasWidget()) throw new Error("Home screen widgets are in the Android app.")
  const item = catalogItem(canvas)
  await CanvasWidget.pinWidget({
    canvasId: item.canvasId,
    botId: bot.id,
    title: item.title,
    botRoot: pluginRoot(bot.baseUrl),
    apiKey: bot.apiKey,
    size: options.size,
    sizes: item.sizes,
    refreshMinutes: item.refreshMinutes,
    ...(options.previewPng ? { previewPng: options.previewPng } : {}),
    ...(options.previewMode ? { previewMode: options.previewMode } : {}),
  })
}

/** Tells pinned widgets of a canvas its new title or refresh. */
export async function syncCanvasWidgetConfig(
  canvasId: string,
  changes: { title?: string; refreshMinutes?: number },
) {
  if (!canPinCanvasWidget()) return
  if (changes.title === undefined && changes.refreshMinutes === undefined) return
  await CanvasWidget.syncCanvasWidget({
    canvasId,
    ...(changes.title !== undefined ? { title: changes.title } : {}),
    ...(changes.refreshMinutes !== undefined
      ? { refreshMinutes: clampWidgetRefresh(changes.refreshMinutes) }
      : {}),
  }).catch(() => undefined)
}

/** Hands the launcher's picker a bot's canvases that have a widget, so it can list them. */
export async function syncCanvasWidgetCatalog(bot: WidgetBot, canvases: readonly WidgetCanvas[]) {
  if (!canPinCanvasWidget()) return
  await CanvasWidget.syncCatalog({
    botId: bot.id,
    botName: bot.name.trim(),
    botRoot: pluginRoot(bot.baseUrl),
    apiKey: bot.apiKey,
    canvases: canvases.filter((c) => !c.archived && c.widget).map(catalogItem),
  }).catch(() => undefined)
}
