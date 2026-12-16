import { useSyncExternalStore } from "react"

import { syncCanvasWidgetBot } from "@/lib/canvas-widget-native"
import { clearDeviceData, db, deleteProfile, type Profile } from "@/lib/db"
import { readSyncServer, writeSyncServer } from "@/lib/link-host"
import { importLegacyNetlify } from "@/lib/legacy-netlify"
import { siteUrl } from "@/lib/native"
import { botsSync, type BotStore } from "@/lib/sync-bots"
import { syncDocuments } from "@/lib/sync-engine"
import { hostDocs } from "@/lib/sync-server"

/**
 * The app's own sync pass: the five plaintext documents on this device's sync server. A device
 * that hasn't linked a host syncs nothing and keeps its local bots; the host link puts the first
 * server's record in place. Chat lists sync separately, on each bot's own host (`chat-sync.ts`).
 */

export { LOCAL_BOT_FIELDS, botRow, botValue } from "@/lib/sync-bots"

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

export function syncState() {
  return state
}

const bots: BotStore = {
  profiles: () => db.profiles.toArray(),
  botTombstones: () => db.tombstones.where("id").startsWith("bot:").toArray(),
  getProfile: (id) => db.profiles.get(id),
  saveProfile: async (profile: Profile, previous: Profile | undefined) => {
    await db.transaction("rw", db.profiles, db.tombstones, async () => {
      await db.profiles.put(profile)
      await db.tombstones.delete(`bot:${profile.id}`)
    })
    // Another device moved the bot to a new host or key: its home screen widgets follow.
    if (previous && (previous.baseUrl !== profile.baseUrl || previous.apiKey !== profile.apiKey))
      void syncCanvasWidgetBot(profile)
  },
  removeProfile: (id) => deleteProfile(id, { remote: true }),
  forgetTombstone: (id) => db.tombstones.delete(id as `bot:${string}`),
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
      try {
        await importLegacyNetlify(siteUrl(), hostDocs(server))
        await syncDocuments(hostDocs(server), { bots: botsSync(bots) })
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

/** Runs a sync pass now; kept for screens that wait on a newly linked or renamed bot. */
export function refreshBots() {
  return syncNow()
}

/** Forgets this device's local data and sync server, leaving the host's documents alone. */
export async function forgetDevice() {
  await clearDeviceData()
  writeSyncServer(null)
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
