/**
 * The one-time import of the deprecated app's sealed Netlify documents onto this device's sync
 * host: on the first link, read the old Identity session and data key, pull `bots`, `prompts`,
 * `settings`, `shares` and `code`, unseal each with the old key and merge each into the host's
 * plaintext document. A device without the old session or key skips quietly; a failed write leaves
 * the import pending for the next sync.
 */
import type { DocTransport } from "./doc-transport.ts"
import { READ_TIMEOUT_MS } from "./freshness.ts"
import { legacyDocCodec } from "./legacy-doc-codec.ts"
import { readLocal, writeLocal } from "./local.ts"
import { isNative } from "./platform.ts"
import { plaintextCodec, SYNC_DOCUMENTS, syncDocument, type SyncDocument } from "./sync-engine.ts"

/** Set once every old document has landed, so later sync passes never ask Netlify again. */
export const LEGACY_IMPORT_DONE_KEY = "legacy-import-done"
const DONE = "1"

const OLD_DATABASE = "gots"
const OLD_VAULT_STORE = "vault"
const OLD_KEY_ROW = "key"
const OLD_ANDROID_TOKENS_KEY = "gots-identity"

/** The old data key and the old account id its documents' associated data names. */
export interface LegacyKey {
  userId: string
  key: CryptoKey
}

/** Reads one sealed old document, or null when the old account never wrote it. */
export type LegacyDocReader = (
  session: string,
  doc: SyncDocument,
) => Promise<unknown | null> | unknown | null

export interface LegacyImportOptions {
  readSession: () => Promise<string | null> | string | null
  readKey: () => Promise<LegacyKey | null> | LegacyKey | null
  readDoc: LegacyDocReader
  host: DocTransport
}

export type LegacyImportResult = "done" | "imported" | "skipped"

export function legacyImportDone() {
  return readLocal(LEGACY_IMPORT_DONE_KEY) === DONE
}

function tokenFromCookie(cookie: string): string | null {
  const match = /(?:^|;\s*)nf_jwt=([^;]*)/.exec(cookie)
  if (!match) return null
  try {
    return decodeURIComponent(match[1]) || null
  } catch {
    return null
  }
}

function tokenFromOldAndroidTokens(raw: string | null): string | null {
  if (!raw) return null
  try {
    const tokens = JSON.parse(raw) as { access?: unknown }
    return typeof tokens.access === "string" && tokens.access ? tokens.access : null
  } catch {
    return null
  }
}

/**
 * The old Netlify Identity session's access token: the `nf_jwt` cookie `@netlify/identity` writes
 * on the web, or the deprecated Android app's `gots-identity` local tokens.
 */
export function readLegacySession(native = isNative()): string | null {
  if (native) {
    try {
      return tokenFromOldAndroidTokens(
        globalThis.localStorage?.getItem(OLD_ANDROID_TOKENS_KEY) ?? null,
      )
    } catch {
      return null
    }
  }
  return tokenFromCookie(typeof document === "undefined" ? "" : document.cookie)
}

/**
 * The old data key from the deprecated app's `gots` IndexedDB database, `vault` row `key`. A
 * missing database is left uncreated; one from before the vault ever existed is left untouched.
 */
export function readLegacyKey(
  factory: IDBFactory | undefined = globalThis.indexedDB,
): Promise<LegacyKey | null> {
  if (!factory) return Promise.resolve(null)
  return new Promise((resolve, reject) => {
    let created = false
    const opening = factory.open(OLD_DATABASE)
    opening.onupgradeneeded = (event) => {
      created = event.oldVersion === 0
    }
    opening.onerror = () => reject(opening.error ?? new Error("Couldn't open the old database"))
    opening.onsuccess = () => {
      const database = opening.result
      if (!database.objectStoreNames.contains(OLD_VAULT_STORE)) {
        database.close()
        if (!created) {
          resolve(null)
          return
        }
        const removing = factory.deleteDatabase(OLD_DATABASE)
        removing.onsuccess = removing.onerror = removing.onblocked = () => resolve(null)
        return
      }
      const transaction = database.transaction(OLD_VAULT_STORE, "readonly")
      const request = transaction.objectStore(OLD_VAULT_STORE).get(OLD_KEY_ROW)
      request.onerror = () => {
        database.close()
        reject(request.error ?? new Error("Couldn't read the old vault key"))
      }
      request.onsuccess = () => {
        const row = request.result as { userId?: unknown; key?: unknown } | undefined
        database.close()
        if (row && typeof row.userId === "string" && row.userId && row.key) {
          resolve({ userId: row.userId, key: row.key as CryptoKey })
        } else {
          resolve(null)
        }
      }
    }
  })
}

/** Reads a sealed old document from the old Netlify sync function with the old session. */
export function legacyNetlifyDocs(baseUrl: string): LegacyDocReader {
  const site = baseUrl.replace(/\/+$/, "")
  return async (session, doc) => {
    const response = await fetch(
      `${site}/.netlify/functions/sync?${new URLSearchParams({ doc })}`,
      {
        headers: { Authorization: `Bearer ${session}` },
        signal: AbortSignal.timeout(READ_TIMEOUT_MS),
      },
    )
    if (response.status === 404) return null
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: unknown } | null
      const message =
        typeof body?.error === "string" && body.error
          ? body.error
          : `The old sync answered ${response.status}`
      throw new Error(message)
    }
    const body = (await response.json()) as { data?: unknown }
    return body.data ?? null
  }
}

/**
 * Merges each old sealed document into its host document, keeping anything the host already has
 * that is newer. Marks the device done only after all five documents land.
 */
export async function importLegacyDocuments({
  readSession,
  readKey,
  readDoc,
  host,
}: LegacyImportOptions): Promise<LegacyImportResult> {
  if (legacyImportDone()) return "done"
  const session = await readSession()
  if (!session) return "skipped"
  const legacyKey = await readKey()
  if (!legacyKey) return "skipped"
  const codec = legacyDocCodec(legacyKey.key, legacyKey.userId)
  for (const doc of SYNC_DOCUMENTS) {
    const sealed = await readDoc(session, doc)
    if (sealed === null || sealed === undefined) continue
    const entries = await codec.decode<unknown>(doc, sealed)
    await syncDocument<unknown>(
      host,
      plaintextCodec,
      doc,
      async () => entries,
      async () => {},
    )
  }
  writeLocal(LEGACY_IMPORT_DONE_KEY, DONE)
  return "imported"
}

/** The app-facing import: the old browser/Android session, key and Netlify reader, one host. */
export function importLegacyNetlify(baseUrl: string, host: DocTransport) {
  return importLegacyDocuments({
    readSession: () => readLegacySession(),
    readKey: () => readLegacyKey(),
    readDoc: legacyNetlifyDocs(baseUrl),
    host,
  })
}
