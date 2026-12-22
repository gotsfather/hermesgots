/** Per-bot Places, seeded from this device's previous arrangement until first customized. */
import { useEffect, useState } from "react"
import { useLiveQuery } from "dexie-react-hooks"

import { getSettings, saveBotPlaceOrder, saveSettings } from "@/lib/device-settings"
import { normalizePlaceOrder, type HubPlaceId } from "@/lib/place-order"
import { normalizePinCount, QUICK_PLACES } from "@/lib/places-navigation"
import { tell } from "@/lib/tell"

export function usePlaceOrder(botId: string) {
  const snapshot = useLiveQuery(async () => {
    const settings = await getSettings()
    const own = settings.botPlaceOrders
    return {
      botId,
      pinCount: normalizePinCount(settings.botPlacePinCounts?.[botId]),
      order: normalizePlaceOrder(
        own && Object.hasOwn(own, botId) ? own[botId] : settings.placeOrder,
      ),
    }
  }, [botId])
  const stored = snapshot?.botId === botId ? snapshot : undefined
  const [optimistic, setOptimistic] = useState<{
    botId: string
    order: HubPlaceId[]
    pinCount: number
  }>()
  const pending = optimistic?.botId === botId ? optimistic : undefined
  useEffect(() => {
    if (
      !pending ||
      !stored ||
      stored.pinCount !== pending.pinCount ||
      !stored.order.every((id, i) => id === pending.order[i])
    )
      return
    // Dexie has caught up with this optimistic write. A subsequent write may already be queued.
    let active = true
    queueMicrotask(() => {
      if (active) setOptimistic((current) => (current === pending ? undefined : current))
    })
    return () => {
      active = false
    }
  }, [pending, stored])
  const save = (next: readonly HubPlaceId[], pinCount: number) => {
    const change = {
      botId,
      order: normalizePlaceOrder(next),
      pinCount: normalizePinCount(pinCount),
    }
    setOptimistic(change)
    void saveBotPlaceOrder(botId, change.order, change.pinCount).catch(() => {
      setOptimistic((current) => (current === change ? undefined : current))
      tell.error("Couldn't save Places on this device.")
    })
  }
  return [
    pending?.order ?? stored?.order ?? normalizePlaceOrder(undefined),
    save,
    pending?.pinCount ?? stored?.pinCount ?? QUICK_PLACES,
  ] as const
}

/** One device-wide browsing preference, independent of bot and of the edit session. */
export function useWidePlacesMore() {
  const stored = useLiveQuery(async () => (await getSettings()).widePlacesMoreOpen === true)
  const [optimistic, setOptimistic] = useState<{ open: boolean; saved: boolean }>()
  useEffect(() => {
    if (!optimistic?.saved || stored !== optimistic.open) return
    let active = true
    queueMicrotask(() => {
      if (active) setOptimistic((current) => (current === optimistic ? undefined : current))
    })
    return () => {
      active = false
    }
  }, [optimistic, stored])
  const save = (open: boolean) => {
    const change = { open, saved: false }
    setOptimistic(change)
    void saveSettings({ widePlacesMoreOpen: open }).then(
      () => setOptimistic((current) => (current === change ? { open, saved: true } : current)),
      () => {
        setOptimistic((current) => (current === change ? undefined : current))
        tell.error("Couldn't save More on this device.")
      },
    )
  }
  return [optimistic?.open ?? stored ?? false, save] as const
}
