/**
 * The app's one account session: reads Netlify Identity once at entry, watches its changes, and
 * gives linked bot profiles their host credentials when the reader signs in.
 *
 * A plain app open with an existing session mints nothing, so someone signing out on another
 * device is not undone here. Signing in leaves a short-lived pending mark until the returned
 * session lands; that mark is what asks for the credential handoff.
 */
import { useEffect, useSyncExternalStore } from "react"

import {
  forgetOrphans,
  loadAccount,
  signIn as identitySignIn,
  signOut as identitySignOut,
  signedOut,
  watchAccount,
  type Account,
  type Provider,
} from "@/lib/account"
import {
  clearHostCredential,
  deleteDeviceRecord,
  giveHostCredential,
  hostOf,
  linkedBotProfiles,
  revokeAccountHosts,
} from "@/lib/account-hosts"
import { forgetCommunity } from "@/lib/community"
import { readLocal, writeLocal } from "@/lib/local"

const PENDING_KEY = "account-sign-in"
/** A sign-in return older than this is no return: a plain open clears the mark and mints nothing. */
const PENDING_MS = 10 * 60_000

let state: Account = { status: "loading" }
let started = false
const listeners = new Set<() => void>()

function update(next: Account) {
  state = next
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The session as Settings draws it: loading, signed out, signed in, or unavailable. */
export function useAccountSession(): Account {
  const account = useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  )
  useEffect(() => {
    startAccountSession()
  }, [])
  return account
}

export function currentAccount(): Account {
  return state
}

export function isSignedIn(): boolean {
  return state.status === "signed-in"
}

function takePendingSignIn(): boolean {
  const raw = readLocal(PENDING_KEY)
  if (!raw) return false
  writeLocal(PENDING_KEY, null)
  const at = Number(raw)
  return Number.isFinite(at) && Date.now() - at < PENDING_MS
}

async function handOffHostCredentials(): Promise<void> {
  const profiles = await linkedBotProfiles()
  await Promise.all(
    profiles.map((profile) =>
      giveHostCredential(hostOf(profile)).catch((error: unknown) => {
        console.debug("[gots] host credential handoff failed", error)
      }),
    ),
  )
}

/**
 * Reads Identity once and starts watching it. One session serves the whole app: main starts it at
 * entry, and Settings starts it too for a screen mounted on its own.
 */
export function startAccountSession() {
  if (started) return
  started = true
  watchAccount((account) => {
    update(account)
    if (account.status === "signed-in" && takePendingSignIn())
      void handOffHostCredentials().catch(() => undefined)
  })
  void refreshAccount().catch(() => {
    if (state.status === "loading") update({ status: "unavailable" })
  })
}

/** Reads Identity again, giving linked bots their credentials when a sign-in just returned. */
export async function refreshAccount(): Promise<Account> {
  let account: Account
  try {
    account = await loadAccount()
  } catch {
    account = { status: "unavailable" }
  }
  update(account)
  if (account.status === "signed-in" && takePendingSignIn()) await handOffHostCredentials()
  return account
}

/** Starts a provider's sign-in, remembering that a signed-in session landing next is a sign-in. */
export function beginSignIn(provider: Provider) {
  writeLocal(PENDING_KEY, String(Date.now()))
  try {
    identitySignIn(provider)
  } catch (error) {
    // The browser package starts the redirect and then throws its own "Redirecting" answer.
    if (error instanceof Error && error.message === "Redirecting to OAuth provider") return
    throw error
  }
}

/**
 * Stops the account's hosts, then ends the session. A refused revoke stops here and leaves the
 * account signed in, since the hosts were not stopped.
 */
export async function signOutAccount(): Promise<void> {
  await revokeAccountHosts()
  await deleteDeviceRecord()
  const profiles = await linkedBotProfiles()
  await Promise.allSettled(profiles.map((profile) => clearHostCredential(hostOf(profile))))
  forgetCommunity()
  await identitySignOut()
  writeLocal(PENDING_KEY, null)
  if (state.status !== "signed-out") update(signedOut())
}

/** Forgets documents another sign-in of the same address left sealed. */
export async function forgetOrphanDocuments(): Promise<number> {
  const forgotten = await forgetOrphans()
  if (state.status === "signed-in") update({ ...state, orphanedAt: undefined })
  return forgotten
}
