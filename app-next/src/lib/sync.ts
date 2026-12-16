import { useSyncExternalStore } from "react"

import { syncCanvasWidgetBot } from "@/lib/canvas-widget-native"
import { clearDeviceData, db, deleteProfile, saveProfile, saveProfiles, type Profile } from "@/lib/db"
import { readSyncServer, writeSyncServer } from "@/lib/link-host"
import { importLegacyNetlify, LEGACY_IMPORT_DONE_KEY } from "@/lib/legacy-netlify"
import { writeLocal } from "@/lib/local"
import { siteUrl } from "@/lib/native"
import { botsSync, botRow, type BotStore, type BotTombstone } from "@/lib/sync-bots"
import { syncDocuments } from "@/lib/sync-engine"
import { hostDocs } from "@/lib/sync-server"

/**
 * The app's own sync pass: the five plaintext documents on this device's sync server. A device
 * that hasn't linked a host syncs nothing and keeps its local bots; the host link puts the first
 * server's record in place. Chat lists sync separately, on each bot's own host (`chat-sync.ts`).
 */

export interface SyncState {
  syncing: boolean
  error?: string
}

let state: SyncState = { syncing: false }
const listeners = new Set<() => void>()

function setState(patch: Partial<SyncState>) {
  state = { ...state, ...patch }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useSyncState() {
  return useSyncExternalStore(subscribe, () => state)
}

const bots: BotStore = {
  profiles: () => db.profiles.toArray(),
  botTombstones: async () =>
    (await db.tombstones.where("id").startsWith("bot:").toArray()) as BotTombstone[],
  getProfile: (id) => db.profiles.get(id),
  saveProfile: async (profile: Profile, previous: Profile | undefined) => {
    await saveProfile(profile)
    // Another device moved the bot to a new host or key: its home screen widgets follow.
    if (previous && (previous.baseUrl !== profile.baseUrl || previous.apiKey !== profile.apiKey))
      void syncCanvasWidgetBot(profile)
  },
  removeProfile: (id) => deleteProfile(id, { remote: true }),
  forgetTombstone: (id) => db.tombstones.delete(id),
  applyPull: async (pull, previous) => {
    const writes: Profile[] = []
    const removed: string[] = []
    for (const [id, entry] of pull) {
      if (entry.deleted) {
        if (previous.has(id)) removed.push(id)
      } else if (entry.value) {
        writes.push(botRow(id, entry, previous.get(id)))
      }
    }
    if (writes.length) {
      await saveProfiles(writes)
      // Another device moved the bot to a new host or key: its home screen widgets follow.
      for (const profile of writes) {
        const before = previous.get(profile.id)
        if (before && (before.baseUrl !== profile.baseUrl || before.apiKey !== profile.apiKey))
          void syncCanvasWidgetBot(profile)
      }
    }
    for (const id of removed) await deleteProfile(id, { remote: true })
  },
  forgetTombstones: async (ids) => {
    await db.tombstones.bulkDelete(ids)
  },
}

let running: Promise<void> | undefined
let again = false

/** One sync pass at a time; a call during a pass runs once more. No server syncs nothing. */
export function syncNow(): Promise<void> {
  if (running) {
    again = true
    return running
  }
  if (!readSyncServer()) {
    setState({ error: undefined })
    return Promise.resolve()
  }
  setState({ syncing: true })
  running = (async () => {
    do {
      again = false
      const server = readSyncServer()
      if (!server) break
      const host = hostDocs(server)
      try {
        // The one-time old import is best effort: its failure leaves the flag unset to retry later
        // and never blocks or fails the host sync.
        await importLegacyNetlify(siteUrl(), host)
      } catch {
        // Retried on a later pass.
      }
      try {
        await syncDocuments(host, { bots: botsSync(bots) })
        setState({ error: undefined })
      } catch (error) {
        setState({ error: error instanceof Error ? error.message : "Sync failed" })
      }
    } while (again)
  })().finally(() => {
    running = undefined
    setState({ syncing: false })
  })
  return running
}

/** Resets the local keys that belong to this device's sync link, for Forget this device. */
export function resetSyncLocal() {
  writeSyncServer(null)
  writeLocal(LEGACY_IMPORT_DONE_KEY, null)
}

/** Forgets this device's local data and sync server, leaving the host's documents alone. */
export async function forgetDevice() {
  await clearDeviceData()
  resetSyncLocal()
  setState({ error: undefined })
}

let started = false

/** Keeps this device in sync with its host while the page is visible and a server is linked. */
export function startSync() {
  if (started) return
  started = true
  if (readSyncServer()) void syncNow()
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void syncNow()
  })
}
