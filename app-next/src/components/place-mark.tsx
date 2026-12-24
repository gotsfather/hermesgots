/** The icon of a destination, including the current bot's own static Chat mark and a canvas's own. */
import { createElement, useContext } from "react"
import { canvasOfPlace, isCanvasPlace, type CanvasPlaceId } from "@/lib/place-order"
import { placeCanvas, usePlaceCanvases } from "@/lib/place-canvases"
import { BOTS, type Bot } from "./bots"
import { StaticBotMark } from "./bot-coin"
import { hueOf, isEmoji, markIcon } from "./canvas-data"
import { CANVAS_HUE_CLASS, canvasHueStyle } from "./canvas-hue"
import { HubBotContext } from "./hub-bot-context"
import { hubPlace, type PlaceId } from "./places"

export function PlaceMark({
  id,
  size = 20,
  bot,
}: {
  id: PlaceId
  size?: number
  bot?: Pick<Bot, "face">
}) {
  const current = useContext(HubBotContext)
  if (id === "chat") return <StaticBotMark face={(bot ?? current ?? BOTS[0]).face} size={size} />
  if (isCanvasPlace(id)) return <CanvasPlaceMark id={id} size={size} />
  const Icon = hubPlace(id).icon
  return <Icon style={{ width: size, height: size }} className="shrink-0" aria-hidden />
}

/** A canvas added to Places wears its own mark on its hue's square, as its card does. */
function CanvasPlaceMark({ id, size }: { id: CanvasPlaceId; size: number }) {
  const known = placeCanvas(usePlaceCanvases(), id)
  const mark = known?.mark
  const hue = known?.hue ?? hueOf(canvasOfPlace(id)?.id ?? id)
  const box = size + 4
  return (
    <span
      aria-hidden
      className={`${CANVAS_HUE_CLASS} inline-flex shrink-0 items-center justify-center rounded-[30%] bg-(--cv-pale) text-(--cv-ink)`}
      style={{ ...canvasHueStyle(hue), width: box, height: box }}
    >
      {isEmoji(mark) ? (
        <span style={{ fontSize: box * 0.6 }}>{mark}</span>
      ) : (
        createElement(markIcon(mark), { style: { width: box * 0.6, height: box * 0.6 } })
      )}
    </span>
  )
}
