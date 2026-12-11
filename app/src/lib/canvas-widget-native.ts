/**
 * Android Capacitor bridge for pinning live Canvas home-screen widgets (`CanvasWidgetPlugin.kt`).
 *
 * Sibling to `canvas-shortcut.ts`: on web/PWA or an APK built before `CanvasWidgetPlugin`,
 * `canPinCanvasWidget()` returns `false` so no dead menu row is ever drawn.
 */
import { Capacitor, registerPlugin } from "@capacitor/core"

import type { CanvasMode, CanvasWidgetSize } from "./canvas-document.ts"
import { clampWidgetRefresh } from "./canvas-widget.ts"
import type { Canvas } from "./canvases.ts"
import type { Profile } from "./db.ts"
import { pluginRoot } from "./host-url.ts"
import { isNative } from "./platform.ts"

const PLUGIN = "CanvasWidget"

export interface PinCanvasWidgetOptions {
  canvasId: string
  botId: string
  title: string
  botRoot: string
  apiKey: string
  size: CanvasWidgetSize
  refreshMinutes: number
  previewPng?: string
  previewMode?: CanvasMode
}

interface CanvasWidgetBridge {
  canPinWidget(): Promise<{ supported: boolean }>
  pinWidget(options: PinCanvasWidgetOptions): Promise<void>
  syncBotCredentials(options: {
    botId: string
    botRoot: string
    apiKey: string
  }): Promise<{ updated: number }>
  syncCanvasWidget(options: {
    canvasId: string
    title?: string
    refreshMinutes?: number
  }): Promise<{ updated: number }>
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
  return {
    canvasId: canvas.id,
    botId: profile.id,
    title: canvas.title.trim() || "Canvas",
    botRoot: pluginRoot(profile.baseUrl),
    apiKey: profile.apiKey,
    size: options.size,
    refreshMinutes,
    ...(options.previewPng ? { previewPng: options.previewPng } : {}),
    ...(options.previewMode ? { previewMode: options.previewMode } : {}),
  }
}

/** Requests Android's home-screen widget pin prompt for [canvas] at [options.size]. */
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
  }).catch(() => {})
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
  }).catch(() => {})
}

/** Converts a rendered PNG `Blob` into a base64 data URL so Android can draw it immediately on pin. */
export async function blobToDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ""
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  const mime = blob.type || "image/png"
  return `data:${mime};base64,${btoa(binary)}`
}
