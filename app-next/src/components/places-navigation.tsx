/** Unified navigation proposal. Four pinned shortcuts, priority-surfaced More, instant pin editing. */
import {
  ChevronDownIcon,
  GripVerticalIcon,
  LayoutGridIcon,
  PinIcon,
  SlidersHorizontalIcon,
  XIcon,
} from "lucide-react"
import { Popover } from "@base-ui/react/popover"
import {
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from "react"
import { cn } from "@/lib/utils"
import {
  moveNavigationPlace,
  pinNavigationPlace,
  splitPlaces,
  unpinNavigationPlace,
} from "@/lib/places-navigation"
import { hubPlace, type HubPlaceId } from "./places"
import { TONE_CLASS, type PlaceLine } from "./menu-data"
import { SheetFrame } from "./sheets"
import { useOverlayLayer, useOverlayOpen } from "./overlay"
import { useDevice } from "./responsive"

export type PlacesVariant = "sheet" | "launcher" | "dock"
type MoreLayout = "rows" | "tiles" | "list"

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
function sortByAttention(ids: readonly HubPlaceId[], lines: Lines): HubPlaceId[] {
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

export function PlacesDock({
  order,
  current,
  lines,
  onGo,
  onMore,
  moreOpen,
  inline = false,
  moreRef,
  label = "Quick places",
}: {
  order: readonly HubPlaceId[]
  current: HubPlaceId | null
  lines: Lines
  onGo: (id: HubPlaceId) => void
  onMore: () => void
  moreOpen: boolean
  inline?: boolean
  moreRef?: RefObject<HTMLButtonElement | null>
  label?: string
}) {
  const { quick, more } = splitPlaces(order)
  const moreActive = current !== null && more.includes(current)
  const { urgent, dot: moreDot } = urgentSummary(more, lines)
  return (
    <nav
      aria-label={label}
      className="mx-auto mb-1.5 grid h-[56px] w-full max-w-[390px] gap-0.5 px-4"
      style={{
        gridTemplateColumns: `repeat(${quick.length + Number(!!more.length)}, minmax(0, 1fr))`,
      }}
    >
      {quick.map((id) => {
        const name = hubPlace(id).name
        const line = lines[id]
        const active = id === current
        return (
          <button
            type="button"
            data-quick-place={id}
            key={id}
            aria-label={line?.line ? `${name}: ${line.line}` : name}
            aria-current={active ? "page" : undefined}
            onClick={() => onGo(id)}
            className={cn(
              "group flex h-full min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-medium whitespace-nowrap focus-visible:ring-2 focus-visible:ring-ring",
              active ? "font-semibold text-(--hub-fg)" : "text-muted-foreground",
            )}
          >
            <span
              className={cn(
                "grid h-8 w-14 place-items-center rounded-full transition-colors",
                active ? "bg-(--hub-soft)" : "group-hover:bg-accent",
              )}
            >
              <PlaceIcon id={id} line={line} />
            </span>
            <span className="max-w-full truncate px-0.5">{name}</span>
          </button>
        )
      })}
      {!!more.length && (
        <button
          type="button"
          ref={moreRef}
          aria-haspopup={inline ? undefined : "dialog"}
          aria-controls={inline && moreOpen ? "places-expanded-dock" : undefined}
          aria-expanded={moreOpen}
          data-more-active={moreActive || undefined}
          aria-label={[
            "More",
            moreActive && current ? `${hubPlace(current).name} is open` : "",
            urgent.length ? `${urgent.length} places need attention` : "",
          ]
            .filter(Boolean)
            .join(", ")}
          onClick={onMore}
          className={cn(
            "group flex h-full min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-medium whitespace-nowrap focus-visible:ring-2 focus-visible:ring-ring",
            moreOpen ? "font-semibold text-(--hub-fg)" : "text-muted-foreground",
          )}
        >
          <span
            className={cn(
              "grid h-8 w-14 place-items-center rounded-full transition-colors",
              moreOpen ? "bg-(--hub-soft)" : "group-hover:bg-accent",
            )}
          >
            <span className="relative">
              <LayoutGridIcon className="size-5" aria-hidden />
              {moreDot && (
                <span
                  aria-hidden
                  className={cn(
                    "absolute -top-0.5 -right-1.5 size-2 rounded-full ring-1 ring-background",
                    moreDot,
                  )}
                />
              )}
            </span>
          </span>
          <span>More</span>
        </button>
      )}
    </nav>
  )
}

/** More surfaces places needing attention first and shows their terse live status. */
function MoreGrid({
  ids,
  current,
  lines,
  onGo,
  layout = "rows",
}: {
  ids: readonly HubPlaceId[]
  current: HubPlaceId | null
  lines: Lines
  onGo: (id: HubPlaceId) => void
  layout?: MoreLayout
}) {
  const ordered = sortByAttention(ids, lines)
  const adaptive = layout === "rows"
  return (
    <div
      role="group"
      aria-label="More destinations"
      className={cn(
        "grid min-h-0 gap-1 overflow-y-auto overscroll-contain px-3 pb-3",
        layout === "tiles"
          ? "grid-cols-3 gap-2"
          : layout === "list"
            ? "grid-cols-1"
            : "grid-cols-2 @[540px]:grid-cols-6 @[540px]:gap-1.5",
      )}
    >
      {ordered.map((id) => {
        const active = id === current
        const name = hubPlace(id).name
        const line = lines[id]
        const statusTone = TONE_CLASS[line?.tone ?? "muted"]
        return (
          <button
            key={id}
            type="button"
            data-more-place={id}
            onClick={() => onGo(id)}
            aria-label={line?.line ? `${name}: ${line.line}` : name}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-w-0 items-center rounded-xl font-medium",
              layout === "tiles"
                ? "min-h-[84px] flex-col justify-center gap-1.5 bg-muted/55 px-1.5 py-2 text-xs"
                : cn(
                    "min-h-12 gap-3 px-3 py-2 text-left text-sm",
                    adaptive &&
                      "@[540px]:min-h-[82px] @[540px]:flex-col @[540px]:justify-center @[540px]:gap-1.5 @[540px]:px-1.5 @[540px]:py-2 @[540px]:text-center @[540px]:text-xs",
                  ),
              active ? "bg-(--hub-soft) font-semibold text-(--hub-fg)" : "hover:bg-accent",
            )}
          >
            <PlaceIcon id={id} line={line} size={layout === "tiles" ? 24 : 20} />
            {layout === "list" ? (
              <>
                <span className="min-w-0 flex-1 truncate">{name}</span>
                {line?.line && (
                  <span className={cn("text-xs font-medium whitespace-nowrap", statusTone)}>
                    {line.line}
                  </span>
                )}
              </>
            ) : (
              <span
                className={cn(
                  "flex min-w-0 flex-col",
                  layout === "tiles"
                    ? "max-w-full items-center"
                    : cn(
                        "flex-1",
                        adaptive && "@[540px]:max-w-full @[540px]:flex-none @[540px]:items-center",
                      ),
                )}
              >
                <span className="max-w-full truncate leading-tight">{name}</span>
                {line?.line && (
                  <span className={cn("max-w-full truncate text-[11px] font-medium", statusTone)}>
                    {line.line}
                  </span>
                )}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

/** Inline collapsible More section for the desktop sidebar, turning the whole Places list into an editor in place. */
export function DesktopMoreSection({
  order,
  current,
  lines,
  open,
  editing,
  onToggle,
  onGo,
  onOrder,
}: {
  order: readonly HubPlaceId[]
  current: HubPlaceId | null
  lines: Lines
  open: boolean
  editing: boolean
  onToggle: () => void
  onGo: (id: HubPlaceId) => void
  onOrder: (next: HubPlaceId[]) => void
}) {
  const { more } = splitPlaces(order)
  if (editing) {
    return <ReorderPlaces order={order} onOrder={onOrder} layout="sidebar" />
  }
  if (!more.length) return null
  const moreActive = current !== null && more.includes(current)
  const expanded = open
  const { urgent, dot, label, tone } = urgentSummary(more, lines)
  const orderedMore = sortByAttention(more, lines)
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        aria-expanded={expanded}
        data-more-active={moreActive || undefined}
        aria-label={[
          "More",
          moreActive && current ? `${hubPlace(current).name} is open` : "",
          urgent.length ? `${urgent.length} places need attention` : "",
        ]
          .filter(Boolean)
          .join(", ")}
        onClick={onToggle}
        className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium whitespace-nowrap text-muted-foreground hover:bg-accent"
      >
        <span className="relative shrink-0">
          <LayoutGridIcon className="size-[18px]" aria-hidden />
          {!expanded && dot && (
            <span
              aria-hidden
              className={cn(
                "absolute -top-0.5 -right-1.5 size-2 rounded-full ring-1 ring-sidebar",
                dot,
              )}
            />
          )}
        </span>
        <span className="flex-1 truncate">More</span>
        {!expanded && label && (
          <span className={cn("text-xs font-medium whitespace-nowrap", TONE_CLASS[tone])}>
            {label}
          </span>
        )}
        <ChevronDownIcon
          aria-hidden
          className={cn("size-4 shrink-0 transition-transform", expanded && "rotate-180")}
        />
      </button>
      {expanded && (
        <div role="group" aria-label="More destinations" className="flex flex-col gap-1">
          {orderedMore.map((id) => {
            const { name, icon: Icon } = hubPlace(id)
            const on = id === current
            const L = lines[id]
            return (
              <button
                key={id}
                type="button"
                data-more-place={id}
                aria-label={L?.line ? `${name}: ${L.line}` : name}
                aria-current={on ? "page" : undefined}
                onClick={() => onGo(id)}
                className={cn(
                  "relative isolate flex h-11 items-center gap-3 rounded-xl px-3 text-left text-sm whitespace-nowrap",
                  on ? "font-semibold text-(--hub-fg)" : "font-medium hover:bg-accent",
                )}
              >
                {on && (
                  <span
                    data-side-active
                    aria-hidden
                    className="absolute inset-0 -z-10 rounded-xl bg-(--hub-soft)"
                  />
                )}
                <Icon className="size-[18px] shrink-0" aria-hidden />
                <span className="min-w-0 flex-1 truncate">{name}</span>
                {L?.dot && <span aria-hidden className="size-2 shrink-0 rounded-full bg-info" />}
                {L?.line && (
                  <span
                    className={cn(
                      "text-xs font-medium whitespace-nowrap",
                      TONE_CLASS[L.tone ?? "muted"],
                    )}
                  >
                    {L.line}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** Overflow button for the narrow tablet rail (and comparison wide stories). */
export function WideMoreButton({
  order,
  current,
  lines,
  open,
  onOpen,
  anchor,
  rail,
}: {
  order: readonly HubPlaceId[]
  current: HubPlaceId | null
  lines: Lines
  open: boolean
  onOpen: () => void
  anchor: RefObject<HTMLButtonElement | null>
  rail?: boolean
}) {
  const { more } = splitPlaces(order)
  const active = current !== null && more.includes(current)
  const { urgent, dot } = urgentSummary(more, lines)
  if (!more.length) return null
  return (
    <button
      type="button"
      ref={anchor}
      aria-haspopup="dialog"
      aria-expanded={open}
      data-more-active={active || undefined}
      aria-label={[
        "More",
        active && current ? `${hubPlace(current).name} is open` : "",
        urgent.length ? `${urgent.length} places need attention` : "",
      ]
        .filter(Boolean)
        .join(", ")}
      onClick={onOpen}
      className={cn(
        "relative flex shrink-0 items-center rounded-xl text-sm font-medium whitespace-nowrap",
        rail
          ? "h-14 w-16 flex-col justify-center gap-1 text-[11px]"
          : "h-11 w-full gap-3 px-3 text-left",
        open
          ? "bg-(--hub-soft) font-semibold text-(--hub-fg)"
          : "text-muted-foreground hover:bg-accent",
      )}
    >
      <span className="relative shrink-0">
        <LayoutGridIcon className={rail ? "size-5" : "size-[18px]"} aria-hidden />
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
      <span>More</span>
    </button>
  )
}

/** Instant pin/unpin + drag or arrow-key reorder. Changes apply immediately to this bot. */
function ReorderPlaces({
  order,
  onOrder,
  layout = "rows",
}: {
  order: readonly HubPlaceId[]
  onOrder: (next: HubPlaceId[]) => void
  layout?: MoreLayout | "sidebar"
}) {
  const sidebar = layout === "sidebar"
  const [carrying, setCarrying] = useState<HubPlaceId | null>(null)
  const [said, setSaid] = useState("")
  const root = useRef<HTMLDivElement>(null)
  const current = useRef(order)
  useEffect(() => {
    current.current = order
  }, [order])
  const touch = useRef<{
    id: HubPlaceId
    pointer: number
    x: number
    y: number
    active: boolean
    last?: HubPlaceId
  } | null>(null)
  const ignoreClickUntil = useRef(0)
  const { quick, more } = splitPlaces(order)
  const write = (next: HubPlaceId[], message: string) => {
    current.current = next
    onOrder(next)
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
    const next = moveNavigationPlace(current.current, held.id, current.current.indexOf(target))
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
    const next = pinned
      ? unpinNavigationPlace(current.current, id)
      : pinNavigationPlace(current.current, id)
    write(next, `${hubPlace(id).name} ${pinned ? "unpinned" : "pinned"}`)
    requestAnimationFrame(() =>
      root.current?.querySelector<HTMLButtonElement>(`[data-edit-place="${id}"]`)?.focus(),
    )
  }
  const tile = (id: HubPlaceId, shortcut: boolean) => {
    const name = hubPlace(id).name
    const vertical = !sidebar && (shortcut || layout === "tiles")
    const adaptive = !sidebar && !shortcut && layout === "rows"
    return (
      <button
        key={id}
        type="button"
        data-edit-place={id}
        aria-pressed={shortcut}
        aria-label={`${shortcut ? "Unpin" : "Pin"} ${name}`}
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
          const next = moveNavigationPlace(current.current, id, current.current.indexOf(id) + delta)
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
              ? cn(
                  "flex-col justify-center gap-2 p-2 px-1 text-[11px]",
                  shortcut ? "min-h-16" : "min-h-[82px]",
                )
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
              vertical && "absolute top-1.5 right-1.5",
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
          className={cn("grid", sidebar ? "grid-cols-1 gap-1" : "gap-1.5")}
          style={
            sidebar ? undefined : { gridTemplateColumns: `repeat(${quick.length}, minmax(0,1fr))` }
          }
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
              sidebar
                ? "grid-cols-1 gap-1"
                : layout === "tiles"
                  ? "grid-cols-3 gap-1.5"
                  : layout === "list"
                    ? "grid-cols-1 gap-1.5"
                    : "grid-cols-2 gap-1.5 @[540px]:grid-cols-6",
            )}
          >
            {more.map((id) => tile(id, false))}
          </div>
        </section>
      )}
      <span className="sr-only" aria-live="polite">
        {said}
      </span>
    </div>
  )
}

/** Anchored overflow panel for the narrow tablet rail (and comparison wide stories). */
function WidePlacesPopup({
  anchor,
  label,
  onClose,
  children,
  compact = false,
}: {
  anchor: RefObject<HTMLButtonElement | null>
  label: string
  onClose: () => void
  children: ReactNode
  compact?: boolean
}) {
  const [host, setHost] = useState<HTMLDivElement | null>(null)
  const { open, closing, onOpenChange } = useOverlayOpen(onClose)
  return (
    <div ref={setHost} className="contents" data-closing={closing || undefined}>
      <Popover.Root open={open} onOpenChange={onOpenChange}>
        <Popover.Portal container={host} keepMounted className="contents">
          <Popover.Positioner
            anchor={anchor}
            side="right"
            align="start"
            sideOffset={8}
            collisionPadding={8}
            positionMethod="fixed"
            className="z-40"
          >
            <Popover.Popup
              aria-label={label}
              initialFocus={true}
              finalFocus={anchor}
              className={cn(
                "m-menu flex max-h-[var(--available-height)] max-w-[calc(100vw-16px)] flex-col overflow-hidden rounded-2xl bg-popover shadow-xl ring-1 ring-border outline-none",
                compact ? "w-[264px]" : "w-[340px]",
              )}
            >
              {children}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </div>
  )
}

export function PlacesOverlay({
  order,
  current,
  lines,
  editing,
  onOrder,
  onEdit,
  onDoneEdit,
  onReset,
  canReset,
  onClose,
  onGo,
  anchor,
  variant = "sheet",
}: {
  order: readonly HubPlaceId[]
  current: HubPlaceId | null
  lines: Lines
  editing: boolean
  onOrder: (next: HubPlaceId[]) => void
  onEdit: () => void
  onDoneEdit: () => void
  onReset?: () => void
  canReset?: boolean
  onClose: () => void
  onGo: (id: HubPlaceId) => void
  anchor?: RefObject<HTMLButtonElement | null>
  variant?: PlacesVariant
}) {
  const phone = useDevice() === "phone"
  const { more } = splitPlaces(order)
  const inline = phone && variant === "dock"
  useOverlayLayer(inline, onClose)
  const inlinePanel = useRef<HTMLElement>(null)
  useEffect(() => {
    if (inline) inlinePanel.current?.focus()
  }, [inline, editing])
  const layout: MoreLayout =
    variant === "launcher" ? "tiles" : variant === "dock" && !phone ? "list" : "rows"
  const label = editing ? "Edit places" : "More"
  const content = (
    <>
      {phone && !inline && (
        <span aria-hidden className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-border" />
      )}
      <div className="flex shrink-0 items-center gap-1 px-4 pt-2 pb-2">
        <p className="min-w-0 flex-1 truncate font-semibold">{label}</p>
        {editing ? (
          <div className="flex items-center gap-1.5">
            {onReset && (
              <button
                type="button"
                disabled={!canReset}
                onClick={onReset}
                aria-label="Reset places to default"
                className="min-h-11 rounded-full px-3 text-sm font-medium whitespace-nowrap text-muted-foreground hover:bg-accent disabled:pointer-events-none disabled:opacity-40"
              >
                Reset
              </button>
            )}
            <button
              type="button"
              onClick={onDoneEdit}
              className="min-h-11 rounded-full bg-(--hub-soft) px-4 text-sm font-semibold whitespace-nowrap text-(--hub-fg)"
            >
              Done
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              aria-label="Edit places"
              onClick={onEdit}
              className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-accent"
            >
              <SlidersHorizontalIcon className="size-5" aria-hidden />
            </button>
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
              className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-accent"
            >
              <XIcon className="size-5" aria-hidden />
            </button>
          </>
        )}
      </div>
      {editing ? (
        <div className={cn("min-h-0 flex-1 overflow-y-auto", !inline && "pb-[var(--safe-bottom)]")}>
          <ReorderPlaces order={order} onOrder={onOrder} layout={layout} />
        </div>
      ) : (
        <div className={cn("min-h-0 flex-1 overflow-y-auto", !inline && "pb-[var(--safe-bottom)]")}>
          <MoreGrid ids={more} current={current} lines={lines} onGo={onGo} layout={layout} />
        </div>
      )}
    </>
  )
  return inline ? (
    <section
      ref={inlinePanel}
      tabIndex={-1}
      id="places-expanded-dock"
      aria-label={label}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation()
          onClose()
        }
      }}
      className={cn(
        "@container absolute inset-x-4 bottom-full z-20 mb-2 flex min-h-0 flex-col overflow-hidden rounded-[26px] bg-popover shadow-md ring-1 ring-border outline-none",
        editing ? "max-h-[min(56dvh,420px)]" : "max-h-[min(44dvh,320px)]",
      )}
    >
      {content}
    </section>
  ) : !phone && anchor ? (
    <WidePlacesPopup
      anchor={anchor}
      label={label}
      onClose={onClose}
      compact={variant === "dock" && !editing}
    >
      {content}
    </WidePlacesPopup>
  ) : (
    <SheetFrame label={label} onClose={onClose} className="min-h-0 overflow-hidden">
      {content}
    </SheetFrame>
  )
}
