/**
 * The host's synced documents, over this device's stored sync server record.
 *
 * The host keeps the five documents plaintext under `/api/plugins/gots/sync/docs/{name}`, guarded by
 * the host's API key. `documentTransport` turns its 404, etag and 412 answers into the engine's
 * contract. The request uses the same plugin URL, Bearer key and timeout pattern as `pluginCall`.
 */
import { documentTransport, type DocTransport } from "./doc-transport.ts"
import { READ_TIMEOUT_MS } from "./freshness.ts"
import { pluginRoot } from "./host-url.ts"
import { ask } from "./net-watch.ts"
import type { SyncServerRecord } from "./setup-step.ts"

/** One document request against a host: HTTP method, document name and the JSON body when present. */
export type HostDocRequest = (method: string, doc: string, body?: unknown) => Promise<Response>

/** One host document request, with the host's Bearer key and a timeout. */
export function syncServerRequest(server: SyncServerRecord): HostDocRequest {
  return (method, doc, body) =>
    ask(`${pluginRoot(server.url)}/sync/docs/${encodeURIComponent(doc)}`, {
      method,
      headers: {
        Authorization: `Bearer ${server.key}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(READ_TIMEOUT_MS),
    })
}

async function refusal(response: Response) {
  let message: string | undefined
  try {
    const body = (await response.json()) as { error?: string | { message?: string } }
    message = typeof body.error === "string" ? body.error : body.error?.message
  } catch {
    // Not JSON; the status is the only account of the refusal.
  }
  return new Error(message ?? `Sync failed (${response.status})`)
}

/** The host's document transport, over an injectable request for tests. */
export function hostDocs(
  server: SyncServerRecord,
  request: HostDocRequest = syncServerRequest(server),
): DocTransport {
  return documentTransport(request, refusal)
}
