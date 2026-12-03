/**
 * The model a send names. The rule is held here on its own, with no database and no host: a chat
 * names a model only where its reader picked one, the Default row's marker names no pick at all,
 * and two picks naming one model are the same pick.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { pickOf, samePick, storedPick } from "../src/lib/model-pick.ts"

const sonnet = { provider: "anthropic", model: "claude-sonnet-4.5" }
const gpt = { provider: "openai", model: "gpt-5" }

/** A bot as Settings leaves it: a default model of its own, or none and the host's model runs. */
const bot = (modelChoice) => ({ model: "test/model", modelChoice })
/** The bot's default alone, as the pick readers take it: no name of the bot's own is read. */
const defaultOf = (modelChoice) => ({ modelChoice })
const chat = (extra = {}) => ({ id: "c1", profileId: "bot-1", ...extra })

test("a chat with no pick of its own names the bot's default", () => {
  assert.deepEqual(pickOf(chat(), bot(sonnet)), sonnet)
  assert.deepEqual(pickOf(chat(), defaultOf(sonnet)), sonnet)
})

test("a chat with a pick of its own names it, whatever the bot's default is", () => {
  const picked = chat({ modelChoice: gpt })
  assert.deepEqual(pickOf(picked, bot(sonnet)), gpt)
  assert.deepEqual(pickOf(picked, bot(undefined)), gpt, "even with no default to fall back on")
})

test("a send names nothing for a pick it could not send", () => {
  // The run body dropped such a pick anyway; the answer names nothing, so a turn's label, drawn
  // from the same answer, can't name a model the run never named.
  assert.equal(pickOf(chat(), { modelChoice: { provider: "", model: "local/llama" } }), undefined)
  assert.equal(
    pickOf(chat(), { modelChoice: { provider: "auto", model: "local/llama" } }),
    undefined,
  )
})

test("the Default row's marker names no pick", () => {
  // The marker is a pick with no model in it: the row says the reader chose, and a send names
  // nothing through it, so the chat runs the bot's default as a chat nobody picked for does.
  const following = chat({ modelChoice: storedPick(undefined) })
  assert.deepEqual(pickOf(following, bot(gpt)), gpt)
  assert.deepEqual(pickOf(following, bot(sonnet)), sonnet, "as the default moves on")
})

test("with no model from the host there's nothing to name", () => {
  // The bot's advertised name is no model id, so a chat with nothing picked names no model at all
  // rather than one the run body would drop.
  assert.equal(pickOf(chat(), bot(undefined)), undefined)
})

test("two picks naming one model are the same pick", () => {
  assert.equal(samePick(sonnet, { ...sonnet }), true)
  assert.equal(samePick(sonnet, gpt), false)
  assert.equal(samePick(sonnet, undefined), false, "a pick and no pick are never the same")
  assert.equal(samePick(undefined, sonnet), false)
})
