/** Read the source and canvas-owned documents without asking the gateway to launch Chromium. */
import {
  byCodePoint,
  inOrder,
  storedDocs,
  type BridgeQueryCall,
  type CanvasCopy,
  type CanvasDoc,
} from "@/lib/canvas-bridge"
import { widgetLayoutOf, type WidgetLayout } from "@/lib/widget-layout"
import { readAnswer, forgetAnswer } from "@/lib/host-answers"
import { PluginRefused, pluginCall, type HostConnection } from "@/lib/plugin-info"
import { forgetCached } from "@/lib/media-cache"
import { WIDGET_SIZES } from "@/lib/widget-sizes"
import { READ_TIMEOUT_MS } from "@/lib/freshness"

export interface WidgetSource {
  id: string
  version: number
  docsAt: number
  html: string
  foreign: boolean
  documents: CanvasDoc[]
  partial: boolean
  layout?: WidgetLayout
}
export function widgetSourceOf(raw: unknown, id: string): WidgetSource | undefined {
  if (!raw || typeof raw !== "object") return
  const r = raw as Record<string, unknown>,
    meta = r.widget as { layout?: unknown } | undefined
  if (
    r.id !== id ||
    typeof r.version !== "number" ||
    typeof r.html !== "string" ||
    !r.html ||
    r.html.length > 131072 ||
    !Array.isArray(r.documents) ||
    typeof r.partial !== "boolean"
  )
    return
  const documents = storedDocs(r.documents)
  return {
    id,
    version: r.version,
    docsAt: typeof r.docs_at === "number" ? r.docs_at : 0,
    html: r.html,
    foreign: r.foreign === true,
    documents,
    partial: r.partial || documents.length !== r.documents.length,
    layout: widgetLayoutOf(meta?.layout),
  }
}
const KIND = "canvas-widget-source"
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
    const body = (await pluginCall(host, `/canvases/${encodeURIComponent(id)}/widget/source`, {
      signal: AbortSignal.timeout(READ_TIMEOUT_MS),
    })) as { widget?: unknown }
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
/** Local snapshots never manufacture a count or query result from incomplete data. */
const partialError = () =>
  Object.assign(new Error("The cached canvas data is incomplete."), { code: "partial" })
export function snapshotCopy(source: WidgetSource): CanvasCopy {
  const rows = inOrder(source.documents),
    of = (c: string) => rows.filter((r) => r.collection === c)
  return {
    async docs(c) {
      if (source.partial) throw partialError()
      return of(c)
    },
    async get(c, id) {
      return of(c).find((r) => r.id === id)
    },
    async count(c) {
      if (source.partial) throw partialError()
      return of(c).length
    },
    async whole() {
      return !source.partial
    },
    async page(c, after, limit) {
      if (source.partial) throw partialError()
      const all = of(c).filter((r) => after === null || byCodePoint(r.id, after) > 0),
        sel = all.slice(0, limit)
      return { rows: sel, next: all.length > limit ? (sel.at(-1)?.id ?? null) : null }
    },
  }
}
function value(row: CanvasDoc, field: string): unknown {
  const doc = row.doc
  return doc && typeof doc === "object" && !Array.isArray(doc) && Object.hasOwn(doc, field)
    ? (doc as Record<string, unknown>)[field]
    : null
}
const sqlValue = (v: unknown) => (typeof v === "boolean" ? Number(v) : v)
function comparable(v: unknown) {
  return v === null || typeof v === "number" || typeof v === "string" || typeof v === "boolean"
}
function compare(a: unknown, b: unknown) {
  a = sqlValue(a)
  b = sqlValue(b)
  if (a === b) return 0
  if (a === null || a === undefined) return -1
  if (b === null || b === undefined) return 1
  if (typeof a === "number" && typeof b === "number") return a - b
  if (typeof a === "number") return -1
  if (typeof b === "number") return 1
  return byCodePoint(String(a), String(b))
}
export async function snapshotQuery(source: WidgetSource, call: BridgeQueryCall) {
  if (source.partial) throw partialError()
  let rows = source.documents.filter((r) => r.collection === call.collection)
  // Complex JSON fields are queried by SQLite on the host. Don't invent a different result locally.
  for (const test of call.where) {
    if (rows.some((r) => !comparable(value(r, test.field))))
      throw new Error("This query needs the host.")
    rows = rows.filter((r) => {
      const a = sqlValue(value(r, test.field)),
        b = sqlValue(test.value)
      if (a === null || a === undefined) return false
      switch (test.op) {
        case "eq":
          return a === b
        case "gt":
          return compare(a, b) > 0
        case "lt":
          return compare(a, b) < 0
        case "contains":
          return String(a).includes(String(b))
        case "prefix":
          return String(a).startsWith(String(b))
      }
    })
  }
  const field = call.order.field
  if (field && rows.some((r) => !comparable(value(r, field))))
    throw new Error("This query needs the host.")
  rows = [...rows].sort(
    (a, b) =>
      (field ? compare(value(a, field), value(b, field)) : byCodePoint(a.id, b.id)) *
        (call.order.dir === "desc" ? -1 : 1) || byCodePoint(a.id, b.id),
  )
  return { documents: rows.slice(call.offset, call.offset + call.limit), total: rows.length }
}
