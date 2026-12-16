import type { Doc } from "@/lib/merge"
import type { DocCodec } from "@/lib/sync-engine"
import { seal, unseal, type Sealed } from "@/lib/vault"

/**
 * The sealed codec the legacy sync path still reads and writes documents with: one data key, the
 * AAD `gots:<account>:<name>`. Kept apart from the engine so plaintext documents need no vault.
 */
export function legacyDocCodec(key: CryptoKey, userId: string): DocCodec {
  return {
    decode<T>(doc: string, data: unknown): Promise<Doc<T>> {
      return unseal<Doc<T>>(key, data as Sealed, `gots:${userId}:${doc}`)
    },
    encode<T>(doc: string, entries: Doc<T>): Promise<unknown> {
      return seal(key, entries, `gots:${userId}:${doc}`)
    },
  }
}
