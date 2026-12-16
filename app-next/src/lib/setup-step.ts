import type { SyncState } from "@/lib/sync"

export type Step =
  "welcome" | "sync" | "code" | "check" | "board" | "link" | "found" | "meet" | "unlock" | "restore"

/** The host this device syncs with, stored locally when the first host links. */
export interface SyncServerRecord {
  url: string
  key: string
  /** The sync group id every later host joins. */
  group: string
}

/** What this device keeps locally when setup decides where to stand. */
export interface DeviceState {
  syncServer: SyncServerRecord | null
  bots: number
}

/** Where setup starts for what this device already knows. */
export function setupStep({ syncServer, bots }: DeviceState): Step {
  if (!syncServer) return "welcome"
  return bots > 0 ? "found" : "link"
}

/** The current screen's account-and-vault mapping, kept until setup reads the device state. */
export function legacySetupStep(sync: SyncState, bots: number): Step {
  if (sync.account.status !== "signed-in") return "welcome"
  if (sync.vault === "missing") return "sync"
  if (sync.vault === "locked") return "unlock"
  if (sync.vault === "unlocked") return bots ? "found" : "link"
  return "welcome"
}
