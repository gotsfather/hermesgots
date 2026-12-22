import { useRef, useState } from "react"

import { DEFAULT_PLACE_ORDER, isDefaultPlaceOrder, type HubPlaceId } from "@/lib/place-order"
import { splitPlaces } from "@/lib/places-navigation"
import { useAnchoredClose } from "@/lib/anchor-place"
import type { PlaceLine } from "./menu-data"
import {
  SideMoreSection,
  PlacesDock,
  PhonePlacesRow,
  RailPlacesEditor,
  RailMoreToggle,
  sortByAttention,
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
  const moreButton = useRef<HTMLButtonElement>(null)
  const railSurface = useRef<HTMLDivElement>(null)
  const close = (restoreFocus = false) => {
    setPanel(undefined)
    if (restoreFocus && device !== "desktop") {
      requestAnimationFrame(() => moreButton.current?.focus({ preventScroll: true }))
    }
  }
  useAnchoredClose(railSurface, moreButton, () => close(), {
    enabled: device === "tablet" && mode === "more",
    onEscape: () => moreButton.current?.focus({ preventScroll: true }),
  })
  const go = (next: HubPlaceId) => {
    if (device === "phone") close()
    onGo?.(next)
  }
  const toggle = () => (mode ? close() : show("more"))
  const reset = () => save([...DEFAULT_PLACE_ORDER])
  const canReset = !isDefaultPlaceOrder(order)
  const phoneOpen = device === "phone" && !noRow && mode !== undefined
  const editor = { order, onOrder: save, onReset: reset, canReset, onClose: () => close(true) }
  const panelContent = phoneOpen ? (
    <PhonePlacesRow
      {...editor}
      current={current}
      lines={lines}
      trigger={moreButton}
      editing={mode === "edit"}
      onEdit={() => show("edit")}
      onGo={go}
    />
  ) : null
  const wideEditor =
    device === "tablet" && mode === "edit" ? <RailPlacesEditor {...editor} /> : null
  const overflow =
    device === "desktop" ? (
      <SideMoreSection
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
    ) : device === "tablet" ? (
      <RailMoreToggle
        order={order}
        current={current}
        lines={lines}
        open={mode === "more"}
        onToggle={toggle}
        trigger={moreButton}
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
    wideEditor,
    list: {
      current: current ?? undefined,
      places: edit ? [] : quick,
      railMorePlaces:
        device === "tablet" && mode === "more" ? sortByAttention(more, lines) : undefined,
      railSurface,
      lines,
      overflow,
      onGo: go,
      onEditPlaces:
        device === "desktop"
          ? () => (edit ? close() : show("edit"))
          : device === "tablet" || more.length === 0
            ? () => show("edit")
            : undefined,
      editingPlaces: edit,
      onResetPlaces: reset,
      canResetPlaces: canReset,
    },
  }
}
