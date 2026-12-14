/**
 * What a bot's providers are kept for (ADR 0259): an answer a section drew, the one a write landed
 * over it, and the minute after which a host is asked again.
 *
 * Two hosts' answers never meet — the cache is keyed by connection — and every landing moves the
 * version the sections subscribe to, so a section that drew a key hears about the one written.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { PROVIDERS_MS } from "../src/lib/freshness.ts"
import {
  cachedLlmProviders,
  forgetLlmProviders,
  hearLlmProviders,
  keepLlmProviders,
  llmProvidersVersion,
} from "../src/lib/provider-cache.ts"

const block = (label) => ({ providers: [{ slug: "openai", label }], endpoints: [] })

test("an answer is handed back to the section that asks for it again", () => {
  keepLlmProviders("bot-1", block("First"))
  assert.equal(cachedLlmProviders("bot-1").providers[0].label, "First")
  keepLlmProviders("bot-1", block("Second"))
  assert.equal(
    cachedLlmProviders("bot-1").providers[0].label,
    "Second",
    "the answer that landed last is the one drawn",
  )
})

test("one host's providers are never another's", () => {
  keepLlmProviders("bot-a", block("A"))
  keepLlmProviders("bot-b", block("B"))
  assert.equal(cachedLlmProviders("bot-a").providers[0].label, "A")
  assert.equal(cachedLlmProviders("bot-b").providers[0].label, "B")
  assert.equal(cachedLlmProviders("bot-c"), undefined, "a host that never answered holds nothing")
  assert.equal(cachedLlmProviders(""), undefined, "and neither does no host at all")
})

test("an answer past its life is asked for again, and one that landed is not", () => {
  const landed = Date.now()
  keepLlmProviders("bot-age", block("Aged"), landed)
  assert.ok(
    cachedLlmProviders("bot-age", { now: landed + PROVIDERS_MS - 1 }),
    "inside the minute the answer stands",
  )
  assert.equal(
    cachedLlmProviders("bot-age", { now: landed + PROVIDERS_MS }),
    undefined,
    "and at the minute it is worth asking again",
  )
  assert.equal(
    cachedLlmProviders("bot-age", { trusted: false })?.providers[0].label,
    "Aged",
    "a caller that only wants what is held still gets it",
  )
})

test("a landing is heard by every section standing over the bot", () => {
  let heard = 0
  let quiet = false
  const stop = hearLlmProviders(() => {
    heard += 1
  })
  const quietStop = hearLlmProviders(() => {
    quiet = true
  })
  const before = llmProvidersVersion()
  keepLlmProviders("bot-hears", block("Landing"))
  assert.equal(heard, 1, "the section redraws from the answer that landed")
  assert.ok(llmProvidersVersion() > before, "and the version moves, so React re-reads it")
  quietStop()
  keepLlmProviders("bot-hears", block("Again"))
  assert.equal(quiet, true, "a section that stopped listening heard the earlier landing only")
  stop()
  keepLlmProviders("bot-hears", block("Third"))
  assert.equal(heard, 2, "and one that stopped hears nothing more")
})

test("a bot forgotten holds nothing, so its next screen reads the host", () => {
  keepLlmProviders("bot-gone", block("Gone"))
  forgetLlmProviders("bot-gone")
  assert.equal(cachedLlmProviders("bot-gone"), undefined)
})
