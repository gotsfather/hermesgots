/**
 * Android Capacitor bridge for pinning live Canvas home-screen widgets (`CanvasWidgetPlugin.kt`).
 *
 * Sibling to `canvas-shortcut.ts`: on web/PWA or an APK built before `CanvasWidgetPlugin`,
 * `canPinCanvasWidget()` returns `false` so no dead menu row is ever drawn.
 */
import { Capacitor, registerPlugin } from "@capacitor/core"

import { WIDGET_SIZES, type CanvasMode, type CanvasWidgetSize } from "./canvas-document.ts"
import { clampWidgetRefresh } from "./canvas-widget.ts"
import type { Canvas } from "./canvases.ts"
import type { Profile } from "./db.ts"
import { pluginRoot } from "./host-url.ts"
import { isNative } from "./platform.ts"
import { quietly } from "./report.ts"

const PLUGIN = "CanvasWidget"

export interface PinCanvasWidgetOptions {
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
}

export interface SyncCanvasWidgetBotOptions {
  botId: string
  botRoot: string
  apiKey: string
}

export interface SyncCanvasWidgetConfigOptions {
  canvasId: string
  title?: string
  refreshMinutes?: number
}

interface CanvasWidgetBridge {
  pinWidget(options: PinCanvasWidgetOptions): Promise<void>
  syncBotCredentials(options: SyncCanvasWidgetBotOptions): Promise<{ updated: number }>
  syncCanvasWidget(options: SyncCanvasWidgetConfigOptions): Promise<{ updated: number }>
}

const CanvasWidget = registerPlugin<CanvasWidgetBridge>(PLUGIN)

/**
 * Whether this build can pin a live Android home-screen widget: the Android APK whose native
 * bridge carries `CanvasWidget`. Web/PWA and older APKs omit the menu row cleanly.
 */
export function canPinCanvasWidget(): boolean {
  return isNative() && Capacitor.getPlatform() === "android" && Capacitor.isPluginAvailable(PLUGIN)
}

/** Builds the native pin payload from a profile, canvas, and chosen size/preview. */
export function buildPinWidgetPayload(
  profile: Pick<Profile, "id" | "baseUrl" | "apiKey">,
  canvas: Pick<Canvas, "id" | "title" | "widget">,
  options: {
    size: CanvasWidgetSize
    previewPng?: string
    previewMode?: CanvasMode
  },
): PinCanvasWidgetOptions {
  const refreshMinutes = clampWidgetRefresh(canvas.widget?.refreshMinutes ?? 30)
  const sizes = canvas.widget?.sizes?.length ? [...canvas.widget.sizes] : [...WIDGET_SIZES]
  return {
    canvasId: canvas.id,
    botId: profile.id,
    title: canvas.title.trim() || "Canvas",
    botRoot: pluginRoot(profile.baseUrl),
    apiKey: profile.apiKey,
    size: options.size,
    sizes,
    refreshMinutes,
    ...(options.previewPng ? { previewPng: options.previewPng } : {}),
    ...(options.previewMode ? { previewMode: options.previewMode } : {}),
  }
}

/** Throws when `canPinCanvasWidget()` is false. */
export async function pinCanvasWidget(
  profile: Pick<Profile, "id" | "baseUrl" | "apiKey">,
  canvas: Pick<Canvas, "id" | "title" | "widget">,
  options: {
    size: CanvasWidgetSize
    previewPng?: string
    previewMode?: CanvasMode
  },
): Promise<void> {
  if (!canPinCanvasWidget()) {
    throw new Error("Home-screen widgets are only available in the Android app.")
  }
  await CanvasWidget.pinWidget(buildPinWidgetPayload(profile, canvas, options))
}

/** Mirrors a bot's updated host URL or API key to any pinned Android widgets belonging to it. */
export async function syncCanvasWidgetBot(
  profile: Pick<Profile, "id" | "baseUrl" | "apiKey">,
): Promise<void> {
  if (!canPinCanvasWidget()) return
  await CanvasWidget.syncBotCredentials({
    botId: profile.id,
    botRoot: pluginRoot(profile.baseUrl),
    apiKey: profile.apiKey,
  }).catch(quietly("syncing a canvas widget"))
}

/** Mirrors a canvas rename or refresh-interval change to any pinned Android widgets for it. */
export async function syncCanvasWidgetConfig(
  canvasId: string,
  changes: { title?: string; refreshMinutes?: number },
): Promise<void> {
  if (!canPinCanvasWidget()) return
  if (changes.title === undefined && changes.refreshMinutes === undefined) return
  await CanvasWidget.syncCanvasWidget({
    canvasId,
    ...(changes.title !== undefined ? { title: changes.title } : {}),
    ...(changes.refreshMinutes !== undefined
      ? { refreshMinutes: clampWidgetRefresh(changes.refreshMinutes) }
      : {}),
  }).catch(quietly("syncing a canvas widget"))
}
