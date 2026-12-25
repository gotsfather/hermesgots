/**
 * Settings' Resize, opened in place under the overlay pictures: the chosen look as the held key
 * draws it, at the size it has on screen, with rounded brackets round its corners to drag and how
 * see-through its card is. It stands over a wallpaper, so what shows through it can be seen.
 */
import { useLayoutEffect, useRef, useState } from "react"

import { HoldOverlayView } from "@/components/hold-overlay-view"
import { HoldWallpaper } from "@/components/hold-wallpaper"
import { ResizeCorners } from "@/components/resize-corners"
import { StepSlider } from "@/components/step-slider"
import type { HoldLook } from "@/lib/desktop-dictation"
import {
  heldZoom,
  HOLD_CARD,
  MAX_TRANSPARENCY,
  stageFit,
  zoomAfter,
  type HoldFrame,
} from "@/lib/hold-frame"

const PAGE_WIDTH = 640
const PAGE_HEIGHT = 240
const PAGE_INSET = 16
/** Room round the largest card for its corners' 44 px targets. */
const ROOM = 40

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
  const [held, setHeld] = useState<number>()
  const [faded, setFaded] = useState<number | null>(null)

  // One point of the overlay is one pixel here, unless the largest card has no room.
  useLayoutEffect(() => {
    const el = stage.current
    if (!el) return
    const measure = () => setFit(stageFit(el.clientWidth, ROOM))
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])

  const zoom = held ?? frame.zoom
  const scale = zoom * fit
  const card = HOLD_CARD[look]
  const transparency = faded === null ? frame.transparency : faded * TRANSPARENCY_STEP

  const resize = (next: number) => {
    const rounded = Math.round(heldZoom(next) * 1000) / 1000
    if (rounded !== frame.zoom) onFrame({ ...frame, zoom: rounded })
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
        <ResizeCorners
          card={card}
          zoom={zoom}
          fit={fit}
          bottom={ROOM}
          label={`Resize, ${percent(zoom)}`}
          grow={(from, dx, dy) => zoomAfter(look, from, dx, dy)}
          bound={heldZoom}
          onHeld={setHeld}
          onZoom={resize}
        />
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
