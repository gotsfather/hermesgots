/**
 * A take's level and clock, as the composer's voice bar and the Mac app's compact overlay draw them.
 * Kept apart from the composer so the overlay's window loads neither.
 */
import { useEffect, useState } from "react"

import { elapsedClock } from "@/lib/clock"
import { BARS } from "@/chat-next/take"
import { cn } from "@/lib/utils"

const FLAT = Array<number>(BARS).fill(0)

/** How long a take has run, ticking four times a second. `className` sets another size. */
export function Elapsed({ since, className }: { since: number; className?: string }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [])
  return (
    <span
      className={cn(
        "w-10 shrink-0 text-right text-sm text-muted-foreground tabular-nums",
        className,
      )}
    >
      {elapsedClock(now - since)}
    </span>
  )
}

/**
 * A take's level as bars, newest last; flat before the mic answers. `bars` keeps only the newest
 * readings where there is no room for all `BARS`, and `scale` draws every bar larger.
 */
export function Meter({
  levels,
  bars = BARS,
  scale = 1,
}: {
  levels?: number[]
  bars?: number
  scale?: number
}) {
  return (levels ?? FLAT)
    .slice(-bars)
    .map((level, index) => (
      <span
        key={index}
        className="shrink-0 rounded-full bg-foreground transition-[height] duration-75"
        style={{ width: `${3 * scale}px`, height: `${(4 + level * 20) * scale}px` }}
      />
    ))
}
