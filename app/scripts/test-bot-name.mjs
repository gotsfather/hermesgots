/**
 * A bot's label: the name its host gave it, and nothing else (ADR 0251). A host is said once, by the
 * heading over a list of bots (`bot-groups.ts`), never as a suffix on a name.
 */
import assert from "node:assert/strict"
import test from "node:test"

import {
  botLabel,
  botLabels,
  botsByLabel,
  byBotLabel,
  hostOf,
  labelOf,
} from "../src/lib/bot-name.ts"

const bot = (id, baseUrl, name = "Hermes") => ({ id, baseUrl, name })

test("a bot reads its own name, and no host, whatever host it answers at", () => {
  const one = bot("a", "https://hermes.domain.com/v1", "Studio")
  assert.equal(botLabel(one), "Studio")
})

test("one name on two hosts reads the same on both, since a name is all a label holds", () => {
  const three = [
    bot("a", "https://alpha.example.com/v1", "Alpha"),
    bot("b", "https://beta.example.com/v1", "Beta"),
    bot("c", "https://gamma.example.com/v1", "Alpha"),
  ]
  assert.deepEqual(
    three.map((one) => botLabel(one)),
    ["Alpha", "Beta", "Alpha"],
    "a list that needs to tell the two Alphas apart heads its rows by host instead",
  )
})

test("one name twice on one host reads alike too, as it always did", () => {
  const twins = [
    bot("a", "https://hermes.domain.com/v1"),
    bot("b", "https://hermes.domain.com/p/work/v1"),
  ]
  assert.deepEqual(
    twins.map((one) => botLabel(one)),
    ["Hermes", "Hermes"],
  )
})

test("names are compared case-blind, and each row keeps the spelling its own host sealed", () => {
  const pair = [
    bot("a", "https://one.example.com/v1", "Studio"),
    bot("b", "https://two.example.com/v1", "studio"),
  ]
  assert.deepEqual(
    pair.map((one) => botLabel(one)),
    ["Studio", "studio"],
  )
})

test("a bot with no name is a bot, and a bot with no server still reads its own name", () => {
  const anonymous = bot("a", "https://hermes.domain.com/v1", "   ")
  assert.equal(botLabel(anonymous), "Bot")
  const unlinked = bot("b", "", "Notes")
  assert.equal(botLabel(unlinked), "Notes")
})

test("a host keeps its port and its whole address, which is what a heading shows", () => {
  assert.equal(hostOf("http://localhost:8642/v1"), "localhost:8642")
  assert.equal(hostOf("hermes.local:8642/v1"), "hermes.local:8642")
  assert.equal(hostOf("http://192.168.1.50:8642/v1"), "192.168.1.50:8642")
  assert.equal(hostOf(""), "")
})

test("a list's labels are read once, and a bot the list never saw is read alone", () => {
  const bots = [
    bot("a", "https://alpha.example.com/v1", "Studio"),
    bot("b", "https://beta.example.com/v1", "Studio"),
  ]
  const labels = botLabels(bots)
  assert.equal(labels.get("a"), "Studio")
  assert.equal(labels.get("b"), "Studio")
  assert.equal(labelOf(labels, bot("c", "https://gamma.example.com/v1", "Studio")), "Studio")
  assert.equal(
    labelOf(undefined, bots[0]),
    "Studio",
    "and a list with no labels at all reads alone",
  )
})

test("a list of bots runs by its labels, case-blind and numeric, ties by id", () => {
  const bots = [
    bot("c", "https://three.example.com/v1", "zulu"),
    bot("d", "https://four.example.com/v1", "session 10"),
    bot("a", "https://one.example.com/v1", "Alpha"),
    bot("b", "https://two.example.com/v1", "session 9"),
  ]
  const labels = botLabels(bots)
  assert.deepEqual(
    [...bots].sort(byBotLabel(labels)).map((one) => one.id),
    ["a", "b", "d", "c"],
    "a number reads as a number, and the case of a name changes nothing",
  )
  const twins = [bot("z", "https://host.example.com/v1"), bot("a", "https://host.example.com/v1")]
  const twinLabels = botLabels(twins)
  assert.deepEqual(
    [...twins].sort(byBotLabel(twinLabels)).map((one) => one.id),
    ["a", "z"],
    "rows that read alike keep one order between them, so no list flickers",
  )
})

test("a whole list comes back in that order, and the list it was read from is untouched", () => {
  const bots = [
    bot("c", "https://three.example.com/v1", "zulu"),
    bot("a", "https://one.example.com/v1", "Alpha"),
    bot("b", "https://two.example.com/v1", "beta"),
  ]
  const labels = botLabels(bots)
  assert.deepEqual(
    botsByLabel(bots, labels).map((one) => one.id),
    ["a", "b", "c"],
  )
  assert.deepEqual(
    bots.map((one) => one.id),
    ["c", "a", "b"],
    "the array handed in is not the one sorted, since a query's own array would not survive it",
  )
})
