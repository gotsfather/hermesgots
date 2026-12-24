import { useSyncExternalStore } from "react"

import { syncCanvasWidgetBot } from "@/lib/canvas-widget-native"
import {
  clearDeviceData,
  db,
  deleteProfile,
  saveProfile,
  saveProfiles,
  type Profile,
} from "@/lib/db"
import { readSyncServer, writeSyncServer } from "@/lib/link-host"
import { importLegacyNetlify, LEGACY_IMPORT_DONE_KEY } from "@/lib/legacy-netlify"
import { writeLocal } from "@/lib/local"
import { discoverProfiles } from "@/lib/profile-discovery"
import { siteUrl } from "@/lib/native"
import { botsSync, botRow, type BotStore, type BotTombstone } from "@/lib/sync-bots"
import { syncDocuments } from "@/lib/sync-engine"
import { hostDocs } from "@/lib/sync-server"
import { forgetResearchReferences } from "@/lib/research-references"
import { syncAppSettings } from "@/lib/place-order-sync"
import { syncThemeDocument } from "@/lib/theme-sync"

/**
 * The app's own sync pass: the six plaintext documents on this device's sync server. A device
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

function hostChanged(before: Profile | undefined, after: Profile): boolean {
  return Boolean(before && (before.baseUrl !== after.baseUrl || before.apiKey !== after.apiKey))
}

function syncWidgetsForHostChanges(profiles: Profile[], previous: Map<string, Profile>) {
  for (const profile of profiles) {
    if (hostChanged(previous.get(profile.id), profile)) void syncCanvasWidgetBot(profile)
  }
}

const bots: BotStore = {
  profiles: () => db.profiles.toArray(),
  botTombstones: async () =>
    (await db.tombstones.where("id").startsWith("bot:").toArray()) as BotTombstone[],
  getProfile: (id) => db.profiles.get(id),
  saveProfile: (profile) => saveProfile(profile),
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
      syncWidgetsForHostChanges(writes, previous)
    }
    for (const id of removed) await deleteProfile(id, { remote: true })
  },
  forgetTombstones: async (ids) => {
    await db.tombstones.bulkDelete(ids)
  },
}

let running: Promise<boolean> | undefined
let again = false

/**
 * One sync pass at a time; a call during a pass runs once more. No server syncs nothing. Answers
 * whether every pass it ran finished without a refused or unreachable document, so a caller that
 * must not act on stale local data (a host link) can tell a failed pull from an empty one.
 */
export function syncNow(): Promise<boolean> {
  if (running) {
    again = true
    return running
  }
  if (!readSyncServer()) {
    setState({ error: undefined })
    return Promise.resolve(true)
  }
  setState({ syncing: true })
  running = (async () => {
    let ok = true
    do {
      again = false
      const server = readSyncServer()
      if (!server) break
      const host = hostDocs(server)
      await importLegacyNetlify(siteUrl(), host).catch(() => undefined)
      try {
        const documents = {
          bots: botsSync(bots),
          appearance: syncThemeDocument,
          settings: (transport: ReturnType<typeof hostDocs>) =>
            syncAppSettings(
              transport,
              () => readSyncServer()?.group === server.group,
              server.group,
            ),
        }
        await syncDocuments(host, documents)
        // The host knows every profile it serves; a device that linked it keeps the bots the pull
        // brought back, and learns the rest here. A row it wrote is sent once more, so a profile
        // added or renamed on the host reaches the other devices in this pass.
        if (await discoverProfiles().catch(() => false)) await syncDocuments(host, documents)
        setState({ error: undefined })
        ok = true
      } catch (error) {
        ok = false
        setState({ error: error instanceof Error ? error.message : "Sync failed" })
      }
    } while (again)
    return ok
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
  resetSyncLocal()
  await clearDeviceData()
  forgetResearchReferences()
  setState({ error: undefined })
}

let started = false
let settingsPolling = false

/** The other open device can adopt an app settings edit without waiting for a visibility change.
 * Keep this limited to the small settings document, rather than rerunning host discovery. */
async function pollAppSettings() {
  const server = readSyncServer()
  if (!server || running || settingsPolling || document.visibilityState !== "visible") return
  settingsPolling = true
  try {
    await syncAppSettings(
      hostDocs(server),
      () => readSyncServer()?.group === server.group,
      server.group,
    )
  } catch {
    // An offline device still keeps its local preference; the next pass retries.
  } finally {
    settingsPolling = false
  }
}

/** Keeps this device in sync with its host while the page is visible and a server is linked. */
export function startSync() {
  if (started) return
  started = true
  if (readSyncServer()) void syncNow()
  window.setInterval(() => {
    void pollAppSettings()
  }, 30_000)
  window.addEventListener("online", () => {
    void syncNow()
  })
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void syncNow()
  })
}
