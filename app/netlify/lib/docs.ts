/**
 * An opaque per-user document store for sync. Clients encrypt every document before it leaves the
 * browser, so this only checks names, sizes and versions; it never sees a plaintext field.
 */

export interface DocStore {
  getWithMetadata(
    key: string,
    options: { type: "json" },
  ): Promise<{ data: unknown; etag?: string } | null>
  setJSON(
    key: string,
    data: unknown,
    options: { onlyIfMatch: string } | { onlyIfNew: boolean },
  ): Promise<{ modified: boolean; etag?: string }>
  delete(key: string): Promise<void>
}

/**
 * The seven names the store serves, and only those: `vault`, `bots`, `prompts`, `settings`, `reads`,
 * `shares` and `code`. A name absent from this allowlist — anything a client invents — is refused,
 * never read.
 */
const DOCUMENTS = ["vault", "bots", "prompts", "settings", "reads", "shares", "code"] as const

type DocumentName = (typeof DOCUMENTS)[number]

const isDocument = (name: string): name is DocumentName =>
  (DOCUMENTS as readonly string[]).includes(name)

const USER = /^[A-Za-z0-9_-]{1,128}$/
const MAX_BYTES = 1024 * 1024

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } })
}

function error(message: string, status: number) {
  return json({ error: message }, status)
}

/** Everything this id ever stored here — the seven documents, its vault among them, nothing else. */
export async function forgetDocs(userId: string, store: DocStore): Promise<void> {
  if (!USER.test(userId)) return
  for (const doc of DOCUMENTS) await store.delete(`${userId}/${doc}`)
}

export async function handleDocs(req: Request, userId: string, store: DocStore) {
  const query = new URL(req.url).searchParams
  if (!USER.test(userId)) return error("Unsupported user id", 400)

  /**
   * Every document this account has, in one read: what a device asks before it merges, so six
   * documents cost one request rather than six (`GET ?docs=all`). The vault rides the same answer,
   * since a device that is opening its account wants it anyway.
   */
  if (req.method === "GET" && query.get("docs") === "all") {
    const docs: Record<string, { etag?: string; data: unknown } | null> = {}
    await Promise.all(
      DOCUMENTS.map(async (name) => {
        const entry = await store.getWithMetadata(`${userId}/${name}`, { type: "json" })
        docs[name] = entry ? { etag: entry.etag, data: entry.data } : null
      }),
    )
    return json({ docs })
  }

  /**
   * The documents a pass changed, written in one request (`POST ?route=write`). Each write is still
   * made over the etag it was read at, so the answer says `conflict` for one another device moved
   * and the device re-reads that document alone.
   */
  if (req.method === "POST" && query.get("route") === "write") {
    const raw = await req.text()
    let body: { writes?: unknown }
    try {
      body = JSON.parse(raw)
    } catch {
      return error("Invalid JSON", 400)
    }
    const writes = (body as { writes?: unknown })?.writes
    if (!Array.isArray(writes) || !writes.length) return error("Nothing to write", 400)
    if (writes.length > DOCUMENTS.length) return error("Too many documents", 400)
    const checked: { doc: DocumentName; data: unknown; etag?: string }[] = []
    // Every write is checked before any is made, so a name this route may not write leaves the
    // documents beside it untouched.
    for (const write of writes as { doc?: unknown; data?: unknown; etag?: unknown }[]) {
      if (!isDocument(String(write?.doc ?? ""))) return error("Unknown document", 400)
      const { doc, data, etag } = write
      if (!data || typeof data !== "object" || Array.isArray(data)) return error("Invalid data", 400)
      if (etag !== undefined && typeof etag !== "string") return error("Invalid etag", 400)
      if (JSON.stringify(data).length > MAX_BYTES) return error("Document too large", 413)
      checked.push({ doc: doc as DocumentName, data, etag })
    }
    const answers = []
    for (const { doc, data, etag } of checked) {
      const result = await store.setJSON(
        `${userId}/${doc}`,
        data,
        etag ? { onlyIfMatch: etag } : { onlyIfNew: true },
      )
      answers.push(result.modified ? { doc, etag: result.etag } : { doc, conflict: true })
    }
    return json({ writes: answers })
  }

  const doc = query.get("doc") ?? ""
  if (!isDocument(doc)) return error("Unknown document", 400)
  const key = `${userId}/${doc}`

  if (req.method === "GET") {
    const entry = await store.getWithMetadata(key, { type: "json" })
    if (!entry) return error("Not found", 404)
    return json({ etag: entry.etag, data: entry.data })
  }

  if (req.method === "PUT") {
    const raw = await req.text()
    if (raw.length > MAX_BYTES) return error("Document too large", 413)
    let body: { data?: unknown; etag?: unknown }
    try {
      body = JSON.parse(raw)
    } catch {
      return error("Invalid JSON", 400)
    }
    const { data, etag } = body ?? {}
    if (!data || typeof data !== "object" || Array.isArray(data)) return error("Invalid data", 400)
    if (etag !== undefined && typeof etag !== "string") return error("Invalid etag", 400)
    // A write must name the version it read, so two devices can't overwrite each other blindly.
    const result = await store.setJSON(
      key,
      data,
      etag ? { onlyIfMatch: etag } : { onlyIfNew: true },
    )
    if (!result.modified) return error("Changed since it was read", 412)
    return json({ etag: result.etag })
  }

  if (req.method === "DELETE") {
    await store.delete(key)
    return new Response(null, { status: 204 })
  }

  return error("Method not allowed", 405)
}
