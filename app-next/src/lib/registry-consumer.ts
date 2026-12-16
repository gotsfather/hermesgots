import { stopRegistryReads as stopReads, syncRegistry } from "@/lib/registry"

/**
 * The registry's read side, kept as its own consumer of the app's sync pass: one pull of the
 * account's bot records, and a stop when the account signs out. The document engine knows nothing
 * of it, so plaintext documents need no registry either.
 */

/** Stops every registry read under way from writing, before sign-out clears the device. */
export function stopRegistryReads() {
  stopReads()
}

/** Runs one registry read and reports its failure to the caller's sync state. */
export async function readRegistry(onResult: (error?: string) => void) {
  try {
    await syncRegistry()
    onResult(undefined)
  } catch (error) {
    onResult(error instanceof Error ? error.message : "Couldn’t refresh bots")
  }
}
