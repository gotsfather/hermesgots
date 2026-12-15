import Dexie, { type EntityTable } from "dexie"

/**
 * The new app's own store. It is named apart from today's `gots` so both apps can run on one origin
 * while the new one is built, and neither reads or migrates the other's rows. The push worker
 * (`public/push-sw.js`) reads `profiles` and `conversations` from it by name, without Dexie, and never
 * creates it: a store that doesn't exist yet, or lacks those tables, reads as nothing.
 */
export const DB_NAME = "gots-next"

/** One small value the app keeps on this device, by key. */
export type Setting = { key: string; value: unknown }

export const db = new Dexie(DB_NAME) as Dexie & {
  settings: EntityTable<Setting, "key">
}

db.version(1).stores({ settings: "key" })
