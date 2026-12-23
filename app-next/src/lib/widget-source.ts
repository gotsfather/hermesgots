/** Read the source and canvas-owned documents without asking the gateway to launch Chromium. */
import { readAnswer, forgetAnswer } from "@/lib/host-answers"
import { PluginRefused, pluginCall, type HostConnection } from "@/lib/plugin-info"
import { forgetCached } from "@/lib/media-cache"
import { WIDGET_SIZES } from "@/lib/widget-sizes"
import { widgetSourceOf } from "@/lib/widget-snapshot"
import { READ_TIMEOUT_MS } from "@/lib/freshness"

const KIND = "canvas-widget-source"
/** The source with every document field, kept apart from the one a layout's fields were cut to. */
const WHOLE_KIND = "canvas-widget-source-whole"
/** Never persist a bearer token in a key, or reuse a source across credential changes. */
export async function widgetAuthKey(host: HostConnection, id: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(host.apiKey))
  return `${id}:${Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("")}`
}
export async function forgetWidgetSource(host: HostConnection, id: string) {
  if (!globalThis.crypto?.subtle) return
  const key = await widgetAuthKey(host, id)
  await Promise.all([
    forgetAnswer(host.baseUrl, KIND, key),
    forgetAnswer(host.baseUrl, WHOLE_KIND, key),
    ...WIDGET_SIZES.flatMap((size) =>
      ["light", "dark"].map((mode) => forgetCached(host.baseUrl, `widget:${key}:${size}:${mode}`)),
    ),
  ])
}
const pending = new Map<string, ReturnType<typeof fetchWidgetSource>>()
/** `whole` asks for every document field, for a screen that draws the widget's own HTML. */
export function readWidgetSource(host: HostConnection, id: string, whole = false) {
  const key = `${host.baseUrl}\n${host.apiKey}\n${id}\n${whole}`
  const existing = pending.get(key)
  if (existing) return existing
  const read = fetchWidgetSource(host, id, whole)
  pending.set(key, read)
  const clear = () => {
    if (pending.get(key) === read) pending.delete(key)
  }
  void read.then(clear, clear)
  return read
}
async function fetchWidgetSource(host: HostConnection, id: string, whole: boolean) {
  const kind = whole ? WHOLE_KIND : KIND
  const get = async () => {
    const body = (await pluginCall(
      host,
      `/canvases/${encodeURIComponent(id)}/widget/source${whole ? "?data=whole" : ""}`,
      {
        signal: AbortSignal.timeout(READ_TIMEOUT_MS),
      },
    )) as { widget?: unknown }
    const source = widgetSourceOf(body?.widget, id)
    if (!source) throw new Error("This widget source couldn’t be read.")
    return source
  }
  if (!globalThis.crypto?.subtle) return { value: await get(), kept: false, at: Date.now() }
  const key = await widgetAuthKey(host, id)
  try {
    return await readAnswer(host.baseUrl, kind, key, get)
  } catch (error) {
    if (
      error instanceof PluginRefused &&
      (error.status === 401 || error.status === 403 || error.status === 404)
    )
      await forgetAnswer(host.baseUrl, kind, key).catch(() => {})
    throw error
  }
}
