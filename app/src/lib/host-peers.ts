/**
 * Connect all (Settings' hosts group, ADR 0248): every linked Hermes host added as a peer on every
 * other host, or every one removed. Each host is handed its whole share in one request
 * (`POST peers/mesh`) and writes it on its own loop, so the switch is done even if the app closes
 * the moment it is flipped. A host whose plugin predates the route gets one write per peer instead.
 */
import { lacksRoute } from "@/lib/cooldown"
import {
  applyHostMesh,
  deleteHostPeer,
  HermesError,
  listHostPeers,
  upsertHostPeer,
} from "@/lib/hermes"
import { distinctHosts, hostOriginUrl, type LinkedHost } from "@/lib/host-peers-pure"

export { distinctHosts, hostOriginUrl, type LinkedHost }

/** The plugin feature that takes a host's whole share of Connect all in one request. */
export const MESH_FEATURE = "peers_mesh"

/** What a host refused: the host, the peer where one write was, and the host's words. */
export type MeshFailure = { host: string; peer?: string; error: string }

type Peer = { name: string; url: string; key?: string }

/** The peers `source` holds while Connect all is on: every other host, with its key. */
function shareOf(source: LinkedHost, hosts: readonly LinkedHost[]): Peer[] {
  return hosts
    .filter((target) => target.id !== source.id)
    .map((target) => ({
      name: target.slug,
      url: target.url,
      key: target.config.apiKey || undefined,
    }))
}

const reason = (error: unknown) => (error instanceof Error ? error.message : "Request failed")

/**
 * An older plugin's way: one write per peer, skipping a peer already as it should be. Every peer is
 * tried whatever another answered, as the plugin's own mesh does.
 */
async function pairByPair(
  source: LinkedHost,
  connect: boolean,
  share: Peer[],
): Promise<MeshFailure[]> {
  const existing = connect
    ? new Map((await listHostPeers(source.config).catch(() => [])).map((peer) => [peer.name, peer]))
    : new Map()
  const done = await Promise.allSettled(
    share.map(async (peer) => {
      if (!connect) {
        await deleteHostPeer(source.config, peer.name).catch((error: unknown) => {
          // Already gone is the state asked for.
          if (!(error instanceof HermesError && error.status === 404)) throw error
        })
        return
      }
      const current = existing.get(peer.name)
      if (current && current.url === peer.url && (!peer.key || current.key_set)) return
      await upsertHostPeer(source.config, peer)
    }),
  )
  return done.flatMap((result, at) =>
    result.status === "rejected"
      ? [{ host: source.label, peer: share[at].name, error: reason(result.reason) }]
      : [],
  )
}

/** One host's share, handed over whole where the plugin has the route and pair by pair where not. */
async function shareTo(
  source: LinkedHost,
  connect: boolean,
  share: Peer[],
): Promise<MeshFailure[]> {
  try {
    await applyHostMesh(
      source.config,
      connect,
      connect ? share : share.map(({ name }) => ({ name })),
    )
    return []
  } catch (error) {
    // A host that is away or refuses is that host's failure; only a plugin without the route is
    // given the per-peer path, so an unreachable host costs one request rather than a storm.
    if (!(await lacksRoute(source.config, error, MESH_FEATURE)))
      return [{ host: source.label, error: reason(error) }]
    return pairByPair(source, connect, share).catch((fallback: unknown) => [
      { host: source.label, error: reason(fallback) },
    ])
  }
}

/**
 * Turns Connect all on or off across `hosts`, every host side by side. Answers what was refused;
 * where a host took the whole request, the writes are its own from then on.
 */
export async function setHostMesh(
  hosts: readonly LinkedHost[],
  connect: boolean,
): Promise<MeshFailure[]> {
  if (hosts.length < 2) return []
  const failed = await Promise.all(
    hosts.map((source) => shareTo(source, connect, shareOf(source, hosts))),
  )
  return failed.flat()
}
