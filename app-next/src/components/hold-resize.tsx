/**
 * Settings' Resize, opened in place under the overlay pictures: the chosen look as the held key
 * draws it, at the size it has on screen, with rounded brackets round its corners to drag and how
 * see-through its card is. It stands over a wallpaper, so what shows through it can be seen.
 */
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"

import { HoldOverlayView } from "@/components/hold-overlay-view"
import { HoldWallpaper } from "@/components/hold-wallpaper"
import { StepSlider } from "@/components/step-slider"
import type { HoldLook } from "@/lib/desktop-dictation"
import { heldZoom, HOLD_CARD, MAX_TRANSPARENCY, zoomAfter, type HoldFrame } from "@/lib/hold-frame"
import { cn } from "@/lib/utils"

const PAGE_WIDTH = 640
const PAGE_HEIGHT = 240
const PAGE_INSET = 16
/** Room round the largest card for its corners' 44 px targets. */
const ROOM = 40
/** A corner's target, how far it reaches in over the card, and the gap to the bracket drawn in it. */
const TARGET = 44
const REACH = 10
const GAP = 6
/** Each look's own corner radius, which its brackets run round. */
const RADIUS: Record<HoldLook, number> = { dune: 26, compact: 24 }

/** The corners, as which way out of the card each points. The first is the one the keyboard holds. */
const CORNERS = [
  { side: 1, rise: 1, cursor: "cursor-nesw-resize" },
  { side: -1, rise: 1, cursor: "cursor-nwse-resize" },
  { side: 1, rise: -1, cursor: "cursor-nwse-resize" },
  { side: -1, rise: -1, cursor: "cursor-nesw-resize" },
] as const
type Corner = (typeof CORNERS)[number]

/** The middle of a quarter circle of radius `r`, top right, from its box's bottom left. */
function bracket(r: number) {
  const at = (degrees: number) => {
    const angle = (degrees * Math.PI) / 180
    return `${(r * Math.cos(angle)).toFixed(2)} ${(-r * Math.sin(angle)).toFixed(2)}`
  }
  return `M${at(75)} A${r} ${r} 0 0 1 ${at(15)}`
}

const STEP = 0.05
const TRANSPARENCY_STEP = 0.1

const WORDS = "This is how your words look while you talk.".split(" ")
const LEVELS = [
  2, 3, 5, 9, 14, 11, 6, 3, 4, 8, 13, 16, 12, 7, 4, 2, 2, 5, 10, 15, 17, 13, 8, 5, 3, 6, 11, 14, 10,
  6, 4, 7,
].map((level) => level / 20)

const percent = (part: number) => `${Math.round(part * 100)}%`

export function HoldResize({
  look,
  frame,
  onFrame,
}: {
  look: HoldLook
  frame: HoldFrame
  onFrame: (frame: HoldFrame) => void
}) {
  const stage = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState(1)
  const [startedAt] = useState(() => Date.now() - 7000)
  const [drag, setDrag] = useState<{
    x: number
    y: number
    corner: Corner
    from: number
    zoom: number
  }>()
  const [faded, setFaded] = useState<number | null>(null)

  // One point of the overlay is one pixel here, unless the largest card has no room.
  useLayoutEffect(() => {
    const el = stage.current
    if (!el) return
    const measure = () =>
      setFit(Math.min(1, (el.clientWidth || Infinity) / (HOLD_CARD.dune.width + 2 * ROOM)))
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])

  const zoom = drag?.zoom ?? frame.zoom
  const scale = zoom * fit
  const card = HOLD_CARD[look]
  const transparency = faded === null ? frame.transparency : faded * TRANSPARENCY_STEP

  const resize = (next: number) => {
    const rounded = Math.round(heldZoom(next) * 1000) / 1000
    if (rounded !== frame.zoom) onFrame({ ...frame, zoom: rounded })
  }
  const onDown = (corner: Corner) => (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault()
    e.currentTarget.focus()
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ x: e.clientX, y: e.clientY, corner, from: frame.zoom, zoom: frame.zoom })
  }
  const onMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (!drag) return
    const [dx, dy] = [(e.clientX - drag.x) / fit, (e.clientY - drag.y) / fit]
    // Out of the card is what grows it, whichever corner is held.
    const { side, rise } = drag.corner
    setDrag({ ...drag, zoom: zoomAfter(look, drag.from, side * dx, rise * dy) })
  }
  const onUp = () => {
    if (!drag) return
    resize(drag.zoom)
    setDrag(undefined)
  }
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const by =
      e.key === "ArrowRight" || e.key === "ArrowUp"
        ? STEP
        : e.key === "ArrowLeft" || e.key === "ArrowDown"
          ? -STEP
          : 0
    if (!by) return
    e.preventDefault()
    resize(frame.zoom + by)
  }

  return (
    <div data-slot="hold-resize" className="flex flex-col gap-3">
      <div
        ref={stage}
        className="relative overflow-hidden rounded-[20px] bg-muted select-none"
        style={{ height: HOLD_CARD.dune.height * fit + 2 * ROOM }}
      >
        <HoldWallpaper className="absolute inset-0 size-full" />
        <div
          aria-hidden
          data-hold-zoom={zoom}
          className="absolute left-1/2 origin-bottom"
          style={{
            width: PAGE_WIDTH,
            height: PAGE_HEIGHT,
            marginLeft: -PAGE_WIDTH / 2,
            bottom: ROOM - PAGE_INSET * scale,
            transform: `scale(${scale})`,
          }}
        >
          <HoldOverlayView
            look={look}
            phase="listening"
            words={WORDS}
            levels={LEVELS}
            startedAt={startedAt}
            still
            target={{ name: "Notes" }}
            transparency={transparency}
          />
        </div>
        {CORNERS.map((corner, index) => {
          const { side, rise, cursor } = corner
          const radius = RADIUS[look] * scale + GAP
          // The circle's middle, from the target's inner corner.
          const inner = REACH - RADIUS[look] * scale
          return (
            <button
              key={index}
              type="button"
              // One corner is enough for the keyboard and a screen reader; the pointer has all four.
              aria-label={index ? undefined : `Resize, ${percent(zoom)}`}
              aria-hidden={index ? true : undefined}
              tabIndex={index ? -1 : undefined}
              data-corner={`${rise > 0 ? "top" : "bottom"}-${side > 0 ? "right" : "left"}`}
              onPointerDown={onDown(corner)}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={() => setDrag(undefined)}
              onKeyDown={index ? undefined : onKey}
              className={cn(
                "group absolute touch-none rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                cursor,
              )}
              style={{
                width: TARGET,
                height: TARGET,
                left: `calc(50% + ${side * ((card.width * scale) / 2 - REACH + TARGET / 2) - TARGET / 2}px)`,
                bottom: ROOM + (rise > 0 ? card.height * scale - REACH : REACH - TARGET),
              }}
            >
              <svg
                aria-hidden
                className="pointer-events-none absolute inset-0 size-full overflow-visible"
                viewBox={`0 0 ${TARGET} ${TARGET}`}
                fill="none"
                strokeLinecap="round"
              >
                <g
                  transform={`translate(${TARGET / 2} ${TARGET / 2}) scale(${side} ${rise}) translate(${inner - TARGET / 2} ${TARGET / 2 - inner})`}
                >
                  {/* A rim in the background's colour keeps the bracket clear of any wallpaper. */}
                  <path d={bracket(radius)} strokeWidth={8} className="stroke-background" />
                  <path
                    d={bracket(radius)}
                    strokeWidth={4}
                    className="stroke-foreground transition-colors group-hover:stroke-primary group-active:stroke-primary motion-reduce:transition-none"
                  />
                </g>
              </svg>
            </button>
          )
        })}
      </div>
      <div className="flex flex-col gap-1">
        <StepSlider
          label="Transparency"
          step={Math.round(frame.transparency / TRANSPARENCY_STEP)}
          last={Math.round(MAX_TRANSPARENCY / TRANSPARENCY_STEP)}
          words={(step) => percent(step * TRANSPARENCY_STEP)}
          onHeld={setFaded}
          onStep={(step) => {
            const next = Math.round(step * TRANSPARENCY_STEP * 10) / 10
            if (next !== frame.transparency) onFrame({ ...frame, transparency: next })
          }}
        />
      </div>
    </div>
  )
}
