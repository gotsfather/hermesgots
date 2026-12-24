/**
 * The dock at a hub's foot. Over a list, where the dock is the place's box (`StartBox`), the box
 * slides down out of sight as the reader scrolls down and comes back on a little scroll up
 * (`foot-scroll.ts`); a selection bar, a docked card and a chat's composer always stand.
 */
import { useEffect, useRef, useState, type ReactNode } from "react"

import { FOOT_SHOWN, footOnScroll } from "@/lib/foot-scroll"
import { cn } from "@/lib/utils"

const BOX = "[data-start-box]"

export function HidingDock({
  scroller,
  off,
  className,
  children,
}: {
  /** The page that scrolls under the dock; any scroll box inside it counts too. */
  scroller: HTMLElement | null
  /** Keeps the dock standing, as a desktop does. */
  off?: boolean
  className?: string
  children: ReactNode
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const [hasBox, setHasBox] = useState(false)
  // Kept against the page it was scrolled on, so another page starts with the box in sight.
  const [hiddenOn, setHiddenOn] = useState<HTMLElement | null>(null)
  const setHidden = (hide: boolean, on: HTMLElement | null = null) => setHiddenOn(hide ? on : null)
  const scroll = useRef(FOOT_SHOWN)
  const at = useRef<EventTarget | null>(null)

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const check = (records?: MutationRecord[]) => {
      const box = Boolean(el.querySelector(BOX))
      setHasBox(box)
      // A box that has just come, such as another place's, comes into sight.
      const fresh = records?.some((r) =>
        [...r.addedNodes].some(
          (n) => n instanceof Element && (n.matches(BOX) || n.querySelector(BOX)),
        ),
      )
      if (!box || fresh) setHidden(false)
    }
    check()
    if (typeof MutationObserver === "undefined") return
    const watch = new MutationObserver(check)
    watch.observe(el, { childList: true, subtree: true })
    return () => watch.disconnect()
  }, [])

  const on = hasBox && !off && Boolean(scroller)
  useEffect(() => {
    scroll.current = FOOT_SHOWN
    at.current = null
    if (!on || !scroller) return
    const moved = (event: Event) => {
      const box = event.target
      if (!(box instanceof HTMLElement)) return
      if (box !== at.current) {
        // Another scroll box inside the page takes over from where it stands.
        at.current = box
        scroll.current = { ...scroll.current, last: box.scrollTop, turn: box.scrollTop }
        return
      }
      const next = footOnScroll(scroll.current, box.scrollTop, box.scrollHeight - box.clientHeight)
      scroll.current = next
      // The box the reader is in, or a menu open over it, stays where it is.
      const held = wrap.current?.contains(document.activeElement)
      setHidden(next.hidden && !held, scroller)
    }
    scroller.addEventListener("scroll", moved, { capture: true, passive: true })
    return () => scroller.removeEventListener("scroll", moved, { capture: true })
  }, [on, scroller])

  const gone = on && hiddenOn !== null && hiddenOn === scroller
  return (
    <div
      ref={wrap}
      data-foot-hidden={gone || undefined}
      // Tabbing into the box brings it back.
      onFocus={() => setHidden(false)}
      className={cn(className, on && "[clip-path:inset(-100vh_-100vw_0_-100vw)]")}
    >
      <div
        className={cn(
          "transition-[translate,opacity] motion-reduce:transition-none",
          gone
            ? "pointer-events-none translate-y-[calc(100%+1rem)] opacity-0 duration-(--dur-short3) ease-(--ease-emphasized-accelerate)"
            : "duration-(--dur-short4) ease-(--ease-emphasized-decelerate)",
        )}
      >
        {children}
      </div>
    </div>
  )
}
