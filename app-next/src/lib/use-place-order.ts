/** Per-bot Places, seeded from this device's previous arrangement until first customized. */
import { useEffect, useState } from "react"
import { useLiveQuery } from "dexie-react-hooks"

import { getSettings, saveBotPlaceOrder } from "@/lib/device-settings"
import { normalizePlaceOrder, type HubPlaceId } from "@/lib/place-order"
import { tell } from "@/lib/tell"

export function usePlaceOrder(botId: string) {
  const snapshot = useLiveQuery(async () => {
    const settings = await getSettings()
    const own = settings.botPlaceOrders
    return {
      botId,
      order: normalizePlaceOrder(
        own && Object.hasOwn(own, botId) ? own[botId] : settings.placeOrder,
      ),
    }
  }, [botId])
  const stored = snapshot?.botId === botId ? snapshot.order : undefined
  const [optimistic, setOptimistic] = useState<{ botId: string; order: HubPlaceId[] }>()
  const pending = optimistic?.botId === botId ? optimistic : undefined
  useEffect(() => {
    if (!pending || !stored || !stored.every((id, i) => id === pending.order[i])) return
    // Dexie has caught up with this optimistic write. A subsequent write may already be queued.
    let active = true
    queueMicrotask(() => {
      if (active) setOptimistic((current) => (current === pending ? undefined : current))
    })
    return () => {
      active = false
    }
  }, [pending, stored])
  const save = (next: readonly HubPlaceId[]) => {
    const change = { botId, order: normalizePlaceOrder(next) }
    setOptimistic(change)
    void saveBotPlaceOrder(botId, change.order).catch(() => {
      setOptimistic((current) => (current === change ? undefined : current))
      tell.error("Couldn't save Places on this device.")
    })
  }
  return [pending?.order ?? stored ?? normalizePlaceOrder(undefined), save] as const
}
