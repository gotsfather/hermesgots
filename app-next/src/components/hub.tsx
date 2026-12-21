/**
 * A bot's hub, the frame every place in the redesign is drawn in, at whatever width it is given
 * (`responsive.tsx`).
 *
 * - On a phone: the floating header on top, the screen's own content scrolling under it, and at the
 *   bottom whatever docks there (the composer, a docked card, a selection bar) over the row of five
 *   places. Whatever the face opens, Roster, hangs from the face.
 * - On a tablet: the 80 px rail on the left, as the menu board's tablet frames draw it, and the
 *   screen in a 672 px column beside it with its dock under it. The rail names the places, so the row
 *   under the box goes.
 * - On a desktop: the docked 320 px sidebar, as the menu board's desktop frames draw it — the bot
 *   card, search, the places, Today or All, then Workshop pinned above you — and the same column. The card
 *   opens Roster beside the sidebar, where the phone's face opens it under the face.
 */
import { useLayoutEffect, useState, type ReactNode } from "react"

import { COLUMN, PAGE } from "@/lib/layout"
import { cn } from "@/lib/utils"
import type { Bot } from "./bots"
import { FloatingHeader } from "./floating-header"
import { HubScope } from "./hub-scope"
import { AWAY, PLACE_LINES, TODAY, type PlaceLine } from "./menu-data"
import { PlacesRow } from "./places-row"
import { normalizePlaceOrder, placeRow, type HubPlaceId } from "./places"
import type { LaterRow, Thread } from "./threads-data"
import { useDevice } from "./responsive"
import type { WorkshopProps } from "./workshop"
import {
  BotCard,
  PlaceList,
  Rail,
  SidebarFrame,
  SidebarThreads,
  ThreadGroups,
} from "./sidebar"

/** What the hub draws on every device. */
interface FrameProps {
  bot: Bot
  others?: number
  /** The place open now: Chat when left out, none (`null`) on a page with no place. */
  place?: HubPlaceId | null
  /** Roster, or anything else that hangs from the face, or on a wider screen from the bot card. */
  roster?: ReactNode
  rosterOpen?: boolean
  /** Where a wide screen's Roster opens: under the Chat face, or beside the sidebar or rail. */
  rosterAnchor?: "face" | "side"
  onFaceHold?: () => void
  onFaceTap?: () => void
  /** Opens Roster from the sidebar's bot card or the rail's face (or closes it while open). */
  onCard?: () => void
  dock?: ReactNode
  dockInert?: boolean
  /**
   * A bar of the screen's own floating over the top of its pane, such as an open thread's, with the
   * content scrolling under it. On a phone it takes the floating header's place.
   */
  head?: ReactNode
  /** Sheets, toasts, a drawer: anything drawn over the whole hub. */
  over?: ReactNode
  /** The compact pill the face wears on the main chat: what the bot is doing, or its name. */
  activity?: ReactNode
  /** The places built so far; every place when left out. A phone with one place has no row. */
  places?: readonly HubPlaceId[]
  /** The ten places in their arranged order: the first five draw as the page row. */
  order?: readonly HubPlaceId[]
  /** Writes a new ten-place order from the phone's editor. */
  onOrder?: (next: HubPlaceId[]) => void
  /** Optional navigation for the unified Places proposal. The existing row is the default. */
  placesDock?: ReactNode
  /** Overflow trigger beside the unified wide navigation list. */
  placesOverflow?: ReactNode
  onEditPlaces?: () => void
  editingPlaces?: boolean
  onResetPlaces?: () => void
  canResetPlaces?: boolean
  lines?: Partial<Record<HubPlaceId, PlaceLine>>
  onGo?: (place: HubPlaceId) => void
  onSearch?: () => void
  /** Leaves out search, the threads list and Profile while none is built. */
  noSearch?: boolean
  noThreads?: boolean
  noProfile?: boolean
  /** A real bot's threads, for the sidebar's Today and All; the mock's lists without them. */
  threads?: SideThreads
  /** The Workshop screen this is, if any; `false` while no Workshop screen is built. */
  workshop?: WorkshopProps | false
  /** The sidebar's foot: a new side thread, a new code session, and Settings. */
  onNewThread?: () => void
  onNewCode?: () => void
  onSettings?: () => void
  /**
   * A screen wider than the 672 px column, on a tablet or desktop: one that scrolls as a whole, or
   * one that fills the pane and scrolls its own parts. It lays out its own gutters.
   */
  wide?: "scroll" | "fill"
  /** Beside the column on a tablet or desktop, such as a coding session's work. */
  aside?: ReactNode
  children: ReactNode
  className?: string
}

/** What only a phone's hub draws: the floating header's own states and the count on its menu. */
interface PhoneProps {
  /** This bot's threads and sessions waiting on the reader, on the menu button's corner. */
  waiting?: number
  /** Unread runs that ended elsewhere in this bot, counted with the waits on the menu button. */
  unread?: number
  holding?: boolean
  onMenu?: () => void
  /** Hides the phone's floating header, for a screen with a bar of its own. */
  bare?: boolean
  /** Hides the row of places, for a screen one step off the hub. */
  noRow?: boolean
  /** Draws the places editor open, for a story's moment. */
  placesEditing?: boolean
}

export interface SideThreads {
  rows: Thread[]
  later?: LaterRow[]
  current?: string
  onOpen: (t: Thread) => void
  onLater?: (r: LaterRow) => void
}

type HubProps = FrameProps & PhoneProps

export function Hub(props: HubProps) {
  const device = useDevice()
  return device === "phone" ? (
    <PhoneHub {...props} />
  ) : (
    <WideHub {...props} rail={device === "tablet"} />
  )
}

function PhoneHub({
  bot,
  others = 0,
  place = "chat",
  waiting,
  unread,
  roster,
  rosterOpen,
  holding,
  onFaceHold,
  onFaceTap,
  onMenu,
  dock,
  dockInert,
  head,
  over,
  activity,
  bare,
  noRow,
  places,
  order = normalizePlaceOrder(undefined),
  onOrder,
  lines,
  placesEditing,
  placesDock,
  onGo,
  onSearch,
  noSearch,
  noProfile,
  children,
  className,
}: HubProps) {
  const [top, headHeight] = useHeight()
  const [foot, footHeight] = useHeight()
  const [arranging, setArranging] = useState(!!placesEditing)
  const row = (!noRow || arranging) && (placesDock != null || !places || places.length > 1)
  const ordered = normalizePlaceOrder(order)
  return (
    <HubScope
      bot={bot}
      className={cn(
        "relative flex size-full flex-col overflow-hidden bg-background text-foreground",
        className,
      )}
    >
      {head && (
        <div ref={top} className="m-head pointer-events-none absolute inset-x-0 top-0 z-20">
          {head}
        </div>
      )}
      {!bare && !head && (
        <FloatingHeader
          className="m-head"
          bot={bot}
          others={others}
          waiting={waiting}
          unread={unread}
          open={rosterOpen}
          holding={holding}
          onFaceHold={onFaceHold}
          onFaceTap={onFaceTap}
          onMenu={onMenu}
          onSearch={onSearch}
          activity={activity}
          noSearch={noSearch}
          noProfile={noProfile}
        >
          {roster}
        </FloatingHeader>
      )}
      {(bare || head) && (
        // A screen that draws no header of its own still opens Roster from the menu's bot card: it
        // takes the top.
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20">
          <div className="pointer-events-auto absolute top-[calc(var(--safe-top)+8px)] left-1/2 -translate-x-1/2">
            {roster}
          </div>
        </div>
      )}
      <main
        className={cn(
          "m-page min-h-0 flex-1 overflow-y-auto px-4 [scrollbar-gutter:stable]",
          head
            ? ""
            : bare
              ? "pt-[calc(var(--safe-top)+1rem)]"
              : activity
                ? "pt-[calc(var(--safe-top)+118px)]"
                : "pt-[calc(var(--safe-top)+94px)]",
        )}
        // The box and the row float over the page's end, as the header floats over its top: the page
        // scrolls under both, and its last line still clears them.
        style={{
          paddingBottom: footHeight + 16,
          scrollPaddingBottom: footHeight + 16,
          ...(head ? { paddingTop: headHeight + 8, scrollPaddingTop: headHeight } : {}),
        }}
      >
        {children}
      </main>
      <div
        ref={foot}
        className="m-foot pointer-events-none absolute inset-x-0 bottom-0 z-10 pb-[var(--safe-bottom)]"
      >
        {(dock || row) && (
          <div
            aria-hidden
            className="absolute inset-x-0 -top-6 bottom-0 bg-linear-to-t from-background via-background/90 to-transparent"
          />
        )}
        <div className="pointer-events-auto relative">
          {dock && <div className="pb-2" inert={dockInert}>{dock}</div>}
          {row &&
            (placesDock ?? (
              <PlacesRow
                current={place}
                places={places}
                order={ordered}
                lines={lines}
                onOrder={onOrder}
                initialEditing={placesEditing}
                onEditingChange={setArranging}
                onGo={onGo}
                className={cn(!dock && "mt-3")}
              />
            ))}
        </div>
      </div>
      {over}
    </HubScope>
  )
}

function WideHub({
  bot,
  others = 0,
  place = "chat",
  roster,
  rosterOpen,
  rosterAnchor = "side",
  onFaceHold,
  onFaceTap,
  onCard,
  dock,
  head,
  over,
  places,
  placesOverflow,
  onEditPlaces,
  editingPlaces,
  onResetPlaces,
  canResetPlaces,
  order = normalizePlaceOrder(undefined),
  lines = PLACE_LINES,
  onGo,
  onSearch,
  noSearch,
  noThreads,
  threads,
  workshop,
  onNewThread,
  onNewCode,
  onSettings,
  wide,
  aside,
  children,
  className,
  rail,
}: FrameProps & { rail: boolean }) {
  // A click on the card does what the phone's hold does, and with Roster open what its tap does.
  const card = rosterOpen ? (onFaceTap ?? onFaceHold) : (onCard ?? onFaceHold ?? onFaceTap)
  const homeRow = placeRow(normalizePlaceOrder(order), 0)
  const shown = places ?? homeRow
  return (
    <HubScope
      bot={bot}
      className={cn(
        "relative flex size-full overflow-hidden bg-background pt-[var(--safe-top)] pb-[var(--safe-bottom)] text-foreground",
        className,
      )}
    >
      {rail ? (
        <Rail
          bot={bot}
          current={place ?? undefined}
          lines={lines}
          places={shown}
          overflow={placesOverflow}
          onEditPlaces={onEditPlaces}
          onGo={onGo}
          onFace={card}
          faceOpen={rosterOpen}
          workshop={workshop}
          onNewThread={onNewThread}
          onNewCode={onNewCode}
          onSettings={onSettings}
          onSearch={onSearch}
        />
      ) : (
        <SidebarFrame
          workshop={workshop}
          onNewThread={onNewThread}
          onNewCode={onNewCode}
          onSettings={onSettings}
          onSearch={noSearch ? undefined : onSearch}
        >
          <BotCard bot={bot} others={others} open={rosterOpen} onClick={card} />
          <PlaceList
            current={place ?? undefined}
            lines={lines}
            places={shown}
            overflow={placesOverflow}
            onGo={onGo}
            onEditPlaces={onEditPlaces}
            editingPlaces={editingPlaces}
            onResetPlaces={onResetPlaces}
            canResetPlaces={canResetPlaces}
          />
          {!noThreads &&
            (threads ? (
              <SidebarThreads {...threads} />
            ) : (
              // A bot that is away has only its last day to show.
              <ThreadGroups groups={bot.presence === "offline" ? AWAY : TODAY} />
            ))}
        </SidebarFrame>
      )}
      <WideColumn
        dock={dock}
        head={head}
        wide={wide}
        beside={Boolean(aside)}
        roster={rosterAnchor === "face" ? roster : undefined}
        rosterOpen={rosterOpen}
      >
        {children}
      </WideColumn>
      {aside}
      {roster && rosterAnchor !== "face" && (
        <div
          data-roster-at="side"
          className={cn(
            "absolute top-[calc(var(--safe-top)+0.75rem)] z-30",
            rail ? "left-[92px]" : "left-[332px]",
          )}
        >
          {roster}
        </div>
      )}
      {over}
    </HubScope>
  )
}

/**
 * A wide screen's column beside the rail or sidebar: the content scrolling in the app's 672 px column,
 * and whatever docks under it in the same column with its gutters outside (`@/lib/layout`).
 */
export function WideColumn({
  dock,
  head,
  wide,
  beside,
  roster,
  rosterOpen,
  children,
}: {
  dock?: ReactNode
  head?: ReactNode
  wide?: "scroll" | "fill"
  /**
   * Something stands beside the column, such as a thread's work: the column then keeps to its own
   * 720 px (672 and its gutters) and leaves the rest of the pane to it.
   */
  beside?: boolean
  /** Drawn under the Chat face, centered in the column, with its notch pointing up. */
  roster?: ReactNode
  /** Roster is open, so it sits just under the face and the status pill folds away. */
  rosterOpen?: boolean
  children: ReactNode
}) {
  const [top, headHeight] = useHeight()
  const under = head ? { paddingTop: headHeight + 8, scrollPaddingTop: headHeight } : undefined
  return (
    <div
      className={cn(
        "relative flex min-h-0 min-w-0 flex-col",
        beside ? "flex-[1_1_720px]" : "flex-1",
      )}
    >
      {head && (
        <div ref={top} className="m-head pointer-events-none absolute inset-x-0 top-0 z-20">
          {head}
        </div>
      )}
      {roster && (
        <div
          data-roster-at="face"
          className={cn(
            "pointer-events-auto absolute left-1/2 z-30 -translate-x-1/2 transition-[top] duration-[var(--dur-short4)] motion-reduce:transition-none",
            rosterOpen
              ? "top-[94px] ease-[var(--ease-emphasized-decelerate)]"
              : "top-[118px] ease-[var(--ease-emphasized-accelerate)]",
          )}
        >
          {roster}
        </div>
      )}
      {wide ? (
        <main
          className={cn(
            "m-page min-h-0 flex-1 [scrollbar-gutter:stable]",
            wide === "fill" ? "flex flex-col overflow-hidden" : "overflow-y-auto",
          )}
          style={under}
        >
          {children}
        </main>
      ) : (
        <main className="m-page min-h-0 flex-1 overflow-y-auto px-6 pt-6 pb-4 [scrollbar-gutter:stable]" style={under}>
          <div className={COLUMN}>{children}</div>
        </main>
      )}
      {dock && <div className={cn(PAGE, "pb-4")}>{dock}</div>}
    </div>
  )
}

/** A short note at the bottom of the screen, as the app's toasts are. */
export function Toast({ children }: { children: ReactNode }) {
  return (
    <p
      role="status"
      className="absolute inset-x-0 bottom-36 z-40 mx-auto w-max max-w-[340px] rounded-full bg-foreground px-4 py-2 text-center text-sm text-background shadow-lg"
    >
      {children}
    </p>
  )
}

/** How tall an element is drawn, kept current as it grows and shrinks. */
function useHeight() {
  const [el, setEl] = useState<HTMLElement | null>(null)
  const [height, setHeight] = useState(0)
  // A watcher reports an element's size as soon as it starts watching, and on each change after.
  useLayoutEffect(() => {
    if (!el || typeof ResizeObserver === "undefined") return
    const watch = new ResizeObserver(() => setHeight(el.offsetHeight))
    watch.observe(el)
    return () => watch.disconnect()
  }, [el])
  return [setEl, el ? height : 0] as const
}
