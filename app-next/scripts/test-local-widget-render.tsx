import assert from "node:assert/strict"
import test from "node:test"
import { BRIDGE_MESSAGE } from "@/lib/canvas-bridge"
import { HostPicture } from "@/components/canvas-picture"
import { snapshotCopy, snapshotQuery, type WidgetSource } from "@/lib/widget-snapshot"
import { readWidgetSource } from "@/lib/widget-source"
import { find, mount, until } from "./component-kit"
import { db } from "@/lib/db"
import { saveSettings } from "@/lib/device-settings"
import { headFirst, widgetBridge } from "@/lib/widget-page"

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
    whole: true,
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

test("with Draw on this device on, no widget ever asks its host for a picture", async () => {
  const real = globalThis.fetch
  const asked: string[] = []
  let features = ["canvas_widget_local"]
  let widget: object | undefined
  globalThis.fetch = (async (input) => {
    const path = String(input)
    asked.push(path)
    if (path.endsWith("/info")) return new Response(JSON.stringify({ features }))
    if (path.includes("/widget/source") && widget)
      return new Response(JSON.stringify({ widget: { ...widget, whole: path.includes("whole") } }))
    return new Response(null, { status: 503 })
  }) as typeof fetch
  await saveSettings({ developer: true, phoneWidgets: true })
  const at = (name: string) => ({
    ...props,
    host: { baseUrl: `https://${name}.invalid/v1`, apiKey: "owner" },
  })
  const failed = () => document.body.textContent?.includes("Couldn’t draw Habits") === true
  try {
    // A layout widget is drawn from its own HTML, over documents with every field.
    widget = source
    await mount(<HostPicture {...at("phone-layout")} />, async () => {
      await until(() => Boolean(find("[data-local-widget] iframe")), "its own HTML")
      assert.equal(find("[data-local-widget] svg"), null)
      assert.ok(asked.some((path) => path.endsWith("/widget/source?data=whole")))
    })
    // Markup the host's picture used to be kept for is drawn here too.
    widget = { ...source, html: `<!-- made by hand -->${source.html}` }
    await mount(<HostPicture {...at("phone-markup")} />, async () => {
      await until(
        () => Boolean(find<HTMLIFrameElement>("[data-local-widget] iframe")?.srcdoc),
        "unusual markup",
      )
    })
    widget = undefined
    await mount(<HostPicture {...at("phone-refused")} />, async () => {
      await until(failed, "a source that can't be read says so")
    })
    features = ["canvas_widgets"]
    await mount(<HostPicture {...at("phone-old-plugin")} />, async () => {
      await until(failed, "an old plugin says so")
    })
    assert.deepEqual(
      asked.filter((path) => /widget\/(render|refresh)/.test(path)),
      [],
    )
  } finally {
    globalThis.fetch = real
    await saveSettings({ developer: false, phoneWidgets: false })
    await db.hostAnswers.clear()
  }
})

test("a widget's page starts at its head, with nothing the page wrote ahead of it", () => {
  assert.equal(
    headFirst(
      `<script>early()</script><!doctype html><html lang="en" onload="x()" class='a b'><head data-x><title>t</title></head><body>b</body></html>`,
    ),
    `<!doctype html><html lang="en" class='a b'><head><title>t</title></head><body>b</body></html>`,
  )
  assert.equal(headFirst("<p>no head</p>"), undefined)
})

test("a call the drawing can't answer is told to a caller with another picture", async () => {
  const frame = { postMessage: () => undefined } as unknown as Window
  let unanswered = 0
  const hear = widgetBridge({
    source: { ...source, docsAt: 1, whole: true, layout: undefined },
    frame: () => frame,
    // No `ask`: the source is a saved one, so the host can't be read.
    tool: async () => undefined,
    unanswered: () => void unanswered++,
  })
  const say = (call: object) =>
    hear({ source: frame, data: { type: BRIDGE_MESSAGE, ...call } } as unknown as MessageEvent)
  say({ call: 1, method: "count", collection: "log" })
  await new Promise((done) => setTimeout(done, 0))
  assert.equal(unanswered, 0, "its own data is answered from the copy")
  say({ call: 2, method: "read", shape: "usage" })
  say({ call: 3, method: "tool", tool: "data.put" })
  await until(() => unanswered === 2, "the host read and the reserved tool")
})
