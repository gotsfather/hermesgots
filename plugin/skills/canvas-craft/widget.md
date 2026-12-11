# Home-screen widget view

Any canvas may carry an optional **widget view** alongside its full page. The host renders it in
headless Chromium at 2x scale into a cached PNG that Android's home screen displays; tapping the
widget opens the full canvas.

## Tools

- `canvas_widget_write(html, sizes?, default_size?, refresh_minutes?)` — writes the widget document
  (under 128 KB, complete HTML document under the same sandbox rules as the main page).
- `canvas_widget_edit(edits, sizes?, default_size?, refresh_minutes?)` — find-and-replace on the
  widget document.
- `canvas_widget_read()` — reads the current widget draft (or live widget).
- `canvas_widget_remove()` — removes the widget view from the next published version while keeping
  the main page.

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
