/** Unified navigation proposal. Four shortcuts, one stable More control, no hidden gesture. */
import {
  ArrowDownIcon,
  ArrowUpIcon,
  LayoutGridIcon,
  PinIcon,
  SlidersHorizontalIcon,
} from "lucide-react"
import type { ReactNode } from "react"
import { cn } from "@/lib/utils"
import { QUICK_PLACES, moveNavigationPlace, splitPlaces } from "@/lib/places-navigation"
import { hubPlace, type HubPlaceId } from "./places"
import { TONE_CLASS, type PlaceLine } from "./menu-data"
import { SheetFrame, SheetHead } from "./sheets"
import { useDevice } from "./responsive"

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
}: {
  order: readonly HubPlaceId[]
  current: HubPlaceId
  lines: Lines
  onGo: (id: HubPlaceId) => void
  onMore: () => void
  moreOpen: boolean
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
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          data-more-active={moreActive || undefined}
          aria-label={[
            "More places",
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

function Footer({ children }: { children: ReactNode }) {
  return (
    <div className="flex shrink-0 items-center gap-2 border-t border-border px-4 pt-3 pb-[max(1rem,var(--safe-bottom))]">
      {children}
    </div>
  )
}

function EditRow({
  id,
  index,
  length,
  shortcut,
  onMove,
}: {
  id: HubPlaceId
  index: number
  length: number
  shortcut: boolean
  onMove: (id: HubPlaceId, to: number) => void
}) {
  const name = hubPlace(id).name
  return (
    <div className="flex min-h-14 min-w-0 items-center gap-2 border-b border-border/70 px-1">
      <PlaceIcon id={id} />
      <span className="min-w-0 flex-1 truncate text-sm font-medium">{name}</span>
      {!shortcut && (
        <button
          type="button"
          aria-label={`Make ${name} a shortcut`}
          onClick={() => onMove(id, QUICK_PLACES - 1)}
          className="flex min-h-11 shrink-0 items-center gap-1 rounded-full px-2 text-xs font-medium whitespace-nowrap text-(--hub-fg) hover:bg-accent"
        >
          <PinIcon className="size-3.5" aria-hidden />
          Pin
        </button>
      )}
      <button
        type="button"
        aria-label={`Move ${name} up`}
        disabled={index === 0}
        onClick={() => onMove(id, index - 1)}
        className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-accent disabled:opacity-30"
      >
        <ArrowUpIcon className="size-4" aria-hidden />
      </button>
      <button
        type="button"
        aria-label={`Move ${name} down`}
        disabled={index === length - 1}
        onClick={() => onMove(id, index + 1)}
        className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-accent disabled:opacity-30"
      >
        <ArrowDownIcon className="size-4" aria-hidden />
      </button>
    </div>
  )
}

/** A single overlay with two moments. Changing from More to Edit does not stack another drawer. */
export function PlacesOverlay({
  botName,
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
}: {
  botName: string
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
}) {
  const phone = useDevice() === "phone"
  const { more } = splitPlaces(order)
  const { quick: draftQuick, more: draftMore } = splitPlaces(draft)
  const move = (id: HubPlaceId, to: number) => onDraft(moveNavigationPlace(draft, id, to))
  return (
    <SheetFrame
      label={editing ? "Edit places" : "More places"}
      onClose={onClose}
      className="min-h-0 overflow-hidden"
    >
      {phone && (
        <span aria-hidden className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-border" />
      )}
      <div className="shrink-0 px-4 pt-2 pb-2">
        <SheetHead
          title={editing ? "Edit places" : "More places"}
          sub={editing ? `For ${botName} only` : botName}
          onClose={onClose}
        />
      </div>
      {editing ? (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3">
            <p className="pb-3 text-sm text-muted-foreground">
              {draftMore.length
                ? "The first four stay in the bottom bar. The rest are under More."
                : "These places fit in the bottom bar."}{" "}
              On larger screens, the same order appears in the sidebar.
            </p>
            <section aria-label="Shortcuts" className="flex flex-col">
              <h2 className="rounded-lg bg-muted px-2 py-1.5 text-xs font-semibold text-muted-foreground">
                Shortcuts · {draftQuick.length}
              </h2>
              {draftQuick.map((id, index) => (
                <EditRow
                  key={id}
                  id={id}
                  index={index}
                  length={draft.length}
                  shortcut
                  onMove={move}
                />
              ))}
            </section>
            {!!draftMore.length && (
              <section aria-label="Remaining places" className="mt-3 flex flex-col">
                <h2 className="rounded-lg bg-muted px-2 py-1.5 text-xs font-semibold text-muted-foreground">
                  Under More · {draftMore.length}
                </h2>
                {draftMore.map((id, index) => (
                  <EditRow
                    key={id}
                    id={id}
                    index={draftQuick.length + index}
                    length={draft.length}
                    shortcut={false}
                    onMove={move}
                  />
                ))}
              </section>
            )}
          </div>
          <Footer>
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
              Done
            </button>
          </Footer>
        </>
      ) : (
        <>
          <div
            aria-label="More destinations"
            className="grid min-h-0 grid-cols-2 gap-2 overflow-y-auto overscroll-contain px-4 pb-3"
          >
            {more.map((id) => {
              const active = id === current
              const name = hubPlace(id).name
              const line = lines[id]
              return (
                <button
                  key={id}
                  type="button"
                  data-more-place={id}
                  onClick={() => onGo(id)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-[68px] min-w-0 items-center gap-3 rounded-2xl p-3 text-left",
                    active
                      ? "bg-(--hub-soft) text-(--hub-fg) ring-1 ring-(--hub)/30"
                      : "bg-muted/55 hover:bg-accent",
                  )}
                >
                  <PlaceIcon id={id} line={line} size={22} />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-sm font-semibold wrap-anywhere">{name}</span>
                    {line?.line && (
                      <span
                        className={cn(
                          "text-xs leading-snug wrap-anywhere",
                          TONE_CLASS[line.tone ?? "muted"],
                        )}
                      >
                        {line.line}
                      </span>
                    )}
                  </span>
                </button>
              )
            })}
          </div>
          <Footer>
            <button
              type="button"
              onClick={onEdit}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-muted text-sm font-semibold whitespace-nowrap"
            >
              <SlidersHorizontalIcon className="size-4" aria-hidden />
              Edit places
            </button>
          </Footer>
        </>
      )}
    </SheetFrame>
  )
}
