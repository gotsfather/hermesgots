/** Storybook-only unified navigation, with a different editable order for each sample bot. */
import { useRef, useState } from "react"
import { BOTS, botById } from "./bots"
import { ChatLog } from "./chat-screen"
import { chatSeed } from "./chat-seed"
import { Composer } from "./composer"
import { Hub } from "./hub"
import { PLACE_LINES, TODAY } from "./menu-data"
import { PageTitle } from "./page-frame"
import { PhoneMenuDrawer } from "./phone-drawer"
import { DEFAULT_PLACE_ORDER, hubPlace, normalizePlaceOrder, type HubPlaceId } from "./places"
import {
  DesktopMoreSection,
  PlacesDock,
  PlacesOverlay,
  WideMoreButton,
  type PlacesVariant,
} from "./places-navigation"
import { splitPlaces } from "@/lib/places-navigation"
import { useDevice } from "./responsive"
import { Roster } from "./roster"
import { BotCard, SidebarFoot, ThreadGroups } from "./sidebar"

export type PlacesStart =
  | "phone"
  | "more"
  | "edit"
  | "coding"
  | "research"
  | "work"
  | "sidebar"
  | "rail"
  | "sidebar-more"
  | "rail-more"
  | "selected-more"
  | "selected-edit"
  | "launcher"
  | "launcher-edit"
  | "expanded-dock"
  | "expanded-dock-edit"
const LINES = { ...PLACE_LINES, shelf: { ...PLACE_LINES.shelf, dot: true } }
const bots = [BOTS[0], botById("coder"), botById("scout"), botById("courier")]
const sampleOrders: Record<string, HubPlaceId[]> = {
  hermes: [...DEFAULT_PLACE_ORDER],
  coder: normalizePlaceOrder(["chat", "threads", "code", "projects"]),
  scout: normalizePlaceOrder(["research", "chat", "shelf", "threads"]),
  courier: normalizePlaceOrder(["chat", "code", "meetings", "threads"]),
}

const previews: Record<Exclude<HubPlaceId, "chat" | "threads">, string[]> = {
  canvas: ["Weekly planner", "Habit tracker", "Shopping list", "Agent pulse"],
  research: ["Compare and decide", "Learn and understand", "Verify a claim"],
  meetings: ["Product planning", "Weekly team sync"],
  shelf: ["Saved articles", "Reading list"],
  projects: ["Gots app", "Home server"],
  code: ["Gots app", "Fix the router's DNS", "Review changes"],
  routines: ["Watch Lisbon fares", "Daily briefing"],
  rooms: ["Project room"],
}

function DestinationPreview({ place, bot }: { place: HubPlaceId; bot: string }) {
  if (place === "chat") return <ChatLog items={chatSeed("talk", bot).items} botName={bot} />
  const { name, icon: Icon } = hubPlace(place)
  return (
    <div className="mx-auto flex w-full max-w-[672px] flex-col gap-4 pt-3">
      <PageTitle title={name} sub={PLACE_LINES[place].line || `${bot}’s ${name.toLowerCase()}`} />
      {place === "threads" ? (
        <ThreadGroups groups={TODAY} />
      ) : (
        previews[place].map((item) => (
          <div key={item} className="flex min-h-16 items-center gap-3 rounded-2xl bg-muted/50 p-4">
            <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            <span className="font-medium">{item}</span>
          </div>
        ))
      )}
    </div>
  )
}

export function PlacesNavigationScreen({
  start = "phone",
  variant: requestedVariant,
}: {
  start?: PlacesStart
  variant?: PlacesVariant | "selected"
}) {
  const device = useDevice()
  const phone = device === "phone"
  const desktop = device === "desktop"
  const selection =
    requestedVariant ??
    (start === "more" || start === "edit"
      ? "sheet"
      : start === "launcher" || start === "launcher-edit"
        ? "launcher"
        : start === "expanded-dock" || start === "expanded-dock-edit"
          ? "dock"
          : "selected")
  const variant = selection === "selected" ? (phone ? "dock" : "sheet") : selection
  const desktopInline = desktop && selection === "selected"
  const [botId, setBotId] = useState(
    start === "coding"
      ? "coder"
      : start === "research"
        ? "scout"
        : start === "work"
          ? "courier"
          : "hermes",
  )
  const [orders, setOrders] = useState(sampleOrders)
  const [place, setPlace] = useState<HubPlaceId>(
    start === "research" ? "research" : start === "work" ? "meetings" : "chat",
  )
  const [overlay, setOverlay] = useState<"more" | "edit" | "menu" | "">(
    ["more", "sidebar-more", "rail-more", "selected-more", "launcher", "expanded-dock"].includes(
      start,
    )
      ? "more"
      : ["edit", "selected-edit", "launcher-edit", "expanded-dock-edit"].includes(start)
        ? "edit"
        : "",
  )
  const [roster, setRoster] = useState(false)
  const bot = botById(botId)
  const order = orders[botId] ?? [...DEFAULT_PLACE_ORDER]
  const anchor = useRef<HTMLButtonElement | null>(null)
  const inlineMoreRef = useRef<HTMLButtonElement | null>(null)
  const { quick, more } = splitPlaces(order)
  const expanded = overlay === "more" || overlay === "edit"
  const inline = phone && variant === "dock"
  const updateOrder = (next: HubPlaceId[]) => setOrders((old) => ({ ...old, [botId]: next }))
  const close = () => {
    setOverlay("")
    if (inline && expanded) requestAnimationFrame(() => inlineMoreRef.current?.focus())
  }
  const edit = () => setOverlay("edit")
  const doneEdit = () => {
    if (desktopInline) setOverlay("more")
    else close()
  }
  const go = (id: HubPlaceId) => {
    setPlace(id)
    if (!desktopInline) close()
    else if (overlay === "edit") setOverlay("more")
    setRoster(false)
  }
  const switchBot = (id: string) => {
    setBotId(id)
    setPlace(orders[id]?.[0] ?? "chat")
    setRoster(false)
    close()
  }
  const canReset =
    order.length !== DEFAULT_PLACE_ORDER.length ||
    order.some((id, index) => id !== DEFAULT_PLACE_ORDER[index])
  const resetOrder = () => updateOrder([...DEFAULT_PLACE_ORDER])
  const navigationOverlay =
    expanded && !desktopInline ? (
      <PlacesOverlay
        variant={variant}
        order={order}
        current={place}
        lines={LINES}
        anchor={!phone && more.length > 0 ? anchor : undefined}
        editing={overlay === "edit"}
        onOrder={updateOrder}
        onEdit={edit}
        onDoneEdit={doneEdit}
        onReset={resetOrder}
        canReset={canReset}
        onGo={go}
        onClose={close}
      />
    ) : null
  const desktopEditing = desktopInline && overlay === "edit"
  return (
    <Hub
      bot={bot}
      place={place}
      order={order}
      places={desktopEditing ? [] : phone ? order : quick}
      lines={LINES}
      placesOverflow={
        !phone && more.length > 0 ? (
          desktopInline ? (
            <DesktopMoreSection
              order={order}
              current={place}
              lines={LINES}
              open={overlay === "more"}
              editing={desktopEditing}
              onToggle={() => setOverlay((v) => (v === "more" ? "" : "more"))}
              onGo={go}
              onOrder={updateOrder}
            />
          ) : (
            <WideMoreButton
              order={order}
              current={place}
              lines={LINES}
              open={overlay === "more" || overlay === "edit"}
              onOpen={() => setOverlay((v) => (v === "more" || v === "edit" ? "" : "more"))}
              anchor={anchor}
              rail={device === "tablet"}
            />
          )
        ) : undefined
      }
      workshop={false}
      onGo={go}
      onEditPlaces={
        desktopInline
          ? () => setOverlay((v) => (v === "edit" ? "" : "edit"))
          : more.length === 0
            ? edit
            : undefined
      }
      editingPlaces={desktopEditing}
      onResetPlaces={desktopInline ? resetOrder : undefined}
      canResetPlaces={canReset}
      onMenu={() => setOverlay("menu")}
      activity={
        <span className="rounded-full bg-background/85 px-3 py-1 text-xs font-semibold ring-1 ring-border">
          {bot.name}
        </span>
      }
      noProfile
      rosterOpen={roster}
      onFaceTap={() => setRoster((v) => !v)}
      onFaceHold={() => setRoster((v) => !v)}
      onCard={() => setRoster((v) => !v)}
      roster={
        roster ? (
          <Roster
            bots={bots}
            current={bot}
            recent={bots.map((b) => b.id)}
            noArrow={!phone}
            noManage
            onPick={(b) => switchBot(b.id)}
            onClose={() => setRoster(false)}
          />
        ) : null
      }
      dock={
        place === "chat" ? (
          <div inert={inline && expanded ? true : undefined}>
            <Composer botName={bot.name} value="" />
          </div>
        ) : undefined
      }
      placesDock={
        <div className="relative">
          {inline && navigationOverlay}
          <PlacesDock
            order={order}
            current={place}
            lines={LINES}
            onGo={go}
            onMore={() => setOverlay(inline && expanded ? "" : "more")}
            moreOpen={expanded}
            inline={inline}
            moreRef={inlineMoreRef}
          />
        </div>
      }
      over={
        overlay === "menu" && phone ? (
          <PhoneMenuDrawer onClose={close}>
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
              <BotCard
                bot={bot}
                onClick={() => {
                  close()
                  setRoster(true)
                }}
              />
              <ThreadGroups groups={TODAY} />
            </div>
            <SidebarFoot workshop={false} />
          </PhoneMenuDrawer>
        ) : !inline ? (
          navigationOverlay
        ) : null
      }
    >
      <DestinationPreview place={place} bot={bot.name} />
    </Hub>
  )
}
