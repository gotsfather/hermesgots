import { useState, type KeyboardEvent, type PointerEvent } from "react"

import { REFRESH, refreshWords } from "./canvas-data"

const clampStep = (i: number) => Math.min(REFRESH.length - 1, Math.max(0, i))

/** Where a pace sits on the stepper: its own step, or the nearest one for a pace the host set. */
function stepOf(minutes: number) {
  const at = REFRESH.findIndex((r) => r.minutes === minutes)
  if (at >= 0) return at
  if (minutes <= 0) return REFRESH.length - 1
  let best = 0
  REFRESH.forEach((r, i) => {
    if (r.minutes > 0 && Math.abs(r.minutes - minutes) < Math.abs(REFRESH[best].minutes - minutes))
      best = i
  })
  return best
}

/**
 * How often a widget is drawn, as a stepped slider from every 15 minutes at one end to by hand at
 * the other. The thumb follows the finger from step to step and the pace is saved when it lets go.
 */
export function RefreshStepper({
  minutes,
  onChange,
}: {
  minutes: number
  onChange: (minutes: number) => void
}) {
  const [held, setHeld] = useState<number | null>(null)
  const step = held ?? stepOf(minutes)
  const last = REFRESH.length - 1
  const shown = held === null ? minutes : REFRESH[held].minutes
  const words = refreshWords(shown).replace(/^./, (c) => c.toUpperCase())
  const pct = (step / last) * 100

  const stepAt = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return clampStep(Math.round(((e.clientX - r.left) / r.width) * last))
  }
  const commit = (i: number) => {
    if (REFRESH[i].minutes !== minutes) onChange(REFRESH[i].minutes)
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const to =
      e.key === "ArrowRight" || e.key === "ArrowUp"
        ? step + 1
        : e.key === "ArrowLeft" || e.key === "ArrowDown"
          ? step - 1
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? last
              : null
    if (to === null) return
    e.preventDefault()
    commit(clampStep(to))
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium">Refresh</span>
        <span className="text-sm font-medium text-primary">{words}</span>
      </div>
      <div
        role="slider"
        tabIndex={0}
        aria-label="Refresh"
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={step}
        aria-valuetext={words}
        onKeyDown={onKey}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          setHeld(stepAt(e))
        }}
        onPointerMove={(e) => {
          if (held !== null) setHeld(stepAt(e))
        }}
        onPointerUp={() => {
          if (held === null) return
          commit(held)
          setHeld(null)
        }}
        onPointerCancel={() => setHeld(null)}
        className="relative mx-3 h-11 cursor-pointer touch-none outline-none select-none [&:focus-visible>[data-thumb]]:ring-ring"
      >
        <span className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-muted" />
        <span
          className="absolute top-1/2 left-0 h-1.5 -translate-y-1/2 rounded-full bg-primary"
          style={{ width: `${pct}%` }}
        />
        {REFRESH.map((r, i) => (
          <span
            key={r.minutes}
            aria-hidden
            className={
              "absolute top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full " +
              (i <= step ? "bg-primary-foreground/70" : "bg-muted-foreground/50")
            }
            style={{ left: `${(i / last) * 100}%` }}
          />
        ))}
        <span
          data-thumb
          aria-hidden
          className="absolute top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary shadow-md ring-4 ring-background transition-[left] duration-150 motion-reduce:transition-none"
          style={{ left: `${pct}%` }}
        />
      </div>
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{REFRESH[0].name}</span>
        <span>{REFRESH[last].name}</span>
      </div>
    </div>
  )
}
