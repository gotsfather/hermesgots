import { useId, useState } from "react"
import { blockModels, widgetCells, widgetDimensions, type WidgetLayout } from "@/lib/widget-layout"
import type { CanvasDoc } from "@/lib/canvas-bridge"
import type { WidgetSize } from "@/lib/widget-sizes"
import type { CanvasMode } from "@/lib/canvas-document"

const colors = {
  blue: ["#2563eb", "#93c5fd"],
  teal: ["#0d9488", "#5eead4"],
  green: ["#16803f", "#86efac"],
  amber: ["#b45309", "#fcd34d"],
  rose: ["#be123c", "#fda4af"],
  violet: ["#7c3aed", "#c4b5fd"],
}
const fit = (s: string, w: number, f: number) => {
  const a = Array.from(s)
  const cap = Math.max(2, Math.floor(w / (f * 0.6)))
  return a.length > cap ? a.slice(0, cap - 1).join("") + "…" : s
}
export function LocalWidgetLayout({
  layout,
  documents,
  partial,
  size,
  mode,
  now,
}: {
  layout: WidgetLayout
  documents: CanvasDoc[]
  partial: boolean
  size: WidgetSize
  mode: CanvasMode
  now?: Date
}) {
  const [initialNow] = useState(() => new Date())
  const clip = useId()
  const [w, h] = widgetDimensions(size),
    dark = mode === "dark",
    accent = colors[layout.accent][dark ? 1 : 0]
  const ink = dark ? "#f1f5f9" : "#172033",
    muted = dark ? "#94a3b8" : "#64748b",
    surface = dark ? "#202735" : "#f0f3f8",
    bg = dark ? "#10151f" : "#fff"
  const models = blockModels(layout, documents, partial, now ?? initialNow),
    cells = widgetCells(size, models.length)
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      role="img"
      aria-label={`${layout.title}. ${models
        .slice(0, cells.length)
        .map(
          (b) =>
            `${b.label}: ${b.value ?? b.list?.join(", ") ?? (b.missing ? "Unavailable" : "Chart")}`,
        )
        .join(". ")}`}
      className="block size-full"
      fontFamily="system-ui, sans-serif"
    >
      <defs>
        {cells.map((c, i) => (
          <clipPath id={`${clip}-${i}`} key={i}>
            <rect x={c.x} y={c.y} width={c.w} height={c.h} rx={14} />
          </clipPath>
        ))}
      </defs>
      <rect width={w} height={h} fill={bg} />
      <circle cx={18} cy={20} r={4} fill={accent} />
      <text x={29} y={25} fontSize={15} fontWeight={650} fill={ink}>
        {fit(layout.title, w - 41, 15)}
      </text>
      {cells.map((c, i) => {
        const b = models[i],
          x = c.x + 12,
          y = c.y + 12,
          cw = c.w - 24,
          ch = c.h - 24,
          f = Math.min(32, Math.max(20, cw / 4))
        const points = b.points ?? []
        const low = Math.min(...points),
          high = Math.max(...points),
          plotH = Math.max(12, ch - 24)
        const path = points
          .map(
            (v, j) =>
              `${j ? "L" : "M"}${x + (j * cw) / Math.max(1, points.length - 1)} ${y + 19 + plotH - (high === low ? 0.5 : (v - low) / (high - low)) * plotH}`,
          )
          .join(" ")
        return (
          <g key={i} clipPath={`url(#${clip}-${i})`}>
            <rect x={c.x} y={c.y} width={c.w} height={c.h} rx={14} fill={surface} />
            <text x={x} y={y + 11} fontSize={11} fontWeight={600} fill={muted}>
              {fit(b.label, cw, 11)}
            </text>
            {b.missing && b.value === undefined ? (
              <text x={x} y={y + 38} fontSize={14} fill={muted}>
                Unavailable
              </text>
            ) : null}
            {(b.type === "metric" || b.type === "progress" || b.type === "text") && (
              <>
                <text
                  x={x}
                  y={y + (b.type === "text" ? 38 : 49)}
                  fontSize={b.type === "text" ? 16 : f}
                  fontWeight={650}
                  fill={ink}
                >
                  {fit(b.value ?? "—", cw, b.type === "text" ? 16 : f)}
                </text>
                {b.detail && (
                  <text x={x} y={y + 65} fontSize={11} fill={muted}>
                    {fit(b.detail, cw, 11)}
                  </text>
                )}
                {b.progress !== undefined && (
                  <>
                    <rect
                      x={x}
                      y={c.y + c.h - 17}
                      width={cw}
                      height={5}
                      rx={2.5}
                      fill={dark ? "#394455" : "#d5dde8"}
                    />
                    <rect
                      x={x}
                      y={c.y + c.h - 17}
                      width={cw * b.progress}
                      height={5}
                      rx={2.5}
                      fill={accent}
                    />
                  </>
                )}
              </>
            )}
            {b.type === "sparkline" &&
              !b.missing &&
              (points.length ? (
                <>
                  <path
                    d={path}
                    fill="none"
                    stroke={accent}
                    strokeWidth={2.4}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {points.length === 1 && (
                    <circle cx={x} cy={y + 19 + plotH / 2} r={3} fill={accent} />
                  )}
                </>
              ) : (
                <text x={x} y={y + 38} fontSize={13} fill={muted}>
                  No data yet
                </text>
              ))}
            {b.type === "list" &&
              !b.missing &&
              (b.list?.length ? (
                b.list.slice(0, Math.max(1, Math.floor((ch - 17) / 24))).map((line, j) => (
                  <g key={j}>
                    <circle cx={x + 3} cy={y + 29 + 24 * j} r={3} fill={accent} />
                    <text x={x + 12} y={y + 33 + 24 * j} fontSize={14} fill={ink}>
                      {fit(line, cw - 12, 14)}
                    </text>
                  </g>
                ))
              ) : (
                <text x={x} y={y + 38} fontSize={13} fill={muted}>
                  No items yet
                </text>
              ))}
          </g>
        )
      })}
    </svg>
  )
}
