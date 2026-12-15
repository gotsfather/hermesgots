import type { SyncState } from "@/lib/sync"

export type Step =
  "welcome" | "sync" | "code" | "check" | "board" | "link" | "found" | "meet" | "unlock" | "restore"

/** Where setup starts for what this device already knows. */
export function setupStep(sync: SyncState, bots: number): Step {
  if (sync.account.status !== "signed-in") return "welcome"
  if (sync.vault === "missing") return "sync"
  if (sync.vault === "locked") return "unlock"
  if (sync.vault === "unlocked") return bots ? "found" : "link"
  return "welcome"
}
