import type { DocTransport } from "@/lib/doc-transport"
import { mergeDocs, type Doc, type Entry } from "@/lib/merge"

/**
 * The synced documents' engine: one document's pull, merge and etag-checked write with retry.
 * The transport moves the stored bytes and the codec turns them into entries, so the engine knows
 * neither sealing nor the account that owns a document.
 */

/** Turns a stored document into its entries and back. */
export interface DocCodec {
  decode<T>(doc: string, data: unknown): Promise<Doc<T>>
  encode<T>(doc: string, entries: Doc<T>): Promise<unknown>
}

/**
 * Pulls a document, merges it with this device's records and writes it back if this device had
 * anything newer. Retries when another device wrote in between.
 */
export async function syncDocument<T>(
  transport: DocTransport,
  codec: DocCodec,
  name: string,
  local: () => Promise<Doc<T>>,
  apply: (pull: [string, Entry<T>][]) => Promise<void>,
): Promise<Doc<T>> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const remoteDoc = await transport.getDoc<unknown>(name)
    const remote = remoteDoc ? await codec.decode<T>(name, remoteDoc.data) : ({} as Doc<T>)
    const { merged, pull, changed } = mergeDocs(remote, await local())
    if (changed) {
      const data = await codec.encode(name, merged)
      if (!(await transport.putDoc(name, data, remoteDoc?.etag))) continue
    }
    await apply(pull)
    return merged
  }
  throw new Error("Another device kept changing the same data. Try again.")
}
