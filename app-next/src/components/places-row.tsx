/**
 * The five places of a bot's page row, in a row under the composer on a phone: by default Chat,
 * Canvas, Research, Meetings and Shelf. Any place in the sidebar row lives in the menu. The current
 * one sits on a pill in the bot's colour that slides between them. A place's unread dot and line
 * ride its tile when its live line has a tone; the waits on the reader sit on the Menu button above.
 *
 * A hold on a place (450 ms, the app's HOLD_MS), a right-click or the keyboard's menu key opens the
 * editor: the page row slides up to reveal the sidebar row under it, and dragging a place or the
 * arrow keys puts it in another of the ten slots. The first five are the page row and the last five
 * are the sidebar row. Escape or a tap outside closes the editor, saving the arrangement.
 */
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as KeyboardEventOf,
  type PointerEvent as PointerEventOf,
} from "react"

import { HOLD_MS, HOLD_SLOP_PX } from "@/lib/press-hold"
import { cn } from "@/lib/utils"
import {
  DEFAULT_PLACE_ORDER,
  hubPlace,
  movePlace,
  normalizePlaceOrder,
  type HubPlaceId,
} from "./places"

interface PlacesRowProps {
  /** The place open now; none on a screen one step off the hub. */
  current: HubPlaceId | null
  onGo?: (place: HubPlaceId) => void
  /** The built places to draw; every place when left out. */
  places?: readonly HubPlaceId[]
  /** The ten places in their arranged order; the table's order when left out. */
  order?: readonly HubPlaceId[]
  /** Writes a new ten-place order from the editor. */
  onOrder?: (next: HubPlaceId[]) => void
  /** Each place's live line; a tone or dot draws the place's unread mark on its tile. */
  lines?: Partial<Record<HubPlaceId, { line: string; tone?: string; dot?: boolean }>>
  className?: string
  /** Draws the editor open at rest, for a story's moment; the hub never sets this. */
  initialEditing?: boolean
  /** Tells the hub the editor is open, so the row stays drawn while the current place changes rows. */
  onEditingChange?: (editing: boolean) => void
}

type Drag = { id: HubPlaceId; pointer: number; start: HubPlaceId[] }

export function PlacesRow({
  current,
  onGo,
  places,
  order = DEFAULT_PLACE_ORDER,
  onOrder,
  lines,
  className,
  initialEditing,
  onEditingChange,
}: PlacesRowProps) {
  const root = useRef<HTMLElement>(null)
  const baseOrder = normalizePlaceOrder(order)
  const propKey = baseOrder.join(",")
  /** A write this component made, kept while the parent's order prop catches up or stays absent. */
  const [override, setOverride] = useState<{ key: string; order: HubPlaceId[] } | null>(null)
  const shownOrder =
    override && override.key !== propKey ? baseOrder : (override?.order ?? baseOrder)

  const [editing, setEditing] = useState(!!initialEditing)
  const [grown, setGrown] = useState(!!initialEditing)
  const [draft, setDraft] = useState<HubPlaceId[] | null>(initialEditing ? baseOrder : null)
  const draftRef = useRef<HubPlaceId[] | null>(initialEditing ? baseOrder : null)
  const [dragging, setDragging] = useState<HubPlaceId | null>(null)
  const drag = useRef<Drag | null>(null)
  const [said, setSaid] = useState("")

  const holdTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const holdStart = useRef<{ x: number; y: number } | null>(null)
  const suppressClick = useRef(false)

  const writeDraft = (next: HubPlaceId[] | null) => {
    draftRef.current = next
    setDraft(next)
  }

  const commit = useCallback(
    (next: HubPlaceId[]) => {
      const fixed = normalizePlaceOrder(next)
      writeDraft(fixed)
      setOverride({ key: propKey, order: fixed })
      onOrder?.(fixed)
    },
    [onOrder, propKey],
  )

  const leaveEdit = useCallback(() => {
    drag.current = null
    setDragging(null)
    setEditing(false)
    setGrown(false)
    suppressClick.current = false
    writeDraft(null)
    setSaid("")
  }, [])

  const enterEdit = useCallback(() => {
    suppressClick.current = true
    writeDraft(shownOrder)
    setGrown(!!initialEditing)
    setEditing(true)
    setSaid("")
  }, [initialEditing, shownOrder])

  useEffect(() => {
    onEditingChange?.(editing)
  }, [editing, onEditingChange])

  // The sidebar row's column grows from zero after the editor opens, so the page row above it
  // slides up as the five appear underneath. A story's moment opens it at its resting height.
  useEffect(() => {
    if (!editing || initialEditing) return
    const frame = requestAnimationFrame(() => setGrown(true))
    return () => cancelAnimationFrame(frame)
  }, [editing, initialEditing])

  // Escape and a press outside the editor leave it; the press outside is the editor's, never a
  // control's underneath it.
  useEffect(() => {
    if (!editing) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      event.preventDefault()
      event.stopPropagation()
      leaveEdit()
    }
    const onDown = (event: PointerEvent) => {
      const target = event.target instanceof Node ? event.target : null
      if (target && root.current?.contains(target)) return
      event.preventDefault()
      event.stopPropagation()
      leaveEdit()
    }
    document.addEventListener("keydown", onKey, true)
    document.addEventListener("pointerdown", onDown, true)
    return () => {
      document.removeEventListener("keydown", onKey, true)
      document.removeEventListener("pointerdown", onDown, true)
    }
  }, [editing, leaveEdit])

  // A drag runs on the window so every move finds the pointer wherever the finger has gone,
  // including over another tile. The tiles' boxes are read as the grid stands; the place follows
  // the nearest tile's slot and the write lands once on release.
  useEffect(() => {
    if (!dragging) return
    const slotAt = (x: number, y: number) => {
      const tiles = [...(root.current?.querySelectorAll<HTMLElement>("[data-place-tile]") ?? [])]
      let best = -1
      let away = Number.POSITIVE_INFINITY
      tiles.forEach((tile, index) => {
        const box = tile.getBoundingClientRect()
        const dx = x - (box.left + box.width / 2)
        const dy = y - (box.top + box.height / 2)
        const distance = dx * dx + dy * dy
        if (distance < away) {
          away = distance
          best = index
        }
      })
      return best
    }
    const over = (event: PointerEvent) => {
      const held = drag.current
      if (!held || event.pointerId !== held.pointer) return
      const list = draftRef.current
      if (!list) return
      const at = slotAt(event.clientX, event.clientY)
      if (at < 0) return
      const from = list.indexOf(held.id)
      if (from === -1 || from === at) return
      writeDraft(movePlace(list, held.id, at))
    }
    const end = (event: PointerEvent) => {
      const held = drag.current
      if (!held || event.pointerId !== held.pointer) return
      drag.current = null
      setDragging(null)
      const list = draftRef.current
      if (!list) return
      if (list.join(",") === held.start.join(",")) return
      commit(list)
      const at = list.indexOf(held.id)
      setSaid(`${hubPlace(held.id).name} moved to ${at < 5 ? "the page row" : "the sidebar row"}`)
    }
    const cancel = (event: PointerEvent) => {
      const held = drag.current
      if (!held || event.pointerId !== held.pointer) return
      drag.current = null
      setDragging(null)
      writeDraft(held.start)
    }
    window.addEventListener("pointermove", over)
    window.addEventListener("pointerup", end)
    window.addEventListener("pointercancel", cancel)
    return () => {
      window.removeEventListener("pointermove", over)
      window.removeEventListener("pointerup", end)
      window.removeEventListener("pointercancel", cancel)
    }
  }, [commit, dragging])

  useEffect(() => () => clearTimeout(holdTimer.current), [])

  const cancelHold = () => {
    clearTimeout(holdTimer.current)
    holdStart.current = null
  }

  const startHold = (id: HubPlaceId, event: PointerEventOf<HTMLButtonElement>) => {
    if (editing) {
      event.preventDefault()
      const list = draftRef.current ?? shownOrder
      if (list.indexOf(id) === -1) return
      event.currentTarget.setPointerCapture?.(event.pointerId)
      drag.current = { id, pointer: event.pointerId, start: [...list] }
      setDragging(id)
      setSaid("")
      return
    }
    if (event.pointerType === "mouse" && event.button !== 0) return
    suppressClick.current = false
    holdStart.current = { x: event.clientX, y: event.clientY }
    clearTimeout(holdTimer.current)
    holdTimer.current = setTimeout(() => {
      holdStart.current = null
      enterEdit()
    }, HOLD_MS)
  }

  const moveHold = (event: PointerEventOf<HTMLButtonElement>) => {
    if (editing) return
    const start = holdStart.current
    if (!start) return
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > HOLD_SLOP_PX) cancelHold()
  }

  const openMenu = (event: { preventDefault: () => void }) => {
    event.preventDefault()
    cancelHold()
    if (!editing) enterEdit()
  }

  const stepByKey = (id: HubPlaceId, event: KeyboardEventOf<HTMLButtonElement>) => {
    if (!editing) {
      if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
        event.preventDefault()
        enterEdit()
      }
      return
    }
    const list = draftRef.current ?? shownOrder
    const from = list.indexOf(id)
    if (from === -1) return
    let to = from
    if (event.key === "ArrowLeft") to = from - 1
    else if (event.key === "ArrowRight") to = from + 1
    else if (event.key === "ArrowUp") to = from - 5
    else if (event.key === "ArrowDown") to = from + 5
    else return
    event.preventDefault()
    to = Math.max(0, Math.min(list.length - 1, to))
    if (to === from) return
    const next = movePlace(list, id, to)
    commit(next)
    setSaid(`${hubPlace(id).name} moved to ${to < 5 ? "the page row" : "the sidebar row"}`)
  }

  const tile = (id: HubPlaceId, index: number, place: "rest" | "home" | "sidebar") => {
    const { name, icon: Icon } = hubPlace(id)
    const on = id === current && !editing
    const carrying = dragging === id
    const inEditor = place !== "rest"
    const muted = place === "sidebar"
    const mark = lines?.[id]
    const unread = Boolean(mark?.dot || mark?.tone)
    return (
      <button
        key={id}
        type="button"
        data-place-tile={id}
        data-place-index={index}
        data-dragging={carrying ? "" : undefined}
        aria-label={mark?.line ? `${name}: ${mark.line}` : name}
        aria-current={on ? "page" : undefined}
        onPointerDown={(event) => startHold(id, event)}
        onPointerMove={moveHold}
        onPointerUp={cancelHold}
        onPointerCancel={cancelHold}
        onPointerLeave={cancelHold}
        onContextMenu={openMenu}
        onKeyDown={(event) => stepByKey(id, event)}
        onClick={() => {
          if (editing) return
          if (suppressClick.current) {
            suppressClick.current = false
            return
          }
          onGo?.(id)
        }}
        className={cn(
          "relative flex min-w-11 flex-col items-center justify-center gap-0.5 text-[11px] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          inEditor
            ? cn(
                "h-14 touch-none rounded-2xl select-none",
                muted ? "bg-muted/70 text-muted-foreground" : "bg-muted text-foreground",
                !carrying && "animate-[wiggle_0.3s_ease-in-out_infinite_alternate]",
                carrying ? "z-10 cursor-grabbing opacity-60" : "cursor-grab active:cursor-grabbing",
              )
            : cn(
                "h-14 rounded-full",
                on ? "font-semibold text-(--hub-fg)" : "font-medium text-muted-foreground",
              ),
        )}
      >
        <span className="relative">
          <Icon className="size-5" aria-hidden />
          {unread && (
            <span
              aria-hidden
              className="absolute -top-0.5 -right-1.5 size-2 rounded-full bg-info"
            />
          )}
        </span>
        {name}
      </button>
    )
  }

  const restIds = (places ? shownOrder.filter((id) => places.includes(id)) : shownOrder).slice(
    0,
    5,
  )
  const pageIds = restIds.slice(0, 5)
  const at = pageIds.findIndex((id) => id === current)
  const arranged = draft ?? shownOrder

  return (
    <nav
      ref={root}
      aria-label="Places"
      data-places-editing={editing ? "" : undefined}
      className={cn("relative px-2", !editing && "mb-2 grid h-14", className)}
      style={editing ? undefined : { gridTemplateColumns: `repeat(${pageIds.length}, minmax(0, 1fr))` }}
    >
      {editing ? (
        <div className="relative">
          <div className="flex flex-col">
            <div
              data-places-row="home"
              role="group"
              aria-label="Home page places"
              className="grid grid-cols-5 gap-x-1"
            >
              {arranged.slice(0, 5).map((id, index) => tile(id, index, "home"))}
            </div>
            <div
              className={cn(
                "grid overflow-hidden transition-[grid-template-rows,opacity] duration-[var(--dur-medium2)] ease-[var(--ease-emphasized-decelerate)] motion-reduce:transition-none",
                grown ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
              )}
              aria-hidden={!grown}
            >
              <div className="min-h-0 overflow-hidden">
                <div
                  aria-hidden
                  data-places-separator
                  className="mx-auto my-3 h-px w-3/4 bg-border"
                />
                <div
                  data-places-row="sidebar"
                  role="group"
                  aria-label="Sidebar places"
                  className="grid grid-cols-5 gap-x-1 pb-1"
                >
                  {arranged.slice(5).map((id, index) => tile(id, index + 5, "sidebar"))}
                </div>
              </div>
            </div>
          </div>
          <p role="status" aria-live="polite" className="sr-only">
            {said}
          </p>
        </div>
      ) : (
        <>
          {at >= 0 && (
            <span
              aria-hidden
              className="absolute inset-y-1.5 left-2 rounded-full bg-(--hub-soft) transition-transform duration-200 motion-reduce:transition-none"
              style={{
                width: `calc((100% - 16px) / ${pageIds.length})`,
                transform: `translateX(${at * 100}%)`,
              }}
            />
          )}
          {pageIds.map((id, index) => tile(id, index, "rest"))}
        </>
      )}
    </nav>
  )
}
