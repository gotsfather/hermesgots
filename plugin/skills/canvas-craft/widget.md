# Home-screen widget view

Any canvas may carry an optional **widget view** alongside its full page. Prefer the local layout
format below: the app and Android launcher draw it on the device, refreshing its canvas-owned data
without needing Chromium on Hermes. Keep the HTML equivalent for older Gots clients and for richer
legacy designs. Tapping the widget opens the full canvas.

## Tools

- `canvas_widget_write(html, sizes?, default_size?, refresh_minutes?, layout?)` — writes the widget document
  (under 128 KB, complete HTML document under the same sandbox rules as the main page).
- `canvas_widget_edit(edits, sizes?, default_size?, refresh_minutes?, layout?)` — find-and-replace on the
  widget document.
- `canvas_widget_read()` — reads the current widget draft (or live widget).
- `canvas_widget_remove()` — removes the widget view from the next published version while keeping
  the main page.

## Preferred: local layout version 1

Supply a `layout` with the equivalent HTML when writing or editing a widget. The layout is a tiny,
validated display grammar; it contains no JavaScript, URLs, markup, tool calls or remote resources.
Use a short title, one accent (`blue`, `teal`, `green`, `amber`, `rose`, `violet`) and one to four
blocks in priority order (2×2 shows the first, 4×2 the first two, 4×4 up to four). Example:

```json
{
  "version": 1,
  "title": "Habits",
  "accent": "teal",
  "blocks": [
    {"type":"progress","label":"Today","value":{"op":"count","collection":"checkins","where":{"field":"date","today":true}},"total":4},
    {"type":"metric","label":"All check-ins","value":{"op":"count","collection":"checkins"}},
    {"type":"list","label":"Recent habits","collection":"checkins","field":"habit","limit":4},
    {"type":"sparkline","label":"Minutes","collection":"checkins","field":"minutes","limit":12}
  ]
}
```

Text limits count UTF-16 code units consistently across the host, web and Android.

- `metric`: `label`, `value` (literal text/number/boolean or binding), optional `suffix`.
- `progress`: `label`, numeric `value` and `total` (literal or binding); ratio capped at 100%.
- `text`: `label`, `value` (literal or binding).
- `sparkline`: `label`, `collection`, numeric `field`, optional `where`, `limit` (1–24). Newest
  documents by write time, plotted oldest to newest; write-time order is **not** an event-date sort.
- `list`: `label`, `collection`, scalar `field`, optional `where`, `limit` (1–5); newest first.
- A value binding is `{op, collection, field?, where?}`: `count` counts documents; `sum` and
  `average` take genuine numerical fields; `latest` reads the most recently written document's
  field. `where` is `{field, equals}` for literal equality or `{field, today:true}` for a field
  containing the device's local `YYYY-MM-DD`. Missing or partial data shows as unavailable, not zero.

Use the canvas's **actual** collection and field names, never placeholder values. Only the canvas's
own saved documents are available offline. Widgets depending on host reads or MCP tools can keep
HTML-only and the original host PNG background renderer. No new local model is required. If a widget
is edited, submit the complete updated layout with the HTML; omitting it reverts to HTML-only so a
stale declarative layout cannot contradict the edited HTML. All versions, restores, exports and
Gallery installs retain the layout with the widget's version.

## Glanceable surface rules

- **Zero scroll, zero inputs, zero hover.** A home-screen widget is a rendered snapshot: fit cleanly
  inside the viewport (`height: 100vh; overflow: hidden`), never show scrollbars, text fields,
  forms or hover-only states.
- **One focal metric or compact summary.** Lead with the number, status or chart the reader checks
  at a glance; keep secondary context muted and crisp.
- **Follow the theme tokens.** Use `--background`, `--foreground`, `--card`, `--muted-foreground`,
  `--primary`, `--border`, etc. The host renders both light and dark modes.

## Viewports and responsive sizing

The host stamps `data-widget-size` (`"2x2"`, `"4x2"`, or `"4x4"`) on `<html>` before scripts run:

| Size | CSS viewport | Rendered PNG (2x) | Typical layout |
| --- | --- | --- | --- |
| `2x2` | 170 x 170 | 340 x 340 | Single KPI, ring, or compact status |
| `4x2` | 356 x 170 | 712 x 340 | Wide card: headline metric + sparkline or 2-3 rows |
| `4x4` | 356 x 356 | 712 x 712 | Richer breakdown: chart, mini schedule, or checklist |

Adapt density with CSS (`html[data-widget-size="2x2"] ...`) or `document.documentElement.dataset.widgetSize`.

## Live data and `widgetReady()`

During a host render, the widget may read:

- `window.canvas.data.list`, `get`, `page`, `count`, `partial`, and `query` (read-only; `put` and
  `remove` are refused).
- `window.canvas.read("usage" | "routines" | "projects" | "sessions", args)` (respecting foreign
  canvas grants).
- `window.canvas.tool.call("<server>.<tool>", args)` for tools already declared on the canvas and
  granted by the user (ungranted tools reject without prompting — render a clean fallback).

When your widget fetches async data or draws a chart, call `window.canvas.widgetReady()` once the
DOM is painted so the host captures immediately instead of waiting for the idle fallback (10s
ceiling).
