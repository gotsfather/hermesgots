/**
 * When a `browser_vault` call asks the app to unlock a password manager, and what the host's
 * managers read as. Matched by the tool's word, never its sentence.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { asksForUnlock, lockedSources, vaultSources } from "../src/lib/vault-unlock.ts"

const call = (result) => ({ tool: "browser_vault", result: JSON.stringify(result) })

test("a session that cannot prompt for the master password asks for the card", () => {
  assert.equal(
    asksForUnlock(
      call({ success: false, error_type: "unlock_unavailable", error: "Bitwarden is locked" }),
    ),
    true,
  )
  assert.equal(asksForUnlock(call({ success: false, error_type: "unlock_required" })), true)
})

test("a listing that names a locked manager asks for it too", () => {
  const listed = {
    success: true,
    items: [],
    locked: [{ backend: "bitwarden", display_name: "Bitwarden" }],
  }
  assert.equal(asksForUnlock(call(listed)), true)
  assert.equal(asksForUnlock(call({ success: true, items: [], locked: [] })), false)
})

test("a result cut short by the stream's preview is still read", () => {
  const whole = JSON.stringify({
    success: false,
    error_type: "unlock_unavailable",
    error: "x".repeat(600),
  })
  assert.equal(asksForUnlock({ tool: "browser_vault", result: whole.slice(0, 500) }), true)
})

test("anything else asks for nothing", () => {
  assert.equal(asksForUnlock(call({ success: true, backend: "bitwarden" })), false)
  assert.equal(asksForUnlock(call({ success: false, error_type: "unlock_cancelled" })), false)
  assert.equal(
    asksForUnlock(
      call({
        success: false,
        error_type: "prompt_unavailable",
        error: "No client answered the one-time-code prompt",
      }),
    ),
    false,
  )
  // Every prompt nobody answered shares the word, and an API server turn never reaches the unlock
  // one, so none of them is an unlock card, however its sentence reads or wherever it is cut.
  for (const error of [
    "No client answered the unlock prompt",
    "This session cannot ask the user for a login (headless/cron/API).",
    "x".repeat(600) + " one-time-code",
  ])
    assert.equal(
      asksForUnlock({
        tool: "browser_vault",
        result: JSON.stringify({ error_type: "prompt_unavailable", error }).slice(0, 500),
      }),
      false,
    )
  assert.equal(
    asksForUnlock({
      tool: "terminal",
      result: JSON.stringify({ error_type: "unlock_unavailable" }),
    }),
    false,
  )
  assert.equal(asksForUnlock({ tool: "browser_vault" }), false)
  assert.equal(asksForUnlock({ tool: "browser_vault", result: "plain words" }), false)
})

test("the host's managers are read field by field", () => {
  const sources = vaultSources({
    sources: [
      {
        name: "onepassword",
        display_name: "1Password",
        enabled: false,
        installed: false,
        unlocked: false,
      },
      {
        name: "bitwarden",
        display_name: "Bitwarden",
        enabled: true,
        installed: true,
        unlocked: false,
      },
      { display_name: "No name" },
      null,
    ],
  })
  assert.deepEqual(
    sources.map((s) => s.name),
    ["onepassword", "bitwarden"],
  )
  assert.deepEqual(
    lockedSources(sources).map((s) => s.displayName),
    ["Bitwarden"],
  )
  assert.deepEqual(vaultSources({}), [])
  assert.deepEqual(vaultSources(null), [])
})
