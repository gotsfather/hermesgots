/**
 * Signing in is a button per provider the deploy has, and none for one it hasn't.
 *
 * A provider is enabled in Netlify's dashboard, not in this repository, so the app has to ask
 * Identity which ones exist and draw exactly those: a deploy with Google off shows GitHub alone, and
 * one with neither shows no sign-in surface at all (the app runs without an account).
 *
 * There is no browser here, so Identity's settings answer stands in for the dashboard, and the
 * session is nobody's: no `nf_jwt`, so Identity's own user read answers 401.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { AccountSettings } from "@/components/account-settings"
import { loadAccount } from "@/lib/account"
import { signOut, startSync } from "@/lib/sync"
import { findText, json, mount, seedSettings, settle, until } from "./component-kit.tsx"

/** Which providers this deploy has enabled, as the dashboard would set them. */
let external: Record<string, boolean> = { github: true, google: true }

globalThis.fetch = (async (input: RequestInfo | URL) => {
  const raw = input instanceof Request ? input.url : String(input)
  const url = new URL(raw, "http://localhost:3000")
  if (url.pathname === "/.netlify/identity/settings")
    return json({ external, autoconfirm: false, disable_signup: false })
  // Nobody is signed in, and no function answers an account that isn't.
  return json({ error: "Unauthorized" }, 401)
}) as typeof fetch

test.after(async () => {
  await signOut()
})

test("a deploy with both providers draws a button each", async () => {
  await seedSettings({ onboarded: true })
  await startSync()
  await settle()
  await mount(<AccountSettings />, async () => {
    await until(async () => Boolean(findText("button", "Sign in with GitHub")), "the GitHub button")
    assert.ok(findText("button", "Sign in with Google"), "and the Google button beside it")
  })
})

test("a deploy with only Google draws only Google's", async () => {
  external = { google: true }
  assert.deepEqual(await loadAccount(), { status: "signed-out", providers: ["google"] })
})

test("a deploy with neither offers no sign-in at all", async () => {
  external = {}
  assert.deepEqual(await loadAccount(), { status: "unavailable" })
})
