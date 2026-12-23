import assert from "node:assert/strict"
import test from "node:test"
import {
  blockModels,
  widgetLayoutOf,
  widgetCells,
  widgetDimensions,
  dateKey,
} from "../src/lib/widget-layout.ts"
const docs = [
  { collection: "log", id: "a", at: 1, doc: { name: "Walk", minutes: 20, date: "2026-12-23" } },
  { collection: "log", id: "b", at: 2, doc: { name: "Read", minutes: 10, date: "2026-12-23" } },
  { collection: "log", id: "c", at: 3, doc: { name: "Rest", minutes: 5, date: "2026-12-22" } },
]
const raw = {
  version: 1,
  title: "Habits",
  accent: "teal",
  blocks: [
    {
      type: "progress",
      label: "Today",
      value: { op: "count", collection: "log", where: { field: "date", today: true } },
      total: 4,
    },
    {
      type: "metric",
      label: "Minutes",
      value: { op: "sum", collection: "log", field: "minutes" },
      suffix: "min",
    },
    { type: "list", label: "Latest", collection: "log", field: "name", limit: 2 },
    { type: "sparkline", label: "Trend", collection: "log", field: "minutes", limit: 3 },
  ],
}
test("layout bindings are computed only from real documents, using local date and write order", () => {
  const layout = widgetLayoutOf(raw)
  assert.ok(layout)
  const now = new Date(2026, 11, 23, 12)
  assert.equal(dateKey(now), "2026-12-23")
  const blocks = blockModels(layout, docs, false, now)
  assert.deepEqual(blocks[0], {
    type: "progress",
    label: "Today",
    value: "2",
    detail: "of 4",
    progress: 0.5,
  })
  assert.equal(blocks[1].value, "35")
  assert.deepEqual(blocks[2].list, ["Rest", "Read"])
  assert.deepEqual(blocks[3].points, [20, 10, 5])
  assert.equal(blockModels(layout, docs, false, new Date(2026, 11, 24, 12))[0].value, "0")
})
test("partial snapshots never produce counts or aggregates, and invalid schema falls back", () => {
  const layout = widgetLayoutOf(raw)
  assert.ok(layout)
  assert.ok(blockModels(layout, docs, true).every((b) => b.missing))
  assert.equal(widgetLayoutOf({ ...raw, version: 2 }), undefined)
  assert.equal(widgetLayoutOf({ ...raw, blocks: [{ type: "script", label: "bad" }] }), undefined)
  assert.equal(
    widgetLayoutOf({
      ...raw,
      blocks: [{ type: "metric", label: "bad", value: { op: "tool", collection: "log" } }],
    }),
    undefined,
  )
  assert.equal(
    widgetLayoutOf({
      ...raw,
      blocks: [{ type: "progress", label: "bad", value: 1, total: Infinity }],
    }),
    undefined,
  )
})
test("all widget sizes place the priority cells within the same exact viewport", () => {
  for (const [size, count] of [
    ["2x2", 1],
    ["4x2", 2],
    ["4x4", 4],
  ]) {
    const [w, h] = widgetDimensions(size)
    const cells = widgetCells(size, 4)
    assert.equal(cells.length, count)
    for (const c of cells) assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= w && c.y + c.h <= h)
  }
})

test("widget text boundaries count UTF-16 code units, including emoji", () => {
  const layout = {
    version: 1,
    title: "😀".repeat(32),
    accent: "teal",
    blocks: [
      { type: "metric", label: "😀".repeat(24), suffix: "😀".repeat(6), value: "😀".repeat(80) },
      { type: "list", label: "Names", collection: "😀".repeat(64), field: "name", limit: 2 },
    ],
  }
  assert.ok(widgetLayoutOf(layout))
  for (const [block, key] of [
    [null, "title"],
    [0, "label"],
    [0, "suffix"],
    [0, "value"],
    [1, "collection"],
  ]) {
    const bad = structuredClone(layout)
    const target = block === null ? bad : bad.blocks[block]
    target[key] += "😀"
    assert.equal(widgetLayoutOf(bad), undefined, key)
  }
})
