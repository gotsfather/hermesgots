/** Unified navigation proposal. Four shortcuts, one stable More control, no hidden gesture. */
import { GripVerticalIcon, LayoutGridIcon, SlidersHorizontalIcon, XIcon } from "lucide-react"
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
import { moveNavigationPlace, splitPlaces } from "@/lib/places-navigation"
import { hubPlace, type HubPlaceId } from "./places"
import type { PlaceLine } from "./menu-data"
import { SheetFrame } from "./sheets"
import { useOverlayOpen } from "./overlay"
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
}: {
  order: readonly HubPlaceId[]
  current: HubPlaceId
  lines: Lines
  onGo: (id: HubPlaceId) => void
  onMore: () => void
  moreOpen: boolean
  inline?: boolean
  moreRef?: RefObject<HTMLButtonElement | null>
}) {
  const { quick, more } = splitPlaces(order)
  const moreActive = more.includes(current)
  const urgent = more.filter(
    (id) => lines[id]?.tone === "danger" || lines[id]?.tone === "info" || lines[id]?.dot,
  )
  const moreDot = urgent.some((id) => lines[id]?.tone === "danger")
    ? "bg-destructive"
    : urgent.length
      ? "bg-info"
      : undefined
  return (
    <nav
      aria-label="Quick places"
      className="mx-2 mb-2 grid h-[60px] gap-0.5"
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
              "flex h-full min-w-0 flex-col items-center justify-center gap-1 rounded-full text-[11px] font-medium whitespace-nowrap focus-visible:ring-2 focus-visible:ring-ring",
              active
                ? "bg-(--hub-soft) font-semibold text-(--hub-fg)"
                : "text-muted-foreground hover:bg-accent",
            )}
          >
            <PlaceIcon id={id} line={line} />
            <span className="max-w-full truncate">{name}</span>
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
            moreActive ? `${hubPlace(current).name} is open` : "",
            urgent.length ? `${urgent.length} places need attention` : "",
          ]
            .filter(Boolean)
            .join(", ")}
          onClick={onMore}
          className={cn(
            "flex h-full min-w-0 flex-col items-center justify-center gap-1 rounded-full text-[11px] font-medium whitespace-nowrap focus-visible:ring-2 focus-visible:ring-ring",
            moreActive || moreOpen
              ? "bg-(--hub-soft) font-semibold text-(--hub-fg)"
              : "text-muted-foreground hover:bg-accent",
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
          <span>More</span>
        </button>
      )}
    </nav>
  )
}

/** More shows only names and attention dots, not a second line of status text. */
function MoreGrid({
  ids,
  current,
  lines,
  onGo,
  layout = "rows",
}: {
  ids: readonly HubPlaceId[]
  current: HubPlaceId
  lines: Lines
  onGo: (id: HubPlaceId) => void
  layout?: MoreLayout
}) {
  return (
    <div
      aria-label="More destinations"
      className={cn(
        "grid min-h-0 gap-1 overflow-y-auto overscroll-contain px-3 pb-3",
        layout === "tiles"
          ? "grid-cols-3 gap-2"
          : layout === "list"
            ? "grid-cols-1"
            : "grid-cols-2",
      )}
    >
      {ids.map((id) => {
        const active = id === current
        const name = hubPlace(id).name
        const line = lines[id]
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
                ? "min-h-[82px] flex-col justify-center gap-2 bg-muted/55 px-1 py-2 text-xs"
                : "min-h-12 gap-3 px-3 py-2 text-left text-sm",
              active ? "bg-(--hub-soft) font-semibold text-(--hub-fg)" : "hover:bg-accent",
            )}
          >
            <PlaceIcon id={id} line={line} size={layout === "tiles" ? 25 : 20} />
            <span className={cn("max-w-full min-w-0 truncate", layout !== "tiles" && "flex-1")}>
              {name}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** Same overflow panel, anchored to the desktop/tablet More button. */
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
  current: HubPlaceId
  lines: Lines
  open: boolean
  onOpen: () => void
  anchor: RefObject<HTMLButtonElement | null>
  rail?: boolean
}) {
  const { more } = splitPlaces(order)
  const active = more.includes(current)
  const urgent = more.filter(
    (id) => lines[id]?.tone === "danger" || lines[id]?.tone === "info" || lines[id]?.dot,
  )
  const dot = urgent.some((id) => lines[id]?.tone === "danger")
    ? "bg-destructive"
    : urgent.length
      ? "bg-info"
      : undefined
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
        active ? `${hubPlace(current).name} is open` : "",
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
        active || open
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

/** Reorder the same tiles, with shortcuts revealed at the top. Drag to move, or tap two
 * to swap (a one-handed/accessibility alternative); arrow keys work on focused tiles. */
function ReorderPlaces({
  draft,
  onDraft,
  layout = "rows",
}: {
  draft: readonly HubPlaceId[]
  onDraft: (next: HubPlaceId[]) => void
  layout?: MoreLayout
}) {
  const [picked, setPicked] = useState<HubPlaceId | null>(null)
  const [carrying, setCarrying] = useState<HubPlaceId | null>(null)
  const [said, setSaid] = useState("")
  const root = useRef<HTMLDivElement>(null)
  const current = useRef(draft)
  current.current = draft
  const touch = useRef<{
    id: HubPlaceId
    pointer: number
    x: number
    y: number
    active: boolean
    last?: HubPlaceId
  } | null>(null)
  const ignoreClickUntil = useRef(0)
  const { quick, more } = splitPlaces(draft)
  const write = (next: HubPlaceId[], id: HubPlaceId) => {
    current.current = next
    onDraft(next)
    setSaid(`${hubPlace(id).name} moved to position ${next.indexOf(id) + 1}`)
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
      setPicked(null)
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
    write(moveNavigationPlace(current.current, held.id, current.current.indexOf(target)), held.id)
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
  const select = (id: HubPlaceId) => {
    if (performance.now() < ignoreClickUntil.current) return
    if (!picked) {
      setPicked(id)
      setSaid(`${hubPlace(id).name} selected. Tap another place to swap.`)
      return
    }
    if (picked !== id) {
      const next = [...current.current]
      const a = next.indexOf(picked),
        b = next.indexOf(id)
      if (a >= 0 && b >= 0) {
        ;[next[a], next[b]] = [next[b]!, next[a]!]
        write(next, picked)
      }
    }
    setPicked(null)
  }
  const tile = (id: HubPlaceId, shortcut: boolean) => {
    const name = hubPlace(id).name
    const focused = picked === id
    const vertical = shortcut || layout === "tiles"
    return (
      <button
        key={id}
        type="button"
        data-edit-place={id}
        aria-pressed={focused}
        aria-label={`Reorder ${name}, position ${draft.indexOf(id) + 1}`}
        onPointerDown={(e) => begin(id, e)}
        onClick={() => select(id)}
        onKeyDown={(e) => {
          const delta =
            e.key === "ArrowLeft" || e.key === "ArrowUp"
              ? -1
              : e.key === "ArrowRight" || e.key === "ArrowDown"
                ? 1
                : 0
          if (!delta) return
          e.preventDefault()
          write(moveNavigationPlace(current.current, id, current.current.indexOf(id) + delta), id)
          requestAnimationFrame(() =>
            root.current?.querySelector<HTMLButtonElement>(`[data-edit-place="${id}"]`)?.focus(),
          )
        }}
        className={cn(
          "relative flex min-w-0 cursor-grab touch-none items-center gap-2 rounded-xl bg-muted/60 p-2 text-sm font-medium select-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing",
          vertical
            ? cn("flex-col justify-center px-1 text-[11px]", shortcut ? "min-h-16" : "min-h-[82px]")
            : "min-h-12 px-3 text-left",
          focused && "bg-(--hub-soft) text-(--hub-fg) ring-2 ring-(--hub)",
          carrying === id && "opacity-55 ring-2 ring-(--hub)",
        )}
      >
        <PlaceIcon id={id} />
        <span className={cn("min-w-0 truncate", !vertical && "flex-1")}>{name}</span>
        <GripVerticalIcon
          aria-hidden
          className={cn(
            "size-3.5 shrink-0 text-muted-foreground/65",
            vertical && "absolute top-1 right-1",
          )}
        />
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
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3"
    >
      <p className="px-1 pb-3 text-xs text-muted-foreground">
        Drag to reorder, or tap two places to swap.
      </p>
      <section aria-label="Shortcuts" className="flex flex-col gap-2">
        <h2 className="px-1 text-xs font-semibold text-muted-foreground">Shortcuts</h2>
        <div
          className="grid gap-1.5"
          style={{ gridTemplateColumns: `repeat(${quick.length}, minmax(0,1fr))` }}
        >
          {quick.map((id) => tile(id, true))}
        </div>
      </section>
      {!!more.length && (
        <section aria-label="Remaining places" className="mt-4 flex flex-col gap-2">
          <h2 className="px-1 text-xs font-semibold text-muted-foreground">More</h2>
          <div
            className={cn(
              "grid gap-1.5",
              layout === "tiles"
                ? "grid-cols-3"
                : layout === "list"
                  ? "grid-cols-1"
                  : "grid-cols-2",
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

/** One overlay with two moments. The larger-screen version is anchored next to More, not a second sidebar. */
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
  draft,
  onDraft,
  onEdit,
  onSave,
  onClose,
  onGo,
  anchor,
  variant = "sheet",
}: {
  order: readonly HubPlaceId[]
  current: HubPlaceId
  lines: Lines
  editing: boolean
  draft: readonly HubPlaceId[]
  onDraft: (next: HubPlaceId[]) => void
  onEdit: () => void
  onSave: () => void
  onClose: () => void
  onGo: (id: HubPlaceId) => void
  anchor?: RefObject<HTMLButtonElement | null>
  variant?: PlacesVariant
}) {
  const phone = useDevice() === "phone"
  const { more } = splitPlaces(order)
  const inline = phone && variant === "dock"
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
      <div className="flex shrink-0 items-center gap-0.5 px-4 pt-2 pb-2">
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{label}</p>
          {editing && <p className="text-xs text-muted-foreground">For this bot only</p>}
        </div>
        {!editing && (
          <button
            type="button"
            aria-label="Edit places"
            onClick={onEdit}
            className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-accent"
          >
            <SlidersHorizontalIcon className="size-5" aria-hidden />
          </button>
        )}
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-accent"
        >
          <XIcon className="size-5" aria-hidden />
        </button>
      </div>
      {editing ? (
        <>
          <ReorderPlaces draft={draft} onDraft={onDraft} layout={layout} />
          <div
            className={cn(
              "flex shrink-0 items-center gap-2 border-t border-border px-3 pt-3",
              inline ? "pb-3" : "pb-[max(1rem,var(--safe-bottom))]",
            )}
          >
            <button
              type="button"
              onClick={onClose}
              className="h-11 flex-1 rounded-full bg-muted font-semibold whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onSave}
              className="h-11 flex-1 rounded-full bg-foreground font-semibold whitespace-nowrap text-background"
            >
              Save
            </button>
          </div>
        </>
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
        "mx-2 mb-2 flex min-h-0 flex-col overflow-hidden rounded-2xl bg-popover shadow-md ring-1 ring-border outline-none",
        editing ? "max-h-[min(60dvh,480px)]" : "max-h-[min(44dvh,320px)]",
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
