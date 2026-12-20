/**
 * This device's ten-place arrangement, read once for every surface that draws a row: the phone's
 * places row, the sidebar's place list, the Workshop tiles and the tablet rail. The stored record
 * is normalised on read and written whole on each change.
 */
import { useLiveQuery } from "dexie-react-hooks"

import { getSettings, saveSettings } from "@/lib/device-settings"
import { normalizePlaceOrder, type HubPlaceId } from "@/lib/place-order"

export function usePlaceOrder() {
  const stored = useLiveQuery(async () => (await getSettings()).placeOrder, [])
  const order = normalizePlaceOrder(stored)
  const save = (next: readonly HubPlaceId[]) =>
    void saveSettings({ placeOrder: normalizePlaceOrder(next) })
  return [order, save] as const
}
