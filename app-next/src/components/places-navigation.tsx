/** Places: two to four pinned shortcuts, attention-sorted More, and instant pin editing. */
import {
  ChevronDownIcon,
  GripVerticalIcon,
  LayoutGridIcon,
  PinIcon,
  SlidersHorizontalIcon,
} from "lucide-react"
import { useEffect, useRef, useState, type PointerEvent, type RefObject } from "react"
import { cn } from "@/lib/utils"
import { useAnchoredClose } from "@/lib/anchor-place"
import {
  moveNavigationPlace,
  MIN_QUICK_PLACES,
  QUICK_PLACES,
  pinNavigationPlace,
  splitPlaces,
  unpinNavigationPlace,
} from "@/lib/places-navigation"
import { hubPlace, type HubPlaceId } from "./places"
import { TONE_CLASS, type PlaceLine } from "./menu-data"
import { useOverlayLayer } from "./overlay"
import { SheetFrame } from "./sheets"
import { Presence } from "./presence"
import { useClosing } from "@/lib/motion"

type Lines = Partial<Record<HubPlaceId, PlaceLine>>
const dotTone = (line?: PlaceLine) =>
  line?.tone === "danger"
    ? "bg-destructive"
    : line?.tone === "green"
      ? "bg-success"
      : line?.dot || line?.tone === "info"
        ? "bg-info"
        : undefined

const attentionRank = (line?: PlaceLine) =>
  line?.tone === "danger" ? 0 : line?.tone === "info" || line?.dot ? 1 : 2

/** Surface places needing attention at the top when browsing More without mutating saved order. */
export function sortByAttention(ids: readonly HubPlaceId[], lines: Lines): HubPlaceId[] {
  return [...ids].sort((a, b) => attentionRank(lines[a]) - attentionRank(lines[b]))
}

function urgentSummary(ids: readonly HubPlaceId[], lines: Lines) {
  const urgent = ids.filter(
    (id) => lines[id]?.tone === "danger" || lines[id]?.tone === "info" || lines[id]?.dot,
  )
  const failing = urgent.find((id) => lines[id]?.tone === "danger")
  const dot = failing ? "bg-destructive" : urgent.length ? "bg-info" : undefined
  const label = failing ? lines[failing]?.line : urgent.length ? `${urgent.length}` : undefined
  const tone = failing ? "danger" : urgent.length ? "info" : "muted"
  return { urgent, dot, label, tone } as const
}

function PlaceIcon({ id, line, size = 20 }: { id: HubPlaceId; line?: PlaceLine; size?: number }) {
  const { icon: Icon } = hubPlace(id)
  const dot = dotTone(line)
  return (
    <span className="relative shrink-0">
      <Icon style={{ width: size, height: size }} aria-hidden />
      {line?.ring && (
        <span
          aria-hidden
          className="absolute -inset-1.5 rounded-full border-2 border-(--hub)/30 border-t-(--hub) motion-safe:animate-spin motion-safe:[animation-duration:2s]"
        />
      )}
      {dot && (
        <span
          aria-hidden
          className={cn(
            "absolute -top-0.5 -right-1.5 size-2 rounded-full ring-1 ring-background",
            dot,
          )}
        />
      )}
    </span>
  )
}

const DOCK_TILE =
  "flex h-14 min-w-0 shrink-0 basis-[calc((100%_-_8px)/5)] flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring"
const DOCK_ACTIVE = "bg-(--hub-soft) font-semibold text-(--hub-fg)"
const DOCK_IDLE = "text-muted-foreground hover:bg-accent"
const DOCK_ROW =
  "mx-auto mb-1.5 flex h-14 w-full max-w-[390px] flex-wrap justify-center gap-x-0.5 gap-y-1.5 px-4"

function DockPlace({
  id,
  current,
  line,
  onGo,
  overflow,
}: {
  id: HubPlaceId
  current: HubPlaceId | null
  line?: PlaceLine
  onGo: (id: HubPlaceId) => void
  overflow?: boolean
}) {
  const name = hubPlace(id).name
  const active = id === current
  return (
    <button
      type="button"
      data-quick-place={overflow ? undefined : id}
      data-more-place={overflow ? id : undefined}
      aria-label={line?.line ? `${name}: ${line.line}` : name}
      aria-current={active ? "page" : undefined}
      onClick={() => onGo(id)}
      className={cn(DOCK_TILE, active ? DOCK_ACTIVE : DOCK_IDLE)}
    >
      <PlaceIcon id={id} line={line} />
      {overflow && <span className="max-w-full truncate">{name}</span>}
    </button>
  )
}

export function PlacesDock({
  order,
  pinCount = QUICK_PLACES,
  current,
  lines,
  onGo,
  onMore,
  moreOpen,
  moreRef,
}: {
  order: readonly HubPlaceId[]
  pinCount?: number
  current: HubPlaceId | null
  lines: Lines
  onGo: (id: HubPlaceId) => void
  onMore: () => void
  moreOpen: boolean
  moreRef?: RefObject<HTMLButtonElement | null>
}) {
  const { quick, more } = splitPlaces(order, pinCount)
  const moreActive = current !== null && more.includes(current)
  const { urgent, dot: moreDot } = urgentSummary(more, lines)
  const label = moreOpen ? "Less" : "More"
  return (
    <nav aria-label="Places" className={DOCK_ROW}>
      {quick.map((id) => (
        <DockPlace key={id} id={id} current={current} line={lines[id]} onGo={onGo} />
      ))}
      {!!more.length && (
        <button
          type="button"
          ref={moreRef}
          data-more-toggle
          aria-controls={moreOpen ? "places-expanded-dock" : undefined}
          aria-expanded={moreOpen}
          data-more-active={moreActive || undefined}
          aria-label={[
            label,
            moreActive && current ? `${hubPlace(current).name} is open` : "",
            !moreOpen && urgent.length ? `${urgent.length} places need attention` : "",
          ]
            .filter(Boolean)
            .join(", ")}
          onClick={onMore}
          className={cn(DOCK_TILE, moreOpen ? DOCK_ACTIVE : DOCK_IDLE)}
        >
          <span className="relative">
            {moreOpen ? (
              <ChevronDownIcon className="size-5" aria-hidden />
            ) : (
              <LayoutGridIcon className="size-5" aria-hidden />
            )}
            {!moreOpen && moreDot && (
              <span
                aria-hidden
                className={cn(
                  "absolute -top-0.5 -right-1.5 size-2 rounded-full ring-1 ring-background",
                  moreDot,
                )}
              />
            )}
          </span>
        </button>
      )}
    </nav>
  )
}

/** Both wide layouts place the toggle *after* the revealed items, unlike the phone's second row. */
export function SideMoreSection({
  order,
  pinCount = QUICK_PLACES,
  current,
  lines,
  open,
  editing,
  onToggle,
  onClose,
  onGo,
  onOrder,
}: {
  order: readonly HubPlaceId[]
  pinCount?: number
  current: HubPlaceId | null
  lines: Lines
  open: boolean
  editing: boolean
  onToggle: () => void
  onClose: () => void
  onGo: (id: HubPlaceId) => void
  onOrder: (next: HubPlaceId[], pinCount: number) => void
}) {
  const surface = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useAnchoredClose(surface, trigger, onClose, {
    enabled: open,
    onEscape: () => trigger.current?.focus({ preventScroll: true }),
  })
  const { more } = splitPlaces(order, pinCount)
  if (editing) return <ReorderPlaces order={order} pinCount={pinCount} onOrder={onOrder} sidebar />
  if (!more.length) return null
  const moreActive = current !== null && more.includes(current)
  const { urgent, dot, label, tone } = urgentSummary(more, lines)
  const orderedMore = sortByAttention(more, lines)
  const toggleLabel = open ? "Less" : "More"
  const row =
    "relative isolate flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm whitespace-nowrap"
  return (
    <div ref={surface} className="flex shrink-0 flex-col gap-1">
      <div
        role={open ? "group" : undefined}
        aria-label={open ? "More destinations" : undefined}
        inert={!open}
        className={cn(
          "grid w-full transition-[grid-template-rows] duration-200 motion-reduce:transition-none",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <Presence>
            {open && (
              <div className="flex flex-col gap-1">
                {orderedMore.map((id) => {
                  const { name, icon: Icon } = hubPlace(id)
                  const on = id === current
                  const line = lines[id]
                  return (
                    <button
                      key={id}
                      type="button"
                      data-more-place={id}
                      aria-label={line?.line ? `${name}: ${line.line}` : name}
                      aria-current={on ? "page" : undefined}
                      onClick={() => onGo(id)}
                      className={cn(row, on ? DOCK_ACTIVE : "font-medium hover:bg-accent")}
                    >
                      <Icon className="size-[18px] shrink-0" aria-hidden />
                      <span className="min-w-0 flex-1 truncate">{name}</span>
                      {line?.dot && (
                        <span aria-hidden className="size-2 shrink-0 rounded-full bg-info" />
                      )}
                      {line?.line && (
                        <span
                          className={cn(
                            "text-xs font-medium whitespace-nowrap",
                            TONE_CLASS[line.tone ?? "muted"],
                          )}
                        >
                          {line.line}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            )}
          </Presence>
        </div>
      </div>
      <button
        type="button"
        ref={trigger}
        data-more-toggle
        aria-expanded={open}
        data-more-active={moreActive || undefined}
        aria-label={[
          toggleLabel,
          moreActive && current ? `${hubPlace(current).name} is open` : "",
          !open && urgent.length ? `${urgent.length} places need attention` : "",
        ]
          .filter(Boolean)
          .join(", ")}
        onClick={onToggle}
        className={cn(row, DOCK_IDLE)}
      >
        <span className="relative shrink-0">
          <LayoutGridIcon className="size-[18px]" aria-hidden />
          {!open && dot && (
            <span
              aria-hidden
              className={cn(
                "absolute -top-0.5 -right-1.5 size-2 rounded-full ring-1 ring-sidebar",
                dot,
              )}
            />
          )}
        </span>
        <span className="flex-1 truncate">{toggleLabel}</span>
        {!open && label && (
          <span className={cn("text-xs font-medium whitespace-nowrap", TONE_CLASS[tone])}>
            {label}
          </span>
        )}
        {
          <ChevronDownIcon
            aria-hidden
            className={cn("size-4 shrink-0 transition-transform", open && "rotate-180")}
          />
        }
      </button>
    </div>
  )
}

/** The rail's toggle lives below its scrollable destination list, never on top of a place. */
export function RailMoreToggle({
  order,
  pinCount = QUICK_PLACES,
  current,
  lines,
  open,
  onToggle,
  trigger,
}: {
  order: readonly HubPlaceId[]
  pinCount?: number
  current: HubPlaceId | null
  lines: Lines
  open: boolean
  onToggle: () => void
  trigger: RefObject<HTMLButtonElement | null>
}) {
  const { more } = splitPlaces(order, pinCount)
  const { urgent, dot } = urgentSummary(more, lines)
  if (!more.length) return null
  const label = open ? "Less" : "More"
  return (
    <button
      type="button"
      ref={trigger}
      data-more-toggle
      aria-expanded={open}
      aria-label={[
        label,
        current && more.includes(current) ? `${hubPlace(current).name} is open` : "",
        !open && urgent.length ? `${urgent.length} places need attention` : "",
      ]
        .filter(Boolean)
        .join(", ")}
      onClick={onToggle}
      className={cn(
        "relative flex w-16 shrink-0 flex-col items-center justify-center gap-1 rounded-2xl text-[11px]",
        open ? "h-11" : "h-14",
        open ? DOCK_ACTIVE : DOCK_IDLE,
      )}
    >
      <span className="relative">
        {open ? (
          <ChevronDownIcon className="size-5 rotate-180" aria-hidden />
        ) : (
          <LayoutGridIcon className="size-[18px]" aria-hidden />
        )}
        {!open && dot && (
          <span
            aria-hidden
            className={cn(
              "absolute -top-0.5 -right-1.5 size-2 rounded-full ring-1 ring-sidebar",
              dot,
            )}
          />
        )}
      </span>
      {!open && <span>{label}</span>}
    </button>
  )
}

/** Instant pin/unpin + drag or arrow-key reorder. Changes apply immediately to this bot. */
function ReorderPlaces({
  order,
  pinCount = QUICK_PLACES,
  onOrder,
  sidebar = false,
}: {
  order: readonly HubPlaceId[]
  pinCount?: number
  onOrder: (next: HubPlaceId[], pinCount: number) => void
  sidebar?: boolean
}) {
  const [carrying, setCarrying] = useState<HubPlaceId | null>(null)
  const [said, setSaid] = useState("")
  const [minimumHint, setMinimumHint] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const current = useRef({ order, pinCount })
  useEffect(() => {
    current.current = { order, pinCount }
  }, [order, pinCount])
  const touch = useRef<{
    id: HubPlaceId
    pointer: number
    x: number
    y: number
    active: boolean
    last?: HubPlaceId
  } | null>(null)
  const ignoreClickUntil = useRef(0)
  const { quick, more } = splitPlaces(order, pinCount)
  const write = (next: HubPlaceId[], message: string, count = current.current.pinCount) => {
    current.current = { order: next, pinCount: count }
    onOrder(next, count)
    setMinimumHint(false)
    setSaid(message)
  }
  const begin = (id: HubPlaceId, e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || !e.isPrimary) return
    touch.current = { id, pointer: e.pointerId, x: e.clientX, y: e.clientY, active: false }
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const held = touch.current
    if (!held || held.pointer !== e.pointerId) return
    if (!held.active) {
      if (Math.hypot(e.clientX - held.x, e.clientY - held.y) < 8) return
      held.active = true
      root.current?.setPointerCapture?.(e.pointerId)
      setCarrying(held.id)
    }
    const target = Array.from(
      root.current?.querySelectorAll<HTMLButtonElement>("[data-edit-place]") ?? [],
    ).find((tile) => {
      const box = tile.getBoundingClientRect()
      return (
        e.clientX >= box.left &&
        e.clientX <= box.right &&
        e.clientY >= box.top &&
        e.clientY <= box.bottom
      )
    })?.dataset.editPlace as HubPlaceId | undefined
    if (!target || target === held.id || target === held.last) return
    held.last = target
    const next = moveNavigationPlace(
      current.current.order,
      held.id,
      current.current.order.indexOf(target),
    )
    write(next, `${hubPlace(held.id).name} moved to position ${next.indexOf(held.id) + 1}`)
  }
  const end = (e: PointerEvent<HTMLDivElement>) => {
    if (touch.current?.pointer !== e.pointerId) return
    if (touch.current.active) {
      ignoreClickUntil.current = performance.now() + 180
      if (root.current?.hasPointerCapture?.(e.pointerId))
        root.current.releasePointerCapture(e.pointerId)
    }
    touch.current = null
    setCarrying(null)
  }
  const togglePin = (id: HubPlaceId, pinned: boolean) => {
    if (performance.now() < ignoreClickUntil.current) return
    if (pinned && current.current.pinCount <= MIN_QUICK_PLACES) {
      setMinimumHint(true)
      setSaid("Keep at least two pinned places.")
      return
    }
    const next = pinned
      ? unpinNavigationPlace(current.current.order, id, current.current.pinCount)
      : pinNavigationPlace(current.current.order, id, current.current.pinCount)
    write(next.order, `${hubPlace(id).name} ${pinned ? "unpinned" : "pinned"}`, next.pinCount)
    requestAnimationFrame(() =>
      root.current?.querySelector<HTMLButtonElement>(`[data-edit-place="${id}"]`)?.focus(),
    )
  }
  const tile = (id: HubPlaceId, shortcut: boolean) => {
    const name = hubPlace(id).name
    const vertical = !sidebar && shortcut
    const adaptive = !sidebar && !shortcut
    return (
      <button
        key={id}
        type="button"
        data-edit-place={id}
        aria-pressed={shortcut}
        aria-label={`${shortcut ? "Unpin" : "Pin"} ${name}`}
        aria-description={
          shortcut && pinCount <= MIN_QUICK_PLACES
            ? "Keep at least two pinned places. You can still reorder this place."
            : undefined
        }
        onPointerDown={(e) => begin(id, e)}
        onClick={() => togglePin(id, shortcut)}
        onKeyDown={(e) => {
          const delta =
            e.key === "ArrowLeft" || e.key === "ArrowUp"
              ? -1
              : e.key === "ArrowRight" || e.key === "ArrowDown"
                ? 1
                : 0
          if (!delta) return
          e.preventDefault()
          const next = moveNavigationPlace(
            current.current.order,
            id,
            current.current.order.indexOf(id) + delta,
          )
          write(next, `${name} moved to position ${next.indexOf(id) + 1}`)
          requestAnimationFrame(() =>
            root.current?.querySelector<HTMLButtonElement>(`[data-edit-place="${id}"]`)?.focus(),
          )
        }}
        className={cn(
          "relative flex min-w-0 cursor-grab touch-none items-center gap-2.5 rounded-xl text-sm font-medium whitespace-nowrap select-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing",
          sidebar
            ? "h-11 w-full px-3 text-left"
            : vertical
              ? "min-h-16 flex-col justify-center gap-2 p-2 px-1 text-[11px]"
              : cn(
                  "min-h-12 p-2 px-3 text-left",
                  adaptive &&
                    "@[540px]:min-h-[76px] @[540px]:flex-col @[540px]:justify-center @[540px]:gap-1.5 @[540px]:px-1 @[540px]:text-center @[540px]:text-[11px]",
                ),
          shortcut ? "bg-(--hub-soft) text-(--hub-fg)" : "bg-muted/60 hover:bg-accent",
          carrying === id && "opacity-55 ring-2 ring-(--hub)",
        )}
      >
        <PlaceIcon id={id} size={sidebar ? 18 : 20} />
        <span
          className={cn(
            "min-w-0 truncate",
            !vertical && "flex-1",
            adaptive && "@[540px]:max-w-full @[540px]:flex-none",
          )}
        >
          {name}
        </span>
        {shortcut ? (
          <PinIcon
            aria-hidden
            className={cn(
              "size-3.5 shrink-0 fill-current text-(--hub-fg)",
              vertical && "absolute top-1.5 right-1.5 size-3",
            )}
          />
        ) : (
          <GripVerticalIcon
            aria-hidden
            className={cn(
              "size-3.5 shrink-0 text-muted-foreground/65",
              adaptive && "@[540px]:absolute @[540px]:top-1.5 @[540px]:right-1.5",
            )}
          />
        )}
      </button>
    )
  }
  return (
    <div
      ref={root}
      data-base-ui-swipe-ignore=""
      onPointerMove={onMove}
      onPointerUp={end}
      onPointerCancel={end}
      className={cn(
        "min-h-0 flex-1",
        sidebar ? "flex flex-col gap-1" : "overflow-y-auto overscroll-contain px-3 pb-3",
      )}
    >
      <section aria-label="Pinned" className={cn("flex flex-col", sidebar ? "gap-1" : "gap-2")}>
        {!sidebar && <h2 className="px-1 text-xs font-semibold text-muted-foreground">Pinned</h2>}
        <div
          className={cn(
            sidebar
              ? "grid grid-cols-1 gap-1"
              : "flex flex-wrap justify-center gap-1.5 [&>button]:shrink-0 [&>button]:basis-[calc((100%_-_18px)/4)]",
          )}
        >
          {quick.map((id) => tile(id, true))}
        </div>
      </section>
      {!!more.length && (
        <section
          aria-label="Remaining places"
          className={cn("flex flex-col", sidebar ? "mt-2 gap-1" : "mt-4 gap-2")}
        >
          <h2
            className={cn(
              "text-xs font-semibold text-muted-foreground",
              sidebar ? "px-3 pt-1" : "px-1",
            )}
          >
            More
          </h2>
          <div
            className={cn(
              "grid",
              sidebar ? "grid-cols-1 gap-1" : "grid-cols-2 gap-1.5 @[540px]:grid-cols-6",
            )}
          >
            {more.map((id) => tile(id, false))}
          </div>
        </section>
      )}
      {minimumHint && pinCount <= MIN_QUICK_PLACES && (
        <p className="px-2 pt-1 text-xs text-muted-foreground">Keep at least two pinned places.</p>
      )}
      <span className="sr-only" aria-live="polite">
        {said}
      </span>
    </div>
  )
}

type EditorProps = {
  order: readonly HubPlaceId[]
  pinCount: number
  onOrder: (next: HubPlaceId[], pinCount: number) => void
  onReset: () => void
  canReset: boolean
  onClose: () => void
}

function EditPlacesContent({ order, pinCount, onOrder, onReset, canReset, onClose }: EditorProps) {
  return (
    <>
      <div className="flex shrink-0 items-center gap-1 px-4 py-2">
        <p className="min-w-0 flex-1 truncate font-semibold">Edit places</p>
        <button
          type="button"
          disabled={!canReset}
          onClick={onReset}
          aria-label="Reset places to default"
          className="min-h-11 rounded-full px-3 text-sm font-medium whitespace-nowrap text-muted-foreground hover:bg-accent disabled:pointer-events-none disabled:opacity-40"
        >
          Reset
        </button>
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 rounded-full bg-(--hub-soft) px-4 text-sm font-semibold whitespace-nowrap text-(--hub-fg)"
        >
          Done
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <ReorderPlaces order={order} pinCount={pinCount} onOrder={onOrder} />
      </div>
    </>
  )
}

/** The rail stays inline when browsing. Editing is a separate card with room for drag handles. */
export function RailPlacesEditor(props: EditorProps) {
  return (
    <SheetFrame label="Edit places" onClose={props.onClose} className="overflow-hidden">
      <EditPlacesContent {...props} />
    </SheetFrame>
  )
}

/** Only an explicit Edit request opens a larger editor; browsing is one identical dock row. */
export function PhonePlacesRow({
  current,
  lines,
  editing,
  trigger,
  onEdit,
  onGo,
  ...editor
}: EditorProps & {
  current: HubPlaceId | null
  lines: Lines
  editing: boolean
  trigger: RefObject<HTMLButtonElement | null>
  onEdit: () => void
  onGo: (id: HubPlaceId) => void
}) {
  const closing = useClosing()
  const { more } = splitPlaces(editor.order, editor.pinCount)
  const panel = useRef<HTMLElement>(null)
  useOverlayLayer(!closing, editor.onClose)
  useAnchoredClose(panel, trigger, editor.onClose, {
    enabled: !closing,
    consumeOutsidePress: true,
  })
  useEffect(() => {
    if (!closing) panel.current?.focus({ preventScroll: true })
  }, [closing, editing])
  return (
    <section
      ref={panel}
      role={closing ? undefined : editing ? "dialog" : "group"}
      tabIndex={-1}
      id={closing ? undefined : "places-expanded-dock"}
      aria-label={closing ? undefined : editing ? "Edit places" : "More destinations"}
      aria-hidden={closing || undefined}
      inert={closing}
      className={
        editing
          ? "@container mx-auto flex max-h-[min(56dvh,420px)] min-h-0 w-full max-w-[672px] flex-col overflow-hidden outline-none"
          : "outline-none"
      }
    >
      {editing ? (
        <EditPlacesContent {...editor} />
      ) : (
        <div
          className={cn(
            DOCK_ROW,
            "h-auto max-h-[min(42dvh,248px)] overflow-y-auto overscroll-contain",
          )}
        >
          {sortByAttention(more, lines).map((id) => (
            <DockPlace key={id} id={id} current={current} line={lines[id]} onGo={onGo} overflow />
          ))}
          <button
            type="button"
            aria-label="Edit places"
            onClick={onEdit}
            className={cn(DOCK_TILE, DOCK_IDLE)}
          >
            <SlidersHorizontalIcon className="size-5" aria-hidden />
            <span>Edit</span>
          </button>
        </div>
      )}
    </section>
  )
}
