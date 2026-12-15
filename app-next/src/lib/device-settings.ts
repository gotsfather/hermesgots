/**
 * This device's own settings: how it is notified and what it asked for. Local only, as today's app
 * keeps the same fields (`Settings` in its `db.ts`), and one row of the settings table, written in
 * one transaction so two writers never undo each other's field.
 */
import { db } from "@/lib/db"

export interface DeviceSettings {
  /** This browser's Web Push identity: a device id and the VAPID key pair made for it. */
  push?: { device: string; vapidKey: string; vapidPublic: string; on: boolean }
  /** The Android app's push identity: Firebase gives the token, this is its device id. */
  fcm?: { device: string; on: boolean; trying?: boolean }
  /** How the Android app is notified where the user picked; unset is the build's default. */
  pushTransport?: "firebase" | "ntfy"
  /** Whether this phone is notified over ntfy; the target is each bot's own, held by its host. */
  ntfyOn?: boolean
  /** Which categories of push this device wants; unset ones follow `PUSH_CATEGORIES`. */
  pushCategories?: Partial<Record<string, boolean>>
  /** The Meetings experiment, whose pushes are reachable only while it is on. */
  meetings?: boolean
}

const KEY = "device"

export async function getSettings(): Promise<DeviceSettings> {
  return ((await db.settings.get(KEY))?.value as DeviceSettings | undefined) ?? {}
}

/** Writes part of this device's settings; a write that changes nothing writes nothing. */
export async function saveSettings(patch: Partial<DeviceSettings>) {
  await db.transaction("rw", db.settings, async () => {
    const stored = ((await db.settings.get(KEY))?.value as DeviceSettings | undefined) ?? {}
    const changed = (Object.keys(patch) as (keyof DeviceSettings)[]).some(
      (key) => JSON.stringify(stored[key]) !== JSON.stringify(patch[key]),
    )
    if (changed) await db.settings.put({ key: KEY, value: { ...stored, ...patch } })
  })
}
