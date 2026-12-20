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
  clearLinkedHostCredentials,
  giveLinkedHostCredentials,
  revokeAccountHosts,
} from "@/lib/account-hosts"
import { currentAccount, isSignedIn, setAccount, subscribeAccount } from "@/lib/account-state"
import { forgetCommunity } from "@/lib/community"
import { readLocal, writeLocal } from "@/lib/local"
import { stopFirebaseOnSignOut } from "@/lib/push"

const PENDING_KEY = "account-sign-in"
/** A sign-in return older than this is no return: a plain open clears the mark and mints nothing. */
const PENDING_MS = 10 * 60_000

let started = false

/** The session as Settings draws it: loading, signed out, signed in, or unavailable. */
export function useAccountSession(): Account {
  const account = useSyncExternalStore(subscribeAccount, currentAccount, currentAccount)
  useEffect(() => {
    startAccountSession()
  }, [])
  return account
}

export { currentAccount, isSignedIn }

function takePendingSignIn(): boolean {
  const raw = readLocal(PENDING_KEY)
  if (!raw) return false
  writeLocal(PENDING_KEY, null)
  const at = Number(raw)
  return Number.isFinite(at) && Date.now() - at < PENDING_MS
}

/**
 * Reads Identity once and starts watching it. One session serves the whole app: main starts it at
 * entry, and Settings starts it too for a screen mounted on its own.
 */
export function startAccountSession() {
  if (started) return
  started = true
  watchAccount((account) => {
    setAccount(account)
    if (account.status === "signed-in" && takePendingSignIn())
      void giveLinkedHostCredentials().catch(() => undefined)
  })
  void refreshAccount().catch(() => {
    if (currentAccount().status === "loading") setAccount({ status: "unavailable" })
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
  setAccount(account)
  if (account.status === "signed-in" && takePendingSignIn()) await giveLinkedHostCredentials()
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
  await stopFirebaseOnSignOut()
  await clearLinkedHostCredentials()
  forgetCommunity()
  await identitySignOut()
  writeLocal(PENDING_KEY, null)
  if (currentAccount().status !== "signed-out") setAccount(signedOut())
}

/** Forgets documents another sign-in of the same address left sealed. */
export async function forgetOrphanDocuments(): Promise<number> {
  const forgotten = await forgetOrphans()
  const account = currentAccount()
  if (account.status === "signed-in") setAccount({ ...account, orphanedAt: undefined })
  return forgotten
}
