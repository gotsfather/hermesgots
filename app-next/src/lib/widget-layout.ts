/** Local widgets are data + a bounded display grammar, never executable code or URLs. */
import type { CanvasDoc } from "./canvas-bridge.ts"
import type { WidgetSize } from "./widget-sizes.ts"

export const ACCENTS = ["blue", "teal", "green", "amber", "rose", "violet"] as const
export type Accent = (typeof ACCENTS)[number]
export type Scalar = string | number | boolean
export type Selection = {
  collection: string
  where?: { field: string; equals?: Scalar; today?: true }
}
export type Binding = Selection & { op: "count" | "sum" | "average" | "latest"; field?: string }
export type WidgetValue = Scalar | Binding
export type LayoutBlock =
  | { type: "metric"; label: string; value: WidgetValue; suffix?: string }
  | { type: "text"; label: string; value: WidgetValue }
  | { type: "progress"; label: string; value: WidgetValue; total: WidgetValue }
  | (Selection & { type: "sparkline" | "list"; label: string; field: string; limit: number })
export interface WidgetLayout {
  version: 1
  title: string
  accent: Accent
  blocks: LayoutBlock[]
}
export interface BlockModel {
  type: LayoutBlock["type"]
  label: string
  value?: string
  detail?: string
  progress?: number
  list?: string[]
  points?: number[]
  missing?: boolean
}
const object = (v: unknown): Record<string, unknown> | undefined =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined
const word = (v: unknown, n: number): v is string =>
  typeof v === "string" && Boolean(v.trim()) && v.length <= n
const field = (v: unknown): v is string => typeof v === "string" && /^[a-zA-Z0-9_]{1,64}$/.test(v)
const numeric = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 1e15
const scalar = (v: unknown): v is Scalar => word(v, 160) || numeric(v) || typeof v === "boolean"
function selection(r: Record<string, unknown>): Selection | undefined {
  if (!word(r.collection, 128)) return
  const where = object(r.where)
  if (r.where !== undefined) {
    if (!where || !field(where.field)) return
    if (where.today === true && where.equals === undefined)
      return { collection: r.collection, where: { field: where.field, today: true } }
    if (!scalar(where.equals) || where.today !== undefined) return
    return { collection: r.collection, where: { field: where.field, equals: where.equals } }
  }
  return { collection: r.collection }
}
function valueOf(v: unknown): WidgetValue | undefined {
  if (scalar(v)) return v
  const r = object(v)
  if (!r) return
  const s = selection(r)
  if (!s || (r.op !== "count" && r.op !== "sum" && r.op !== "average" && r.op !== "latest")) return
  if (r.op !== "count" && !field(r.field)) return
  return { ...s, op: r.op, ...(field(r.field) ? { field: r.field } : {}) }
}
export function widgetLayoutOf(raw: unknown): WidgetLayout | undefined {
  const r = object(raw)
  if (
    !r ||
    r.version !== 1 ||
    !word(r.title, 64) ||
    !ACCENTS.includes(r.accent as Accent) ||
    !Array.isArray(r.blocks) ||
    r.blocks.length < 1 ||
    r.blocks.length > 4
  )
    return
  const blocks: LayoutBlock[] = []
  for (const rawBlock of r.blocks) {
    const b = object(rawBlock)
    if (!b || !word(b.label, 48)) return
    const label = b.label
    if (b.type === "metric" || b.type === "text" || b.type === "progress") {
      const value = valueOf(b.value)
      if (value === undefined) return
      if (b.type === "progress") {
        const total = valueOf(b.total)
        if (total === undefined) return
        blocks.push({ type: b.type, label, value, total })
      } else if (b.type === "metric") {
        if (b.suffix !== undefined && !word(b.suffix, 12)) return
        blocks.push({
          type: b.type,
          label,
          value,
          ...(word(b.suffix, 12) ? { suffix: b.suffix } : {}),
        })
      } else blocks.push({ type: b.type, label, value })
    } else if (b.type === "sparkline" || b.type === "list") {
      const s = selection(b)
      if (
        !s ||
        !field(b.field) ||
        typeof b.limit !== "number" ||
        !Number.isInteger(b.limit) ||
        b.limit < 1 ||
        b.limit > (b.type === "list" ? 5 : 24)
      )
        return
      blocks.push({ ...s, type: b.type, label, field: b.field, limit: b.limit })
    } else return
  }
  return { version: 1, title: r.title, accent: r.accent as Accent, blocks }
}
export function dateKey(now: Date) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
}
function fieldValue(doc: CanvasDoc, key: string | undefined): unknown {
  const body = object(doc.doc)
  return key && body && Object.hasOwn(body, key) ? body[key] : undefined
}
function selected(s: Selection, docs: CanvasDoc[], today: string): CanvasDoc[] {
  const where = s.where
  return docs.filter(
    (d) =>
      d.collection === s.collection &&
      (!where || fieldValue(d, where.field) === (where.today ? today : where.equals)),
  )
}
function recent(docs: CanvasDoc[]) {
  return [...docs].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}
function resolve(
  v: WidgetValue,
  docs: CanvasDoc[],
  partial: boolean,
  today: string,
): Scalar | undefined {
  if (typeof v !== "object") return v
  if (partial) return
  const rows = selected(v, docs, today)
  if (v.op === "count") return rows.length
  if (v.op === "latest") {
    const one = recent(rows).at(-1)
    const val = one ? fieldValue(one, v.field) : undefined
    return scalar(val) ? val : undefined
  }
  const values = rows.map((d) => fieldValue(d, v.field)).filter(numeric)
  if (values.length !== rows.length || (v.op === "average" && !values.length)) return
  const sum = values.reduce((a, b) => a + b, 0)
  const n = v.op === "average" ? sum / values.length : sum
  return numeric(n) ? n : undefined
}
function display(v: Scalar | undefined) {
  if (v === undefined) return "—"
  if (typeof v === "number")
    return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(v)
  if (typeof v === "boolean") return v ? "Yes" : "No"
  return v
}
export function blockModels(
  layout: WidgetLayout,
  docs: CanvasDoc[],
  partial: boolean,
  now = new Date(),
): BlockModel[] {
  const today = dateKey(now)
  return layout.blocks.map((b) => {
    const out: BlockModel = { type: b.type, label: b.label }
    if (b.type === "metric" || b.type === "text") {
      const v = resolve(b.value, docs, partial, today)
      return {
        ...out,
        value: display(v),
        ...(b.type === "metric" && v !== undefined ? { detail: b.suffix } : {}),
        missing: v === undefined,
      }
    }
    if (b.type === "progress") {
      const v = resolve(b.value, docs, partial, today),
        t = resolve(b.total, docs, partial, today)
      if (!numeric(v) || !numeric(t) || t <= 0 || v < 0)
        return { ...out, value: "—", missing: true }
      return { ...out, value: display(v), detail: `of ${display(t)}`, progress: Math.min(1, v / t) }
    }
    if (partial) return { ...out, missing: true }
    const rows = recent(selected(b, docs, today)).slice(-b.limit)
    const values = rows.map((d) => fieldValue(d, b.field))
    if (b.type === "list")
      return {
        ...out,
        list: values.filter(scalar).map(display).reverse(),
        missing: values.some((v) => !scalar(v)),
      }
    if (values.some((v) => !numeric(v))) return { ...out, missing: true }
    return { ...out, points: values as number[] }
  })
}
export const widgetDimensions = (size: WidgetSize): [number, number] => [
  size === "2x2" ? 170 : 356,
  size === "4x4" ? 356 : 170,
]
export interface WidgetCell {
  x: number
  y: number
  w: number
  h: number
}
/** Keep the most important one/two/four blocks at each size; all layouts share this grid. */
export function widgetCells(size: WidgetSize, count: number): WidgetCell[] {
  const [w, h] = widgetDimensions(size)
  const width = w - 24,
    height = h - 52
  const n = Math.min(count, size === "2x2" ? 1 : size === "4x2" ? 2 : 4)
  if (n <= 0) return []
  if (n === 1) return [{ x: 12, y: 38, w: width, h: height }]
  if (size === "4x2")
    return [0, 1].map((i) => ({
      x: 12 + i * ((width + 8) / 2),
      y: 38,
      w: (width - 8) / 2,
      h: height,
    }))
  if (n === 2)
    return [0, 1].map((i) => ({
      x: 12,
      y: 38 + i * ((height + 8) / 2),
      w: width,
      h: (height - 8) / 2,
    }))
  const cw = (width - 8) / 2,
    ch = (height - 8) / 2
  if (n === 3)
    return [
      { x: 12, y: 38, w: width, h: ch },
      { x: 12, y: 46 + ch, w: cw, h: ch },
      { x: 20 + cw, y: 46 + ch, w: cw, h: ch },
    ]
  return [0, 1, 2, 3].map((i) => ({
    x: 12 + (i % 2) * (cw + 8),
    y: 38 + Math.floor(i / 2) * (ch + 8),
    w: cw,
    h: ch,
  }))
}
