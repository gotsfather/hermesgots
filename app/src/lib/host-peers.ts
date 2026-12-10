/**
 * Host-level Hermes peer mesh: deduplicates all linked Hermes hosts in the app and pairs every
 * host with every other host via `POST /api/plugins/gots/peers` (writing `bot_peers` in
 * `config.yaml` and `HERMES_PEER_<NAME>_KEY` in `.env`).
 */
import { deleteHostPeer, upsertHostPeer } from "@/lib/hermes"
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

/**
 * Register every host in `hosts` as a Hermes peer on every other host. Per-host writes run
 * independently so one unreachable host never stalls the rest.
 */
export async function syncHostMesh(hosts: LinkedHost[]): Promise<MeshSyncResult> {
  if (hosts.length < 2) return { syncedPairs: 0, failed: [] }

  let syncedPairs = 0
  const failed: MeshFailure[] = []

  await Promise.all(
    hosts.map(async (source) => {
      const others = hosts.filter((h) => h.id !== source.id)
      for (const target of others) {
        try {
          await upsertHostPeer(source.config, {
            name: target.slug,
            url: target.url,
            key: target.config.apiKey || undefined,
          })
          syncedPairs += 1
        } catch (err) {
          failed.push({
            source: source.label,
            target: target.label,
            error: err instanceof Error ? err.message : "Request failed",
          })
        }
      }
    }),
  )

  return { syncedPairs, failed }
}

/** Remove mesh peer entries for the other hosts in `hosts` from every host. */
export async function clearHostMesh(hosts: LinkedHost[]): Promise<MeshSyncResult> {
  if (hosts.length < 2) return { syncedPairs: 0, failed: [] }

  let syncedPairs = 0
  const failed: MeshFailure[] = []

  await Promise.all(
    hosts.map(async (source) => {
      const others = hosts.filter((h) => h.id !== source.id)
      for (const target of others) {
        try {
          await deleteHostPeer(source.config, target.slug)
          syncedPairs += 1
        } catch (err) {
          // 404 means already removed; only report real failures.
          const msg = err instanceof Error ? err.message : "Request failed"
          if (!msg.includes("404")) {
            failed.push({ source: source.label, target: target.label, error: msg })
          }
        }
      }
    }),
  )

  return { syncedPairs, failed }
}
