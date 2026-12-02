/**
 * What the share page does before it draws anything: read the share's id from the path and its key
 * from the fragment, fetch the sealed bytes through the share site's own `/api/share` (a proxy to the
 * app site's function, so the page connects to nothing but itself), open them and read the mission.
 * Every failure is one sentence the page shows.
 */
import { openShare, ShareOpenError } from "@/lib/share-crypto"
import { readShare, ShareReadError, type SharedMission } from "@/lib/share-format"

export type Loaded =
  { kind: "ready"; shared: SharedMission; expiresAt?: number } | { kind: "failed"; reason: string }

const ID = /^\/r\/([A-Za-z0-9_-]{22})\/?$/

/** The share's id and key out of a page address, or nothing where the link is cut short. */
export function linkParts(path: string, hash: string) {
  const id = ID.exec(path)?.[1]
  const key = hash.replace(/^#/, "")
  return id && key ? { id, key } : undefined
}

export async function loadShare(
  path: string,
  hash: string,
  fetcher: typeof fetch = fetch,
): Promise<Loaded> {
  const parts = linkParts(path, hash)
  if (!parts) return { kind: "failed", reason: "This link is incomplete. Ask for it again." }
  let response: Response
  try {
    response = await fetcher(`/api/share?id=${parts.id}`, { cache: "no-store" })
  } catch {
    return { kind: "failed", reason: "The share couldn't be fetched. Check your connection." }
  }
  if (response.status === 404)
    return { kind: "failed", reason: "This share has expired or was deleted." }
  if (!response.ok) return { kind: "failed", reason: "The share couldn't be fetched. Try again." }
  try {
    const bytes = new Uint8Array(await response.arrayBuffer())
    const shared = readShare(await openShare(bytes, parts.key))
    const expiresAt = Number(response.headers.get("x-gots-expires")) || undefined
    return { kind: "ready", shared, expiresAt }
  } catch (error) {
    if (error instanceof ShareOpenError || error instanceof ShareReadError)
      return { kind: "failed", reason: error.message }
    return { kind: "failed", reason: "This share is damaged." }
  }
}
