/**
 * Settings' Resize, opened in place under the overlay pictures: the chosen look as the held key
 * draws it, at the size it has on screen, with a corner to drag and how see-through its card is. The
 * card stands over a page of stand-in text, so what shows through it can be seen.
 */
import { MoveDiagonalIcon } from "lucide-react"
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"

import { HoldOverlayView } from "@/components/hold-overlay-view"
import { StepSlider } from "@/components/step-slider"
import type { HoldLook } from "@/lib/desktop-dictation"
import { heldZoom, HOLD_CARD, MAX_TRANSPARENCY, zoomAfter, type HoldFrame } from "@/lib/hold-frame"

const PAGE_WIDTH = 640
const PAGE_HEIGHT = 240
const PAGE_INSET = 16
/** Under the card, and round it for the corner's 44 px button. */
const FOOT = 16
const ROOM = 34
/** How far outside the card's corner its button's middle stands, so a small card isn't hidden. */
const OUT = 10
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
  const [drag, setDrag] = useState<{ x: number; y: number; from: number; zoom: number }>()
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
  const onDown = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault()
    e.currentTarget.focus()
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ x: e.clientX, y: e.clientY, from: frame.zoom, zoom: frame.zoom })
  }
  const onMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (!drag) return
    const [dx, dy] = [(e.clientX - drag.x) / fit, (e.clientY - drag.y) / fit]
    setDrag({ ...drag, zoom: zoomAfter(look, drag.from, dx, dy) })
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
        className="relative overflow-hidden rounded-[20px] bg-muted ring-1 ring-border select-none ring-inset"
        style={{ height: HOLD_CARD.dune.height * fit + FOOT + ROOM }}
      >
        <div aria-hidden className="absolute inset-x-5 top-5 flex flex-col gap-3">
          {[92, 78, 96, 64, 88, 72, 94, 58, 84, 90].map((width, index) => (
            <span
              key={index}
              className="h-2 shrink-0 rounded-full bg-foreground/25"
              style={{ width: `${width}%` }}
            />
          ))}
        </div>
        <div
          aria-hidden
          data-hold-zoom={zoom}
          className="absolute left-1/2 origin-bottom"
          style={{
            width: PAGE_WIDTH,
            height: PAGE_HEIGHT,
            marginLeft: -PAGE_WIDTH / 2,
            bottom: FOOT - PAGE_INSET * scale,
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
        <button
          type="button"
          aria-label={`Resize, ${percent(zoom)}`}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={() => setDrag(undefined)}
          onKeyDown={onKey}
          className="absolute inline-flex size-11 cursor-nesw-resize touch-none items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md ring-4 ring-background focus-visible:ring-ring focus-visible:outline-none"
          style={{
            left: `calc(50% + ${(card.width * scale) / 2 + OUT - 22}px)`,
            bottom: FOOT + card.height * scale + OUT - 22,
          }}
        >
          <MoveDiagonalIcon aria-hidden className="size-5" />
        </button>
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
