/**
 * The bot a local take's row belongs to: the sync server's default profile, whichever bot the take was
 * said in or with. A take a host heard is the bot's own. With no sync server the device picks one host
 * — its oldest bot's, ties broken by address — so two phones holding the same bots agree.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { localTakeLogBot, logHost, takeLogProfile } from "../src/lib/dictation-log.ts"

const SERVER = { url: "https://hermes-ser9.example:8642" }
const OTHER = "https://hermes.example:8642"

function bot(id, name, host, profile, createdAt, { key = "ok-key" } = {}) {
  return {
    id,
    name,
    baseUrl: profile === "default" ? `${host}/v1` : `${host}/p/${profile}/v1`,
    apiKey: key,
    hermesProfile: profile,
    createdAt,
  }
}

/** The bots the phone held when this was found: a named profile older than the sync server's own. */
const phone = [
  bot(`host:${OTHER}/p/zero`, "zero", OTHER, "zero", 1_000),
  bot(`host:${OTHER}/p/lobster`, "lobster", OTHER, "lobster", 2_000),
  bot(`host:${SERVER.url}`, "gotsfather", SERVER.url, "default", 3_000),
]

test("a take the phone heard is logged on the sync server's default profile", () => {
  const log = localTakeLogBot(phone, SERVER)
  assert.equal(log?.id, `host:${SERVER.url}`)
  assert.equal(log?.hermesProfile, "default")
})

test("a linked sync server wins over a bot this device saved before it", () => {
  assert.equal(logHost(phone, SERVER), SERVER.url)
  assert.equal(localTakeLogBot(phone, SERVER)?.name, "gotsfather")
})

test("with no sync server the oldest bot's host is the one, and its default profile takes the row", () => {
  const bots = [
    bot(`host:${OTHER}/p/zero`, "zero", OTHER, "zero", 1_000),
    bot(`host:${OTHER}`, "Hermes", OTHER, "default", 2_000),
    bot(`host:${SERVER.url}`, "gotsfather", SERVER.url, "default", 3_000),
  ]
  assert.equal(logHost(bots, null), OTHER)
  assert.equal(localTakeLogBot(bots, null)?.id, `host:${OTHER}`)
})

test("the oldest bot's host is picked the same way on two phones, ties broken by address", () => {
  const first = bot(`host:${SERVER.url}`, "gotsfather", SERVER.url, "default", 5_000)
  const second = bot(`host:${OTHER}`, "Hermes", OTHER, "default", 5_000)
  assert.equal(logHost([second, first], null), SERVER.url)
  assert.equal(logHost([first, second], null), SERVER.url)
})

test("a legacy row a named profile sits on is not the host's default profile", () => {
  // An older discovery overwrote the host's root row with a named profile; its own field says so.
  const bots = [
    { ...bot(`host:${OTHER}`, "zero", OTHER, "default", 1_000), hermesProfile: "zero" },
    bot(`host:${OTHER}/p/zero`, "zero", OTHER, "zero", 2_000),
    bot(`host:${OTHER}/p/hermes`, "Hermes", OTHER, "hermes", 3_000),
  ]
  assert.equal(localTakeLogBot(bots, { url: OTHER }), undefined)
})

test("a host the device holds no default-profile row of answers nothing", () => {
  const bots = [bot(`host:${OTHER}/p/zero`, "zero", OTHER, "zero", 1_000)]
  assert.equal(localTakeLogBot(bots, null), undefined)
})

test("a bot with no key cannot take a row", () => {
  const bots = [bot(`host:${SERVER.url}`, "gotsfather", SERVER.url, "default", 1_000, { key: "" })]
  assert.equal(logHost(bots, SERVER), SERVER.url)
  assert.equal(localTakeLogBot(bots, SERVER), undefined)
})

test("a take a host heard carries the bot it was said in", () => {
  const log = localTakeLogBot(phone, SERVER)
  const chat = phone[0]
  assert.equal(takeLogProfile(true, log, chat), `host:${SERVER.url}`)
  assert.equal(takeLogProfile(false, log, chat), `host:${OTHER}/p/zero`)
  assert.equal(takeLogProfile(true, undefined, chat), chat.id)
})
