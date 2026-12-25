/**
 * The resize handles every resizable box in the app wears, as Mac dictation's overlay first did:
 * a rounded bracket round each of its four corners, following the box's own curve a few pixels out,
 * a foreground stroke on a rim in the background's colour so it reads over anything, the held one
 * in the accent colour. Each sits over a 44 px target; the first is the one the keyboard and a
 * screen reader hold. Drawn inside the box's own positioned element, whatever its scale.
 */
import type { KeyboardEvent, PointerEvent } from "react"

import { cn } from "@/lib/utils"

/** Which way out of the box each corner points, in screen directions; the first is the keyboard's. */
// oxlint-disable-next-line react/only-export-components
export const CORNERS = [
  { side: 1, rise: -1, cursor: "cursor-nwse-resize" },
  { side: -1, rise: -1, cursor: "cursor-nesw-resize" },
  { side: 1, rise: 1, cursor: "cursor-nesw-resize" },
  { side: -1, rise: 1, cursor: "cursor-nwse-resize" },
] as const
export type Corner = (typeof CORNERS)[number]

/** A corner's target, and the gap between the box's edge and the bracket drawn round it. */
const TARGET = 44
const GAP = 6

/** The middle of a quarter circle of radius `r`, top right, from its centre. */
function bracket(r: number) {
  const at = (degrees: number) => {
    const angle = (degrees * Math.PI) / 180
    return `${(r * Math.cos(angle)).toFixed(2)} ${(-r * Math.sin(angle)).toFixed(2)}`
  }
  return `M${at(75)} A${r} ${r} 0 0 1 ${at(15)}`
}

/** A haptic tick as a resize crosses into a new size, where the device has one. */
// oxlint-disable-next-line react/only-export-components
export const tick = () => navigator.vibrate?.(8)

export function CornerBrackets({
  radius,
  label,
  held,
  onDown,
  onClick,
  onKey,
}: {
  /** The box's corner radius on screen, which the brackets follow. */
  radius: number
  /** The first corner's name for a screen reader. */
  label: string
  /** The corner being dragged. */
  held?: Corner
  onDown: (corner: Corner, e: PointerEvent<HTMLButtonElement>) => void
  onClick?: () => void
  onKey?: (e: KeyboardEvent<HTMLButtonElement>) => void
}) {
  const r = radius + GAP
  return (
    <span data-resize data-resizing={held ? "" : undefined} className="contents">
      {CORNERS.map((corner, index) => {
        const { side, rise, cursor } = corner
        // Each corner's curve has its middle `radius` in from both edges; the bracket rides round it.
        const anchor = {
          [side > 0 ? "right" : "left"]: radius,
          [rise > 0 ? "bottom" : "top"]: radius,
        }
        return (
          <span
            key={index}
            aria-hidden={index ? true : undefined}
            className="absolute z-10 size-0"
            style={anchor}
          >
            <svg
              aria-hidden
              className="pointer-events-none absolute overflow-visible"
              style={{ left: -TARGET, top: -TARGET }}
              width={2 * TARGET}
              height={2 * TARGET}
              viewBox={`${-TARGET} ${-TARGET} ${2 * TARGET} ${2 * TARGET}`}
              fill="none"
              strokeLinecap="round"
            >
              <g transform={`scale(${side} ${-rise})`}>
                <path d={bracket(r)} strokeWidth={8} className="stroke-background" />
                <path
                  d={bracket(r)}
                  strokeWidth={4}
                  className={cn(
                    "stroke-foreground transition-colors motion-reduce:transition-none",
                    held === corner && "stroke-primary",
                  )}
                />
              </g>
            </svg>
            <button
              type="button"
              aria-label={index ? undefined : label}
              tabIndex={index ? -1 : undefined}
              data-corner={`${rise > 0 ? "bottom" : "top"}-${side > 0 ? "right" : "left"}`}
              onPointerDown={(e) => onDown(corner, e)}
              onClick={onClick}
              onKeyDown={index ? undefined : onKey}
              className={cn(
                "pointer-events-auto absolute touch-none rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring",
                cursor,
              )}
              style={{
                width: TARGET,
                height: TARGET,
                left: side * r * Math.SQRT1_2 - TARGET / 2,
                top: rise * r * Math.SQRT1_2 - TARGET / 2,
              }}
            />
          </span>
        )
      })}
    </span>
  )
}
