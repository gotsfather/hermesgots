/** A widget's page and its canvas's documents, read from the host and kept on this device. */
import { readAnswer, forgetAnswer } from "@/lib/host-answers"
import { PluginRefused, pluginCall, type HostConnection } from "@/lib/plugin-info"
import { forgetCached } from "@/lib/media-cache"
import { WIDGET_SIZES } from "@/lib/widget-sizes"
import { widgetSourceOf } from "@/lib/widget-snapshot"
import { READ_TIMEOUT_MS } from "@/lib/freshness"

// Not `canvas-widget-source`, whose kept answers may hold only the fields a layout named.
const KIND = "canvas-widget-source-whole"
const OLD_KIND = "canvas-widget-source"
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
    // What a build before ADR 0317 kept: the cut-down source, and the pictures the host drew.
    forgetAnswer(host.baseUrl, OLD_KIND, key),
    ...WIDGET_SIZES.flatMap((size) =>
      ["light", "dark"].map((mode) => forgetCached(host.baseUrl, `widget:${key}:${size}:${mode}`)),
    ),
  ])
}
const pending = new Map<string, ReturnType<typeof fetchWidgetSource>>()
export function readWidgetSource(host: HostConnection, id: string) {
  const key = `${host.baseUrl}\n${host.apiKey}\n${id}`
  const existing = pending.get(key)
  if (existing) return existing
  const read = fetchWidgetSource(host, id)
  pending.set(key, read)
  const clear = () => {
    if (pending.get(key) === read) pending.delete(key)
  }
  void read.then(clear, clear)
  return read
}
async function fetchWidgetSource(host: HostConnection, id: string) {
  const get = async () => {
    const body = (await pluginCall(
      host,
      // A 0.165.0 plugin leaves out the fields a widget's layout didn't name unless it is asked.
      `/canvases/${encodeURIComponent(id)}/widget/source?data=whole`,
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
    return await readAnswer(host.baseUrl, KIND, key, get)
  } catch (error) {
    if (
      error instanceof PluginRefused &&
      (error.status === 401 || error.status === 403 || error.status === 404)
    )
      await forgetAnswer(host.baseUrl, KIND, key).catch(() => {})
    throw error
  }
}
