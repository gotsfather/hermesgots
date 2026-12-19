import { useEffect, useState } from "react"

/** How often the age a chat row draws is read again. */
const TICK_MS = 60_000

/**
 * The moment a row is drawn at, read again every minute: an age under a message has to keep up with
 * a clock a chat stays open on, and a minute is as fine as those words get. Off where a row draws no
 * age at all, so no timer is armed for nothing.
 */
export function useNow(on = true) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!on) return
    const timer = setInterval(() => setNow(Date.now()), TICK_MS)
    return () => clearInterval(timer)
  }, [on])
  return now
}
