/** The icon of a destination, including the current bot's own static Chat mark. */
import { useContext } from "react"
import { BOTS, type Bot } from "./bots"
import { StaticBotMark } from "./bot-coin"
import { HubBotContext } from "./hub-bot-context"
import { hubPlace, type HubPlaceId } from "./places"

export function PlaceMark({
  id,
  size = 20,
  bot,
}: {
  id: HubPlaceId
  size?: number
  bot?: Pick<Bot, "face">
}) {
  const current = useContext(HubBotContext)
  if (id === "chat") return <StaticBotMark face={(bot ?? current ?? BOTS[0]).face} size={size} />
  const Icon = hubPlace(id).icon
  return <Icon style={{ width: size, height: size }} className="shrink-0" aria-hidden />
}
