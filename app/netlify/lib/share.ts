/**
 * The share store: sealed missions a signed-in user uploads for a link, kept until they expire.
 *
 * The bytes are sealed in the app with a key that only the link's fragment carries
 * (`src/lib/share-crypto.ts`), so nothing here can read a share. Nothing here names who shared it
 * either: a share is its bytes, when it expires and the hash of the token that deletes it, and the
 * daily limit is counted under a hash of the day and the account, so two days' counts can't be told
 * to be one person's. A share lives at most 30 days, and the daily sweep takes what has expired.
 */

export interface ShareStore {
  getWithMetadata(
    key: string,
    options: { type: "json" },
  ): Promise<{ data: unknown; etag?: string } | null>
  setJSON(
    key: string,
    data: unknown,
    options?: { onlyIfMatch: string } | { onlyIfNew: boolean },
  ): Promise<{ modified: boolean; etag?: string }>
  delete(key: string): Promise<void>
  list(options: { prefix: string }): Promise<{ blobs: { key: string }[] }>
}

/** The lifetimes a sharer can pick, in days. */
export const SHARE_DAYS = [1, 7, 14, 30] as const
export const MAX_SHARE_BYTES = 512 * 1024
export const DAILY_SHARES = 10
const DAY_MS = 86_400_000
/** The sealing's own version byte and its IV and GCM tag: the least a sealed share can be. */
const LEAST_BYTES = 1 + 12 + 16
const ID = /^[A-Za-z0-9_-]{22}$/
const TOKEN = /^[A-Za-z0-9_-]{43}$/
/** A sealed share at the cap, in base64url, with room for the JSON around it. */
const MAX_BODY_CHARS = Math.ceil((MAX_SHARE_BYTES * 4) / 3) + 64

interface ShareRecord {
  data: string
  expiresAt: number
  deleteHash: string
}

export type ShareCaller = { kind: "user"; userId: string } | null

export interface ShareEnv {
  store: ShareStore
  caller: ShareCaller
  now: number
}

const b64url = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url")
const random = (bytes: number) => b64url(crypto.getRandomValues(new Uint8Array(bytes)))
const sha256 = async (text: string) =>
  Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))).toString("hex")
const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10)
const bodyOf = (text: string): Record<string, unknown> => {
  try {
    const body = JSON.parse(text)
    return typeof body === "object" && body !== null ? body : {}
  } catch {
    return {}
  }
}
const fail = (status: number, error: string) => Response.json({ error }, { status })

async function read<T>(store: ShareStore, key: string) {
  const entry = await store.getWithMetadata(key, { type: "json" })
  return entry ? { data: entry.data as T, etag: entry.etag } : null
}

/** Counts one upload against today's limit, refusing it once the day's ten are spent. */
async function spend(store: ShareStore, userId: string, now: number) {
  const day = dayOf(now)
  const key = `limits/${day}/${await sha256(`${day}:${userId}`)}`
  for (let attempt = 0; attempt < 4; attempt++) {
    const current = await read<{ count: number }>(store, key)
    const count = current?.data.count ?? 0
    if (count >= DAILY_SHARES) return false
    const result = await store.setJSON(
      key,
      { count: count + 1 },
      current?.etag ? { onlyIfMatch: current.etag } : { onlyIfNew: true },
    )
    if (result.modified) return true
  }
  throw new Error("Changed too often")
}

async function upload(req: Request, env: ShareEnv) {
  if (!env.caller) return fail(401, "Sign in first")
  const days = Number(new URL(req.url).searchParams.get("days"))
  if (!SHARE_DAYS.includes(days as (typeof SHARE_DAYS)[number]))
    return fail(400, "A share lasts 1, 7, 14 or 30 days.")
  // The app's signed-in call carries JSON on the web and in the Android app alike, so the bytes
  // ride as base64url: a third more than the bytes, which the declared length is held to first.
  const declared = Number(req.headers.get("content-length"))
  if (declared > MAX_BODY_CHARS) return fail(413, "This mission is too large to share.")
  const text = await req.text()
  if (text.length > MAX_BODY_CHARS) return fail(413, "This mission is too large to share.")
  const data = bodyOf(text).data
  if (typeof data !== "string" || !/^[A-Za-z0-9_-]*$/.test(data))
    return fail(400, "That isn't a sealed share.")
  const bytes = new Uint8Array(Buffer.from(data, "base64url"))
  if (bytes.byteLength > MAX_SHARE_BYTES) return fail(413, "This mission is too large to share.")
  if (bytes.byteLength < LEAST_BYTES || bytes[0] !== 1)
    return fail(400, "That isn't a sealed share.")
  if (!(await spend(env.store, env.caller.userId, env.now)))
    return fail(429, `You can share ${DAILY_SHARES} missions a day. Try again tomorrow.`)
  const id = random(16)
  const deleteToken = random(32)
  const expiresAt = env.now + days * DAY_MS
  const record: ShareRecord = {
    data: b64url(bytes),
    expiresAt,
    deleteHash: await sha256(deleteToken),
  }
  await env.store.setJSON(`shares/${id}`, record)
  // The sweep reads expiries by day, so it never opens a share to learn when it ends.
  await env.store.setJSON(`expiry/${dayOf(expiresAt)}/${id}`, {})
  return Response.json({ id, deleteToken, expiresAt }, { status: 201 })
}

async function fetchShare(id: string, env: ShareEnv) {
  const entry = await read<ShareRecord>(env.store, `shares/${id}`)
  if (!entry || entry.data.expiresAt <= env.now)
    return fail(404, "This share has expired or was deleted.")
  return new Response(Buffer.from(entry.data.data, "base64url"), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Cache-Control": "no-store",
      "X-Gots-Expires": String(entry.data.expiresAt),
      "Access-Control-Expose-Headers": "X-Gots-Expires",
    },
  })
}

async function remove(req: Request, id: string, env: ShareEnv) {
  if (!env.caller) return fail(401, "Sign in first")
  const token = bodyOf(await req.text()).deleteToken
  if (typeof token !== "string") return fail(403, "That isn't this share's delete token.")
  if (!TOKEN.test(token)) return fail(403, "That isn't this share's delete token.")
  const entry = await read<ShareRecord>(env.store, `shares/${id}`)
  if (!entry) return new Response(null, { status: 204 })
  if (entry.data.deleteHash !== (await sha256(token)))
    return fail(403, "That isn't this share's delete token.")
  await env.store.delete(`shares/${id}`)
  await env.store.delete(`expiry/${dayOf(entry.data.expiresAt)}/${id}`)
  return new Response(null, { status: 204 })
}

/**
 * `POST ?days=` uploads `{ data }`, `GET ?id=` reads, and `POST ?route=delete&id=` deletes with
 * `{ deleteToken }`: both writes are the app's signed-in JSON call, which can't send a raw body or a
 * header of its own from the Android app.
 */
export async function handleShare(req: Request, env: ShareEnv): Promise<Response> {
  const query = new URL(req.url).searchParams
  if (req.method === "POST" && query.get("route") !== "delete") return upload(req, env)
  const id = query.get("id") ?? ""
  if (!ID.test(id)) return fail(404, "This share has expired or was deleted.")
  if (req.method === "GET") return fetchShare(id, env)
  if (req.method === "POST") return remove(req, id, env)
  return fail(405, "Method not allowed")
}

/** Deletes every share whose day has passed, and the daily counts from before yesterday. */
export async function sweepShares(store: ShareStore, now: number) {
  const today = dayOf(now)
  const yesterday = dayOf(now - DAY_MS)
  let shares = 0
  for (const { key } of (await store.list({ prefix: "expiry/" })).blobs) {
    const [, day, id] = key.split("/")
    // A share expiring today may still have hours left; the next sweep takes it.
    if (!day || day >= today) continue
    await store.delete(`shares/${id}`)
    await store.delete(key)
    shares++
  }
  let limits = 0
  for (const { key } of (await store.list({ prefix: "limits/" })).blobs) {
    const day = key.split("/")[1]
    if (!day || day >= yesterday) continue
    await store.delete(key)
    limits++
  }
  return { shares, limits }
}
