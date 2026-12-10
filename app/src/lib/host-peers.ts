/**
 * Host-level Hermes peer mesh: deduplicates all linked Hermes hosts in the app and pairs every
 * host with every other host via `POST /api/plugins/gots/peers`.
 */
import {
  deleteHostPeer,
  HermesError,
  listHostPeers,
  upsertHostPeer,
  type HermesPeerRecord,
} from "@/lib/hermes"
import { distinctHosts, hostOriginUrl, type LinkedHost } from "@/lib/host-peers-pure"

export { distinctHosts, hostOriginUrl, type LinkedHost }

export interface MeshFailure {
  source: string
  target: string
  error: string
}

export interface MeshSyncResult {
  syncedPairs: number
  failed: MeshFailure[]
}

async function forEachPair(
  hosts: LinkedHost[],
  op: (source: LinkedHost, target: LinkedHost) => Promise<void>,
  ignore?: (err: unknown) => boolean,
): Promise<MeshSyncResult> {
  if (hosts.length < 2) return { syncedPairs: 0, failed: [] }

  let syncedPairs = 0
  const failed: MeshFailure[] = []

  await Promise.all(
    hosts.flatMap((source) =>
      hosts
        .filter((h) => h.id !== source.id)
        .map(async (target) => {
          try {
            await op(source, target)
            syncedPairs += 1
          } catch (err) {
            if (ignore?.(err)) return
            failed.push({
              source: source.label,
              target: target.label,
              error: err instanceof Error ? err.message : "Request failed",
            })
          }
        }),
    ),
  )

  return { syncedPairs, failed }
}

/**
 * Register every host in `hosts` as a Hermes peer on every other host. Reads each host's existing
 * peers once so unchanged pairs are skipped, and runs pair writes in parallel.
 */
export async function syncHostMesh(hosts: LinkedHost[]): Promise<MeshSyncResult> {
  if (hosts.length < 2) return { syncedPairs: 0, failed: [] }

  const existingByHost = new Map<string, Map<string, HermesPeerRecord>>()
  await Promise.all(
    hosts.map(async (host) => {
      try {
        const list = await listHostPeers(host.config)
        existingByHost.set(host.id, new Map(list.map((p) => [p.name, p])))
      } catch {
        // Proceed with upsert if the host couldn't list existing peers.
      }
    }),
  )

  return forEachPair(hosts, async (source, target) => {
    const current = existingByHost.get(source.id)?.get(target.slug)
    if (current && current.url === target.url && (!target.config.apiKey || current.key_set)) {
      return
    }
    await upsertHostPeer(source.config, {
      name: target.slug,
      url: target.url,
      key: target.config.apiKey || undefined,
    })
  })
}

/** Remove mesh peer entries for the other hosts in `hosts` from every host. */
export async function clearHostMesh(hosts: LinkedHost[]): Promise<MeshSyncResult> {
  return forEachPair(
    hosts,
    (source, target) => deleteHostPeer(source.config, target.slug),
    (err) => err instanceof HermesError && err.status === 404,
  )
}
