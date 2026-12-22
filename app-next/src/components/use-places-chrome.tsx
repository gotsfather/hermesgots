import { useRef, useState } from "react"

import { DEFAULT_PLACE_ORDER, isDefaultPlaceOrder, type HubPlaceId } from "@/lib/place-order"
import { splitPlaces } from "@/lib/places-navigation"
import type { PlaceLine } from "./menu-data"
import {
  DesktopMoreSection,
  PlacesDock,
  PlacesPushPanel,
  WideMoreButton,
} from "./places-navigation"
import { useDevice } from "./responsive"

type Mode = "more" | "edit"

/** All hub surfaces use the shipping Places controls; Storybook omits persistence. */
export function usePlacesChrome({
  current,
  lines,
  order: stored,
  onOrder,
  onGo,
  scope,
  initial,
  noRow,
}: {
  current: HubPlaceId | null
  lines: Partial<Record<HubPlaceId, PlaceLine>>
  order?: readonly HubPlaceId[]
  onOrder?: (next: HubPlaceId[]) => void
  onGo?: (next: HubPlaceId) => void
  scope: string
  initial?: Mode
  noRow?: boolean
}) {
  const device = useDevice()
  const key = `${device}:${scope}`
  const [sample, setSample] = useState<readonly HubPlaceId[]>(DEFAULT_PLACE_ORDER)
  const order = stored ?? sample
  const save = onOrder ?? setSample
  const { quick, more } = splitPlaces(order)
  const [panel, setPanel] = useState<{ key: string; mode: Mode } | undefined>(
    initial ? { key, mode: initial } : undefined,
  )
  const mode = panel?.key === key ? panel.mode : undefined
  const edit = device === "desktop" && mode === "edit"
  const show = (next: Mode) => setPanel({ key, mode: next })
  const anchor = useRef<HTMLButtonElement>(null)
  const moreButton = useRef<HTMLButtonElement>(null)
  const close = (restoreFocus = false) => {
    setPanel(undefined)
    if (restoreFocus && device !== "desktop") {
      requestAnimationFrame(() =>
        (device === "phone" ? moreButton : anchor).current?.focus({ preventScroll: true }),
      )
    }
  }
  const go = (next: HubPlaceId) => {
    if (device !== "desktop") close()
    onGo?.(next)
  }
  const toggle = () => (mode ? close() : show("more"))
  const reset = () => save([...DEFAULT_PLACE_ORDER])
  const canReset = !isDefaultPlaceOrder(order)
  const phoneOpen = device === "phone" && !noRow && mode !== undefined
  const pushOpen = phoneOpen || (device === "tablet" && mode !== undefined)
  const panelContent =
    mode && pushOpen ? (
      <PlacesPushPanel
        order={order}
        current={current}
        lines={lines}
        trigger={device === "tablet" ? anchor : moreButton}
        editing={mode === "edit"}
        onOrder={save}
        onReset={reset}
        canReset={canReset}
        onEdit={() => show("edit")}
        onDoneEdit={() => close(true)}
        onClose={() => close(true)}
        onGo={go}
      />
    ) : null
  const overflow =
    device === "desktop" ? (
      <DesktopMoreSection
        order={order}
        current={current}
        lines={lines}
        open={mode === "more"}
        editing={edit}
        onToggle={toggle}
        onClose={() => close()}
        onGo={go}
        onOrder={save}
      />
    ) : device === "tablet" && more.length > 0 ? (
      <WideMoreButton
        order={order}
        current={current}
        lines={lines}
        open={mode !== undefined}
        onOpen={toggle}
        anchor={anchor}
      />
    ) : undefined
  return {
    close,
    phoneOpen,
    dock: !noRow ? (
      <div className="relative">
        <PlacesDock
          order={order}
          current={current}
          lines={lines}
          onGo={go}
          onMore={toggle}
          moreOpen={phoneOpen}
          moreRef={moreButton}
        />
      </div>
    ) : null,
    pushPanel: panelContent,
    pushOpen,
    list: {
      current: current ?? undefined,
      places: edit ? [] : quick,
      lines,
      overflow,
      onGo: go,
      onEditPlaces:
        device === "desktop"
          ? () => (edit ? close() : show("edit"))
          : more.length === 0
            ? () => show("edit")
            : undefined,
      editingPlaces: edit,
      onResetPlaces: reset,
      canResetPlaces: canReset,
    },
  }
}
