/** Where setup opens for what this device already knows. */
import assert from "node:assert/strict"
import test from "node:test"

import { legacySetupStep, setupStep } from "../src/lib/setup-step.ts"

const signedIn = { status: "signed-in", user: {}, accountId: "a" }
const at = (account, vault) => ({ account, vault, passkeys: false, syncing: false })
const syncServer = { url: "https://hermes.example", key: "secret", group: "group-1" }

test("a device with no sync server opens on welcome", () => {
  assert.equal(setupStep({ syncServer: null, bots: 0 }), "welcome")
  assert.equal(setupStep({ syncServer: null, bots: 2 }), "welcome")
})

test("a linked sync server links a bot, or shows the ones it has", () => {
  assert.equal(setupStep({ syncServer, bots: 0 }), "link")
  assert.equal(setupStep({ syncServer, bots: 2 }), "found")
})

test("the current screen maps a signed-out or unknown account to welcome", () => {
  assert.equal(
    legacySetupStep(at({ status: "signed-out", providers: [] }, "unknown"), 0),
    "welcome",
  )
  assert.equal(legacySetupStep(at({ status: "unavailable" }, "unknown"), 0), "welcome")
})

test("the current screen locks a new account's vault first", () => {
  assert.equal(legacySetupStep(at(signedIn, "missing"), 0), "sync")
})

test("the current screen unlocks a returning account", () => {
  assert.equal(legacySetupStep(at(signedIn, "locked"), 3), "unlock")
})

test("the current screen links a bot, or shows the ones it has, from an unlocked vault", () => {
  assert.equal(legacySetupStep(at(signedIn, "unlocked"), 0), "link")
  assert.equal(legacySetupStep(at(signedIn, "unlocked"), 2), "found")
})
