/**
 * The `stt` block's reads: what a host's answer becomes, and the one path a provider's model is held
 * at. The page this section used to draw is the host's config tab now (ADR 0234), so the rules here
 * are the ones the Dictation section still leans on.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { providerModelKey, readStt, STT_KEYS, STT_SETTINGS } from "../src/lib/stt-settings.ts"
import { rowValue } from "../src/lib/settings-values.ts"

const BLOCK = {
  values: { "stt.enabled": true, "stt.local.model": "small" },
  defaults: { "stt.enabled": true, "stt.local.model": "base", "stt.local.language": "" },
  provider: { name: "local", explicit: null, reason: null },
  providers: [{ name: "groq", key_set: false }],
  choices: [{ name: "local", key_set: null }],
  models: { local: ["base", "small"] },
}

test("a host's block is read as the values it holds and the defaults behind them", () => {
  const block = readStt(BLOCK)
  assert.ok(block, "the block is there")
  assert.equal(block.values["stt.local.model"], "small", "what the file says")
  assert.equal(block.defaults["stt.local.model"], "base", "and what Hermes falls back to")
  assert.equal(block.provider.name, "local", "the resolver's own answer rides with it")
  assert.equal(rowValue(block, "stt.local.model"), "small", "A row reads the file first")
  assert.equal(rowValue(block, "stt.local.language"), "", "and the default where it holds nothing")
})

test("a provider the resolver could not name is not read as one", () => {
  const block = readStt({ ...BLOCK, provider: { explicit: null } })
  assert.ok(block, "a block with defaults is still a block")
  assert.equal(block.provider.name, "", "no name rather than a guess")
  assert.equal(block.provider.reason, null, "and no reason the host did not give")
})

test("a host that carries no stt block has none at all", () => {
  assert.equal(readStt(null), undefined)
  assert.equal(readStt({}), undefined, "no defaults is no block")
  assert.equal(readStt({ values: { "stt.enabled": true } }), undefined, "and no page's fallback")
  assert.equal(readStt([1, 2]), undefined, "an array is not a block")
})

test("a provider's model is held where that provider's schema puts it", () => {
  assert.equal(providerModelKey("groq"), "stt.groq.model")
  assert.equal(providerModelKey("openai"), "stt.openai.model")
  assert.equal(providerModelKey("elevenlabs"), "stt.elevenlabs.model_id", "ElevenLabs' own spelling")
})

test("the two features a host can advertise are the names the app tests", () => {
  assert.equal(STT_SETTINGS, "stt_settings")
  assert.equal(STT_KEYS, "stt_keys")
})

test("a block only ever reads the scalars a file can hold", () => {
  const block = readStt({
    ...BLOCK,
    values: { "stt.enabled": true, "stt.openai.model": { nested: "no" } },
  })
  assert.ok(block, "a block keeps the scalars it was given")
  assert.equal(block.values["stt.enabled"], true)
  assert.equal(
    block.values["stt.openai.model"],
    undefined,
    "a block or a list is no value a key holds",
  )
})
