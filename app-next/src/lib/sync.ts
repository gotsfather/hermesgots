import { useSyncExternalStore } from "react"

import {
  getDoc,
  loadAccount,
  putDoc,
  signedOut,
  signOut as identitySignOut,
  watchAccount,
  type Account,
} from "@/lib/account"
import { forgetCommunity } from "@/lib/community"
import { clearAccountData, db, deleteProfile, type Profile } from "@/lib/db"
import { syncCanvasWidgetBot } from "@/lib/canvas-widget-native"
import { syncDocument, type DocStore } from "@/lib/doc-sync"
import type { Doc, Entry } from "@/lib/merge"
import { stopRegistryReads, syncRegistry } from "@/lib/registry"
import { syncThemeDocument } from "@/lib/theme-sync"
import {
  generateDataKey,
  hasPasskeys,
  lockDown,
  newInbox,
  newRecoveryCode,
  newVault,
  openInbox,
  passkeyWrapper,
  recoveryWrapper,
  seal,
  unlockWithPasskey,
  unlockWithRecoveryCode,
  unseal,
  type Sealed,
  type Vault,
} from "@/lib/vault"

/**
 * The account side of the new app: who is signed in, the vault that holds the account's data key,
 * and the sealed `bots` document plus the registry that fill the bot list. It reads and writes the
 * same documents today's app does, with the same sealing (`gots:<account>:<name>`), so both apps
 * share one account while the new one is built. Chat lists come with chat (milestones 3 and 5).
 */

/**
 * What each device keeps for itself and never writes into the `bots` document: the registry's
 * copies and what the device looks up on its own. The same list as today's app, so neither app
 * pushes a local value over the other's.
 */
export const LOCAL_BOT_FIELDS = [
  "disabled",
  "seenAt",
  "pluginVersion",
  "hermesProfile",
  "contextWindow",
  "contextModel",
  "imageInput",
] as const

type BotValue = Record<string, unknown>

export interface SyncState {
  account: Account
  vault: "unknown" | "missing" | "locked" | "unlocked"
  passkeys: boolean
  syncing: boolean
  error?: string
  /** Why the last registry read failed, if it did. */
  registryError?: string
}

let state: SyncState = {
  account: { status: "loading" },
  vault: "unknown",
  passkeys: false,
  syncing: false,
}
const listeners = new Set<() => void>()

function setState(patch: Partial<SyncState>) {
  state = { ...state, ...patch }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useSyncState() {
  return useSyncExternalStore(subscribe, () => state)
}

export function syncState() {
  return state
}

let remoteVault: { vault: Vault; etag?: string } | null = null

function userId() {
  return state.account.status === "signed-in" ? state.account.accountId : undefined
}

async function localKey() {
  const stored = await db.vault.get("key")
  return stored && stored.userId === userId() ? stored.key : undefined
}

function inboxAad() {
  return `gots:${userId()}:inbox`
}

/** The account's inbox public key, which link codes carry the fingerprint of. */
export function inboxPublic() {
  return remoteVault?.vault.inbox?.publicKey
}

/** This device's copy of the inbox's private key, for opening bot records plugins publish. */
export async function inboxKey() {
  const stored = await db.vault.get("inbox")
  const current = remoteVault?.vault.inbox?.keyId
  if (!stored || stored.userId !== userId()) return undefined
  return !current || stored.keyId === current ? stored : undefined
}

/** Gives a vault from before the inbox one, and keeps this device's copy of its private key. */
async function ensureInbox(dataKey: CryptoKey) {
  const id = userId()
  if (!id) return
  for (let attempt = 0; attempt < 3 && remoteVault; attempt++) {
    const { vault, etag } = remoteVault
    if (vault.inbox) {
      const stored = await inboxKey()
      if (stored?.keyId === vault.inbox.keyId) return
      const key = await openInbox(dataKey, vault.inbox, inboxAad())
      await db.vault.put({ id: "inbox", userId: id, key, keyId: vault.inbox.keyId })
      return
    }
    const { inbox, privateKey } = await newInbox(dataKey, inboxAad())
    if (await putDoc("vault", { ...vault, inbox }, etag)) {
      await db.vault.put({ id: "inbox", userId: id, key: privateKey, keyId: inbox.keyId })
      await refreshVault()
      return
    }
    // Another device wrote first, maybe with its own inbox; take whichever is there now.
    await refreshVault()
  }
}

async function refreshVault() {
  const doc = await getDoc<Vault>("vault")
  remoteVault = doc && { vault: doc.data, etag: doc.etag }
  const unlocked = Boolean(doc && (await localKey()))
  setState({
    vault: !doc ? "missing" : unlocked ? "unlocked" : "locked",
    passkeys: Boolean(doc && hasPasskeys(doc.data)),
  })
}

async function keep(dataKey: CryptoKey) {
  const id = userId()
  if (!id) throw new Error("Sign in first.")
  await db.vault.put({ id: "key", userId: id, key: await lockDown(dataKey) })
  setState({ vault: "unlocked", error: undefined })
  void syncNow()
}

function passkeyUser() {
  if (state.account.status !== "signed-in") throw new Error("Sign in first.")
  const { user, accountId } = state.account
  const name = user.email ?? user.name ?? "Gots"
  return { id: accountId, name, displayName: user.name ?? name }
}

/** A first run held in memory until its recovery code has been saved. */
export interface PendingSetup {
  recoveryCode: string
  /** Adds this device's passkey to the vault about to be written. Cancelling changes nothing. */
  addPasskey: () => Promise<void>
  /** Writes the vault, its inbox and this device's key. */
  confirm: () => Promise<void>
}

/**
 * First-time setup: a new data key wrapped by a recovery code. Nothing reaches the server until
 * `confirm`, so a tab closed on the code screen leaves no vault wrapped by a code nobody saved.
 */
export async function setUpSync(): Promise<PendingSetup> {
  const dataKey = await generateDataKey()
  const vault = newVault()
  const recoveryCode = newRecoveryCode()
  vault.wrappers.push(await recoveryWrapper(dataKey, recoveryCode))
  const { inbox, privateKey } = await newInbox(dataKey, inboxAad())
  vault.inbox = inbox
  return {
    recoveryCode,
    addPasskey: async () => {
      vault.wrappers.push(await passkeyWrapper(dataKey, vault, passkeyUser()))
    },
    confirm: async () => {
      if (!(await putDoc("vault", vault))) {
        await refreshVault()
        throw new Error("Sync was already set up from another device. Unlock it instead.")
      }
      await refreshVault()
      await db.vault.put({ id: "inbox", userId: userId()!, key: privateKey, keyId: inbox.keyId })
      await keep(dataKey)
    },
  }
}

export async function unlockSyncWithPasskey() {
  if (!remoteVault) throw new Error("Sync isn’t set up yet.")
  await keep(await unlockWithPasskey(remoteVault.vault))
}

export async function unlockSyncWithRecoveryCode(code: string) {
  if (!remoteVault) throw new Error("Sync isn’t set up yet.")
  await keep(await unlockWithRecoveryCode(remoteVault.vault, code))
}

export async function signOut() {
  stopRegistryReads()
  await identitySignOut().catch(() => undefined)
  remoteVault = null
  await clearAccountData()
  forgetCommunity()
  setState({ account: signedOut(), vault: "unknown", passkeys: false, error: undefined })
}

async function readDoc<T>(key: CryptoKey, name: string) {
  const doc = await getDoc<Sealed>(name)
  if (!doc) return { entries: {} as Doc<T>, etag: undefined }
  const entries = await unseal<Doc<T>>(key, doc.data, `gots:${userId()}:${name}`)
  return { entries, etag: doc.etag }
}

async function writeDoc<T>(key: CryptoKey, name: string, entries: Doc<T>, etag?: string) {
  return putDoc(name, await seal(key, entries, `gots:${userId()}:${name}`), etag)
}

function docStore(key: CryptoKey): DocStore {
  return {
    read: <T>(name: string) => readDoc<T>(key, name),
    write: <T>(name: string, entries: Doc<T>, etag?: string) =>
      writeDoc<T>(key, name, entries, etag),
  }
}

/**
 * Pulls a document, merges it with this device's records and writes it back if this device had
 * anything newer. Retries when another device wrote in between.
 */
async function syncDoc<T>(
  key: CryptoKey,
  name: string,
  local: () => Promise<Doc<T>>,
  apply: (pull: [string, Entry<T>][]) => Promise<void>,
) {
  return syncDocument<T>(docStore(key), name, local, apply)
}

/** The synced part of a bot: everything but its id, its clock and this device's own fields. */
export function botValue(profile: Profile): BotValue {
  const { id: _id, updatedAt: _updatedAt, ...value } = profile as Record<string, unknown>
  for (const field of LOCAL_BOT_FIELDS) delete value[field]
  return value
}

/** A pulled record laid over this device's row: its own fields stay, everything else is the record's. */
export function botRow(id: string, entry: Entry<BotValue>, current: Profile | undefined): Profile {
  const local = Object.fromEntries(
    LOCAL_BOT_FIELDS.filter((f) => current?.[f] !== undefined).map((f) => [f, current?.[f]]),
  )
  return { ...entry.value, ...local, id, updatedAt: entry.at } as Profile
}

const botTombstones = () => db.tombstones.where("id").startsWith("bot:").toArray()

async function localBots(): Promise<Doc<BotValue>> {
  const doc: Doc<BotValue> = {}
  for (const profile of await db.profiles.toArray()) {
    doc[profile.id] = { at: profile.updatedAt, value: botValue(profile) }
  }
  // Only a bot's own tombstone is a bot removal: a chat's names the bot it belonged to.
  for (const tombstone of await botTombstones()) {
    doc[tombstone.profileId] = { at: tombstone.deletedAt, deleted: true }
  }
  return doc
}

async function syncBots(key: CryptoKey) {
  const merged = await syncDoc<BotValue>(key, "bots", localBots, async (pull) => {
    for (const [id, entry] of pull) {
      if (entry.deleted) {
        if (await db.profiles.get(id)) await deleteProfile(id, { remote: true })
      } else if (entry.value) {
        const row = await db.transaction("rw", db.profiles, db.tombstones, async () => {
          const before = await db.profiles.get(id)
          const after = botRow(id, entry, before)
          await db.profiles.put(after)
          await db.tombstones.delete(`bot:${id}`)
          return before && (before.baseUrl !== after.baseUrl || before.apiKey !== after.apiKey)
            ? after
            : undefined
        })
        // Another device moved the bot to a new host or key: its home screen widgets follow.
        if (row) void syncCanvasWidgetBot(row)
      }
    }
  })
  // Pushed removals live on in the merged document; the row that says so can go.
  for (const tombstone of await botTombstones()) {
    if (merged[tombstone.profileId]?.at === tombstone.deletedAt)
      await db.tombstones.delete(tombstone.id)
  }
}

/**
 * Carries the device's theme choice through the account's own appearance document, apart from
 * today's `settings` record: this device writes its choice on the clock it moved, and adopts the
 * account's when that one is newer.
 */
async function syncTheme(key: CryptoKey) {
  await syncThemeDocument(docStore(key))
}

async function currentKey() {
  return state.vault === "unlocked" ? localKey() : undefined
}

let running: Promise<void> | undefined
let again = false

/** The bots document and the registry, one pass at a time; a call during a pass runs once more. */
export function syncNow(): Promise<void> {
  if (running) {
    again = true
    return running
  }
  setState({ syncing: true })
  running = (async () => {
    do {
      again = false
      const key = await currentKey()
      if (!key) break
      try {
        await ensureInbox(key)
        await syncBots(key)
        try {
          await syncTheme(key)
        } catch (error) {
          // The theme isn't worth the bots and the registry this pass carries.
          console.debug("[gots] Syncing the theme failed:", error)
        }
        setState({ error: undefined })
      } catch (error) {
        setState({ error: error instanceof Error ? error.message : "Sync failed" })
      }
      await pullRegistry()
    } while (again)
  })().finally(() => {
    running = undefined
    setState({ syncing: false })
  })
  return running
}

async function pullRegistry() {
  try {
    await syncRegistry()
    setState({ registryError: undefined })
  } catch (error) {
    setState({ registryError: error instanceof Error ? error.message : "Couldn’t refresh bots" })
  }
}

/** Reads the registry now, for the screen that waits on a bot to link. */
export async function refreshBots() {
  if (state.vault !== "unlocked") return
  try {
    const key = await currentKey()
    if (key && !(await inboxKey())) await ensureInbox(key)
  } catch (error) {
    setState({ registryError: error instanceof Error ? error.message : "Couldn’t open the inbox" })
    return
  }
  await pullRegistry()
}

/** Reads the vault for the signed-in account, then syncs; a failure is kept in `error`. */
async function openVault() {
  try {
    await refreshVault()
    setState({ error: undefined })
    void syncNow()
  } catch (error) {
    // A key already on this device keeps the app usable while the sync function is unreachable.
    const unlocked = Boolean(await localKey())
    setState({
      vault: unlocked ? "unlocked" : state.vault,
      error: error instanceof Error ? error.message : "Sync failed",
    })
  }
}

/** Asks for the vault again, after the first read failed. */
export async function retrySync() {
  if (state.account.status === "signed-in") await openVault()
}

let started = false

/** Signs in from a redirect if there is one, then keeps this device in sync. */
export async function startSync() {
  if (started) return
  started = true
  const onAccount = async (account: Account) => {
    setState({ account })
    if (account.status === "signed-in") await openVault()
  }
  await onAccount(await loadAccount())
  if (state.account.status !== "unavailable") {
    watchAccount((account) => {
      const before = userId()
      const after = account.status === "signed-in" ? account.accountId : undefined
      // Token refreshes re-announce the same user; only a change of user matters here.
      if (before !== after) void onAccount(account)
    })
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void syncNow()
  })
}
