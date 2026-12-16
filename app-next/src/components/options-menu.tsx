/**
 * The … menu: what a screen, a thread or a page can do to the thing it shows. One shape everywhere:
 * below a desktop (a phone, or a tablet on its rail) it rises from the bottom edge as a sheet, centred
 * at the sheet's measure on a wide screen; on a desktop it drops from its … button, right-aligned
 * under it. Its rows are `SheetRow`s, which take the `menuitem` role inside it.
 */
import { EllipsisIcon } from "lucide-react"
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react"

import { useClosing } from "@/lib/motion"
import { cn } from "@/lib/utils"
import { useDevice } from "./responsive"
import { InMenu } from "./menu-context"
import { BottomSheet } from "./sheets"

interface OptionsMenuProps {
  /** The menu's name, as its … button's label says it: "Project options". */
  label: string
  /** What the rows act on, over them in the sheet. The dropdown stands beside the page that says it. */
  title?: string
  /** The … button, which the dropdown hangs from and focus goes back to. */
  anchor?: RefObject<HTMLElement | null>
  onClose: () => void
  children: ReactNode
}

export function OptionsMenu(props: OptionsMenuProps) {
  // Its button says the menu is open while it is, so a screen reader hears it from every caller.
  const { anchor } = props
  useEffect(() => {
    const button = anchor?.current
    if (!button || button.hasAttribute("aria-expanded")) return
    button.setAttribute("aria-expanded", "true")
    return () => button.removeAttribute("aria-expanded")
  }, [anchor])
  return useDevice() === "desktop" ? <Dropdown {...props} /> : <MenuSheet {...props} />
}

/** The … button a page's header ends with, handing itself over as the menu's anchor. */
export function MoreButton({
  label,
  open,
  onOpen,
}: {
  label: string
  /** Whether its menu is open, for a screen reader. */
  open?: boolean
  onOpen: (button: HTMLElement) => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-haspopup="menu"
      aria-expanded={open}
      onClick={(e) => onOpen(e.currentTarget)}
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-muted hover:bg-accent"
    >
      <EllipsisIcon aria-hidden className="size-5" />
    </button>
  )
}

/** Up and down (and Home and End) move between a menu's rows, as a menu's keys do. */
function moveFocus(e: KeyboardEvent<HTMLElement>) {
  const items = [
    ...e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])'),
  ]
  if (!items.length) return
  const at = items.indexOf(document.activeElement as HTMLElement)
  const last = items.length - 1
  const next =
    e.key === "ArrowDown"
      ? at < last
        ? at + 1
        : 0
      : e.key === "ArrowUp"
        ? at > 0
          ? at - 1
          : last
        : e.key === "Home"
          ? 0
          : e.key === "End"
            ? last
            : -1
  if (next < 0) return
  e.preventDefault()
  items[next].focus()
}

function MenuSheet({ label, title, onClose, children }: OptionsMenuProps) {
  return (
    <BottomSheet label={label} onClose={onClose} edge className="gap-0">
      {title && <p className="truncate px-2 pb-2 font-semibold">{title}</p>}
      <div role="menu" aria-label={label} onKeyDown={moveFocus} className="flex flex-col">
        <InMenu.Provider value>{children}</InMenu.Provider>
      </div>
    </BottomSheet>
  )
}

/** How far the dropdown keeps from its button and from the window's edges. */
const GAP = 6
const EDGE = 8

interface Place {
  top: number
  right: number
  maxHeight: number
  up: boolean
}

/** Under the button and right-aligned with it, or above it where there is more room there. */
function placeOf(anchor: HTMLElement | null | undefined, menu: HTMLElement): Place {
  const wide = window.innerWidth
  const tall = window.innerHeight
  // Without its button, the menu stands where a header's … would.
  const box = anchor?.getBoundingClientRect() ?? {
    top: 0,
    bottom: 56,
    right: wide - 12,
  }
  const right = Math.min(Math.max(EDGE, wide - box.right), wide - menu.offsetWidth - EDGE)
  const below = tall - box.bottom - GAP - EDGE
  const above = box.top - GAP - EDGE
  const up = menu.scrollHeight > below && above > below
  const maxHeight = Math.max(0, up ? above : below)
  const top = up ? box.top - GAP - Math.min(menu.scrollHeight, maxHeight) : box.bottom + GAP
  return { top, right: Math.max(EDGE, right), maxHeight, up }
}

function Dropdown({ label, anchor, onClose, children }: OptionsMenuProps) {
  const menu = useRef<HTMLDivElement>(null)
  const closing = useClosing()
  const [place, setPlace] = useState<Place>()

  useLayoutEffect(() => {
    const place = () => menu.current && setPlace(placeOf(anchor?.current, menu.current))
    place()
    window.addEventListener("resize", place)
    window.addEventListener("scroll", place, true)
    return () => {
      window.removeEventListener("resize", place)
      window.removeEventListener("scroll", place, true)
    }
  }, [anchor])

  // Focus starts on the first row and, once the menu goes with focus still in it, returns to the
  // button; a row that opened a sheet has already taken focus there.
  useEffect(() => {
    const el = menu.current
    el?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true })
    const button = anchor?.current
    return () => {
      const at = document.activeElement
      if (button?.isConnected && (!at || at === document.body || el?.contains(at)))
        button.focus({ preventScroll: true })
    }
  }, [anchor])

  // A press anywhere else closes it; its own button is left to toggle it.
  useEffect(() => {
    if (closing) return
    const press = (e: PointerEvent) => {
      const at = e.target as Node
      if (menu.current?.contains(at) || anchor?.current?.contains(at)) return
      onClose()
    }
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return
      e.stopPropagation()
      onClose()
      anchor?.current?.focus({ preventScroll: true })
    }
    document.addEventListener("pointerdown", press, true)
    document.addEventListener("keydown", key, true)
    return () => {
      document.removeEventListener("pointerdown", press, true)
      document.removeEventListener("keydown", key, true)
    }
  }, [anchor, closing, onClose])

  return (
    <div data-closing={closing || undefined} className="contents">
      <div
        ref={menu}
        role="menu"
        aria-label={label}
        onKeyDown={(e) => {
          if (e.key === "Tab") onClose()
          else moveFocus(e)
        }}
        style={{
          top: place?.top,
          right: place?.right,
          maxHeight: place?.maxHeight,
          visibility: place ? undefined : "hidden",
        }}
        className={cn(
          "m-card fixed z-40 flex w-60 flex-col overflow-y-auto overscroll-contain rounded-2xl bg-popover p-1.5 text-popover-foreground shadow-xl ring-1 ring-border",
          place?.up ? "origin-bottom-right" : "origin-top-right",
        )}
      >
        <InMenu.Provider value>{children}</InMenu.Provider>
      </div>
    </div>
  )
}
