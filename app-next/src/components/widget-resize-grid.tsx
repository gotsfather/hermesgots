import { MoveDiagonal2Icon } from "lucide-react"
import {
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react"

import { cn } from "@/lib/utils"
import { nearestWidgetSize, WIDGET_SIZES, WIDGET_SPAN, type WidgetSize } from "@/lib/widget-sizes"

/** A launcher cell and the gap between two, so two cells are a 170 px tile and four are 356. */
const CELL = 77
const GAP = 16
const STEP = CELL + GAP
const SIDE = 4 * CELL + 3 * GAP
/** The grid's lines run down the middle of the gaps, so the frame stands half a gap outside. */
const O = GAP / 2
const BOX = SIDE + GAP

/** The smallest size that reaches a cell, counted from 1 at the top left. */
const reaching = (col: number, row: number): WidgetSize =>
  WIDGET_SIZES.find((s) => col <= WIDGET_SPAN[s][0] && row <= WIDGET_SPAN[s][1]) ?? "4x4"

const px = (cells: number) => cells * CELL + (cells - 1) * GAP
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

/**
 * A widget on a home screen's grid, drawn as lines between its cells, sized by dragging its corner: the frame follows the
 * finger and the widget snaps to the nearest size it comes in, drawn at that size as it goes. A
 * tap on a cell sizes it to the smallest size that reaches that cell, and the corner, drawn outside
 * the scaled grid so it stays 44 px, takes the arrow keys. Shown in the
 * widget sheet, which draws `children` for whatever size is under the finger.
 */
export function WidgetResizeGrid({
  size,
  made,
  onSize,
  children,
}: {
  size: WidgetSize
  /** The sizes the widget is made for; the others are drawn dashed. */
  made: readonly WidgetSize[]
  onSize: (size: WidgetSize) => void
  children: (size: WidgetSize) => ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const [drag, setDrag] = useState<{ w: number; h: number } | null>(null)

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const fit = () => setScale(Math.min(1, el.clientWidth / BOX))
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])

  const toCells = (w: number, h: number) => nearestWidgetSize((w + GAP) / STEP, (h + GAP) / STEP)
  const live = drag ? toCells(drag.w, drag.h) : size
  const [cols, rows] = WIDGET_SPAN[live]
  const missing = !made.includes(live)

  const pointAt = (e: PointerEvent) => {
    const r = e.currentTarget.parentElement!.parentElement!.getBoundingClientRect()
    return {
      w: clamp((e.clientX - r.left) / scale - O, CELL * 0.6, SIDE),
      h: clamp((e.clientY - r.top) / scale - O, CELL * 0.6, SIDE),
    }
  }
  const onDown = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault()
    e.currentTarget.focus()
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag(pointAt(e))
  }
  const onMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (drag) setDrag(pointAt(e))
  }
  const onUp = () => {
    if (!drag) return
    const next = toCells(drag.w, drag.h)
    setDrag(null)
    if (next !== size) onSize(next)
  }
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const [c, r] = WIDGET_SPAN[size]
    const to: Record<string, [number, number]> = {
      ArrowRight: [c + 2, r],
      ArrowLeft: [c - 2, r],
      ArrowDown: [c, r + 2],
      ArrowUp: [c, r - 2],
    }
    if (!to[e.key]) return
    e.preventDefault()
    const next = nearestWidgetSize(clamp(to[e.key][0], 2, 4), clamp(to[e.key][1], 2, 4))
    if (next !== size) onSize(next)
  }

  return (
    <div ref={box} className="w-full select-none">
      <div className="relative mx-auto" style={{ width: BOX * scale, height: BOX * scale }}>
        <div
          className="absolute top-0 left-0 origin-top-left"
          style={{ width: BOX, height: BOX, transform: `scale(${scale})` }}
        >
          <svg
            aria-hidden
            className="pointer-events-none absolute inset-0 text-border"
            width={BOX}
            height={BOX}
          >
            <rect
              x={0.5}
              y={0.5}
              width={BOX - 1}
              height={BOX - 1}
              rx={30}
              fill="none"
              stroke="currentColor"
            />
            {[1, 2, 3].map((i) => (
              <g key={i} stroke="currentColor">
                <line x1={i * STEP} x2={i * STEP} y1={0} y2={BOX} />
                <line y1={i * STEP} y2={i * STEP} x1={0} x2={BOX} />
              </g>
            ))}
          </svg>
          {drag && (
            <span
              aria-hidden
              className="pointer-events-none absolute top-0 left-0 rounded-[30px] bg-primary/10"
              style={{ width: px(cols) + GAP, height: px(rows) + GAP }}
            />
          )}
          {Array.from({ length: 16 }, (_, i) => {
            const c = i % 4,
              r = Math.floor(i / 4)
            return (
              <button
                key={i}
                type="button"
                tabIndex={-1}
                aria-hidden
                data-cell={`${c + 1}x${r + 1}`}
                onClick={() => {
                  const next = reaching(c + 1, r + 1)
                  if (next !== size) onSize(next)
                }}
                className="absolute"
                style={{
                  left: c * STEP,
                  top: r * STEP,
                  width: STEP,
                  height: STEP,
                }}
              />
            )
          })}
          <div
            data-widget-size={live}
            className={cn(
              "pointer-events-none absolute top-2 left-2 overflow-hidden rounded-[26px] transition-[width,height,opacity] duration-200 motion-reduce:transition-none",
              missing && "opacity-60",
            )}
            style={{ width: px(cols), height: px(rows) }}
          >
            {children(live)}
          </div>
          {missing && (
            <span
              aria-hidden
              className="pointer-events-none absolute top-2 left-2 rounded-[26px] border-2 border-dashed border-muted-foreground/60 transition-[width,height] duration-200 motion-reduce:transition-none"
              style={{ width: px(cols), height: px(rows) }}
            />
          )}
          {drag && (
            <span
              aria-hidden
              className="pointer-events-none absolute top-2 left-2 rounded-[26px] border-2 border-primary"
              style={{ width: drag.w, height: drag.h }}
            />
          )}
        </div>
        <span
          className="absolute"
          style={{
            left: (O + (drag?.w ?? px(cols)) - 8) * scale - 22,
            top: (O + (drag?.h ?? px(rows)) - 8) * scale - 22,
          }}
        >
          <button
            type="button"
            aria-label={`Resize, ${live.replace("x", "×")}`}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={() => setDrag(null)}
            onKeyDown={onKey}
            className="inline-flex size-11 cursor-nwse-resize touch-none items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md ring-4 ring-background"
          >
            <MoveDiagonal2Icon aria-hidden className="size-5" />
          </button>
        </span>
      </div>
    </div>
  )
}
