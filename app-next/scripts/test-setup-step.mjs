/** Where setup opens for what this device already knows. */
import assert from "node:assert/strict"
import test from "node:test"

import { setupStep } from "../src/lib/setup-step.ts"

const signedIn = { status: "signed-in", user: {}, accountId: "a" }
const at = (account, vault) => ({ account, vault, passkeys: false, syncing: false })

test("signed out opens on welcome", () => {
  assert.equal(setupStep(at({ status: "signed-out", providers: [] }, "unknown"), 0), "welcome")
  assert.equal(setupStep(at({ status: "unavailable" }, "unknown"), 0), "welcome")
})

test("a new account locks its vault first", () => {
  assert.equal(setupStep(at(signedIn, "missing"), 0), "sync")
})

test("a returning account unlocks", () => {
  assert.equal(setupStep(at(signedIn, "locked"), 3), "unlock")
})

test("an unlocked vault links a bot, or shows the ones it has", () => {
  assert.equal(setupStep(at(signedIn, "unlocked"), 0), "link")
  assert.equal(setupStep(at(signedIn, "unlocked"), 2), "found")
})
