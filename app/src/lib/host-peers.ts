/**
 * Connect all (Settings' hosts group, ADR 0248): every linked Hermes host added as a peer on every
 * other host, or every one removed. Each host is handed its whole share in one request
 * (`POST peers/mesh`) and writes it on its own loop, so the switch is done even if the app closes the
 * moment it is flipped. A host whose plugin predates the route gets one write per peer, as before.
 */
import {
  applyHostMesh,
  deleteHostPeer,
  hasPluginFeature,
  HermesError,
  listHostPeers,
  upsertHostPeer,
} from "@/lib/hermes"
import { distinctHosts, hostOriginUrl, type LinkedHost } from "@/lib/host-peers-pure"

export { distinctHosts, hostOriginUrl, type LinkedHost }

/** The plugin feature that takes a host's whole share of Connect all in one request. */
export const MESH_FEATURE = "peers_mesh"

/** The hosts that refused or couldn't be reached, by label. */
export type MeshFailure = { host: string; error: string }

/** The peers `source` holds while Connect all is on: every other host, with its key. */
function shareOf(source: LinkedHost, hosts: readonly LinkedHost[]) {
  return hosts
    .filter((target) => target.id !== source.id)
    .map((target) => ({
      name: target.slug,
      url: target.url,
      key: target.config.apiKey || undefined,
    }))
}

/** An older plugin's way: one write per peer, skipping a peer already as it should be. */
async function pairByPair(
  source: LinkedHost,
  connect: boolean,
  share: ReturnType<typeof shareOf>,
): Promise<void> {
  if (!connect) {
    await Promise.all(
      share.map((peer) =>
        deleteHostPeer(source.config, peer.name).catch((error: unknown) => {
          if (!(error instanceof HermesError && error.status === 404)) throw error
        }),
      ),
    )
    return
  }
  const existing = new Map(
    (await listHostPeers(source.config).catch(() => [])).map((peer) => [peer.name, peer]),
  )
  await Promise.all(
    share.map(async (peer) => {
      const current = existing.get(peer.name)
      if (current && current.url === peer.url && (!peer.key || current.key_set)) return
      await upsertHostPeer(source.config, peer)
    }),
  )
}

/**
 * Turns Connect all on or off across `hosts`, every host side by side. Answers the hosts that
 * refused; where a host took the whole request, the writes are its own from then on.
 */
export async function setHostMesh(
  hosts: readonly LinkedHost[],
  connect: boolean,
): Promise<MeshFailure[]> {
  if (hosts.length < 2) return []
  const failed: MeshFailure[] = []
  await Promise.all(
    hosts.map(async (source) => {
      const share = shareOf(source, hosts)
      try {
        if (await hasPluginFeature(source.config, MESH_FEATURE))
          await applyHostMesh(
            source.config,
            connect,
            connect ? share : share.map(({ name }) => ({ name })),
          )
        else await pairByPair(source, connect, share)
      } catch (error) {
        failed.push({
          host: source.label,
          error: error instanceof Error ? error.message : "Request failed",
        })
      }
    }),
  )
  return failed
}
