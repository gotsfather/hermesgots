import assert from "node:assert/strict"
import test from "node:test"
import { HostPicture } from "@/components/canvas-picture"
import {
  readWidgetSource,
  snapshotCopy,
  snapshotQuery,
  type WidgetSource,
} from "@/lib/widget-source"
import { find, mount, until } from "./component-kit"
import { db } from "@/lib/db"

const source = {
  id: "c1",
  version: 3,
  html: "<!doctype html><html lang=en><head></head><body></body></html>",
  foreign: false,
  docs_at: 1,
  partial: false,
  documents: [
    { collection: "log", id: "a", at: 1, doc: { minutes: 20 } },
    { collection: "log", id: "b", at: 2, doc: { minutes: 10 } },
  ],
  widget: {
    layout: {
      version: 1,
      title: "Habits",
      accent: "teal",
      blocks: [
        {
          type: "metric",
          label: "Minutes",
          value: { op: "sum", collection: "log", field: "minutes" },
        },
      ],
    },
  },
}
const host = { baseUrl: "https://local-widget-cache.invalid/v1", apiKey: "owner" }
const props = {
  host,
  id: "c1",
  size: "4x2" as const,
  mode: "light" as const,
  stamp: "a",
  title: "Habits",
}

test("layout widgets persist a credential-scoped snapshot and paint saved data without the PNG route", async () => {
  const real = globalThis.fetch
  let png = 0,
    reads = 0,
    online = true
  globalThis.fetch = (async (input) => {
    const path = String(input)
    if (path.endsWith("/info"))
      return new Response(JSON.stringify({ features: ["canvas_widget_local"] }))
    if (path.includes("/widget/render")) {
      png++
      return new Response(null, { status: 503 })
    }
    if (path.includes("/widget/source")) {
      reads++
      if (!online) throw new TypeError("Offline")
      return new Response(JSON.stringify({ widget: source }))
    }
    return new Response(null, { status: 404 })
  }) as typeof fetch
  try {
    await mount(<HostPicture {...props} />, async () => {
      await until(() => Boolean(find("[data-local-widget] svg")), "local widget")
      assert.match(find("[data-local-widget]")?.textContent ?? "", /Minutes30/)
    })
    online = false
    await mount(<HostPicture {...props} stamp="b" />, async () => {
      await until(
        () => Boolean(find("[data-local-widget]")?.textContent?.includes("Saved data")),
        "persisted source used offline",
      )
      assert.match(find("[data-local-widget]")?.textContent ?? "", /Minutes30/)
      assert.equal(png, 0)
      assert.ok(reads > 0)
    })
    await assert.rejects(readWidgetSource({ ...host, apiKey: "different-user" }, "c1"))
  } finally {
    globalThis.fetch = real
    await db.hostAnswers.clear()
  }
})

test("the bounded local legacy data adapter refuses partial counts and handles complete queries", async () => {
  const s: WidgetSource = {
    id: "c1",
    version: 1,
    docsAt: 1,
    html: source.html,
    foreign: false,
    documents: source.documents,
    partial: false,
  }
  const copy = snapshotCopy(s)
  assert.equal(await copy.count("log"), 2)
  const query = {
    method: "query" as const,
    call: 1,
    collection: "log",
    where: [{ field: "minutes", op: "gt" as const, value: 10 }],
    order: { field: "minutes", dir: "desc" as const },
    limit: 10,
    offset: 0,
  }
  assert.deepEqual(await snapshotQuery(s, query), { documents: [source.documents[0]], total: 1 })
  await assert.rejects(snapshotCopy({ ...s, partial: true }).count("log"), /incomplete/)
  await assert.rejects(snapshotQuery({ ...s, partial: true }, query), /incomplete/)
})

test("a traditional host without a source endpoint is still supported by the PNG renderer", async () => {
  const real = globalThis.fetch
  let raster = 0,
    reads = 0,
    infoReads = 0
  globalThis.fetch = (async (input) => {
    if (String(input).endsWith("/info")) {
      infoReads++
      return new Response(JSON.stringify({ features: ["canvas_widgets"] }))
    }
    if (String(input).includes("/widget/source")) {
      reads++
      return new Response(null, { status: 404 })
    }
    if (String(input).includes("/widget/render")) {
      raster++
      return new Response(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), {
        headers: { "Content-Type": "image/png" },
      })
    }
    return new Response(null, { status: 404 })
  }) as typeof fetch
  try {
    await mount(
      <HostPicture
        {...props}
        host={{ baseUrl: "https://traditional-widget.invalid/v1", apiKey: "owner" }}
      />,
      async () => {
        await until(() => Boolean(find('img[alt="Habits"]')), "fallback image")
        assert.equal(raster, 1)
        assert.equal(reads, 0)
        assert.equal(infoReads, 1)
      },
    )
  } finally {
    globalThis.fetch = real
    await db.hostAnswers.clear()
    await db.mediaCache.clear()
  }
})
