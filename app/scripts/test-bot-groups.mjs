/**
 * The headings a list of bots stands under: one per host once two hosts serve the device, one
 * "Agents" group where a single host does (ADR 0249, ADR 0251).
 */
import assert from "node:assert/strict"
import test from "node:test"

import { botGroups, hostGroups, hostNames, servesTwoHosts } from "../src/lib/bot-groups.ts"

const bot = (id, baseUrl, name = "Hermes", hostId) => ({ id, baseUrl, name, hostId })
const shape = (groups) => groups.map((group) => [group.key, group.label, group.items.map((one) => one.id)])

test("one host serves the list: one group, and no heading to draw", () => {
  const bots = [
    bot("a", "https://hermes.domain.com/v1"),
    bot("b", "https://hermes.domain.com/p/work/v1", "work"),
  ]
  assert.equal(servesTwoHosts(bots), false)
  const groups = botGroups(bots)
  assert.deepEqual(shape(groups), [["", "Agents", ["a", "b"]]])
  assert.equal(groups[0].headed, false, "a heading that never changes says nothing")
})

test("two hosts serve the list: a group per host, ordered by name, rows keeping their order", () => {
  const bots = [
    bot("b1", "https://zeta.example.com/v1"),
    bot("a1", "https://alpha.example.com/v1"),
    bot("a2", "https://alpha.example.com/p/work/v1", "work"),
  ]
  const groups = botGroups(bots)
  assert.equal(groups.every((group) => group.headed), true)
  assert.deepEqual(shape(groups), [
    ["alpha.example.com", "alpha", ["a1", "a2"]],
    ["zeta.example.com", "zeta", ["b1"]],
  ])
})

test("two hosts wearing one short name are told apart by their domain parts", () => {
  const bots = [
    bot("a", "https://hermes.domain.co.uk/v1"),
    bot("b", "https://hermes.domain.com/v1"),
  ]
  assert.deepEqual(
    shape(botGroups(bots)),
    [
      ["hermes.domain.com", "domain", ["b"]],
      ["hermes.domain.co.uk", "domain.co", ["a"]],
    ],
    "the headings run by name, and each says its own domain part",
  )
})

test("a registry host id is the host, and a hand-added bot at its address joins it", () => {
  const linked = bot("l", "https://hermes.domain.com/v1", "Hermes", "host-1")
  const hand = bot("h", "https://hermes.domain.com/v1", "Notes")
  const other = bot("o", "https://other.example.com/v1")
  assert.deepEqual(shape(botGroups([linked, hand, other])), [
    ["host-1", "hermes", ["l", "h"]],
    ["other.example.com", "other", ["o"]],
  ])
})

test("a bot with no address stands last, under Agents", () => {
  const bots = [
    bot("n", ""),
    bot("a", "https://alpha.example.com/v1"),
    bot("z", "https://zeta.example.com/v1"),
  ]
  assert.deepEqual(shape(botGroups(bots)), [
    ["alpha.example.com", "alpha", ["a"]],
    ["zeta.example.com", "zeta", ["z"]],
    ["", "Agents", ["n"]],
  ])
})

test("a ladder that still collides falls back to the whole address, so no two headings read alike", () => {
  const bots = [
    bot("a", "https://alpha.one.com/v1"),
    bot("b", "https://one.alpha.com/v1"),
    bot("c", "https://alpha.two.com/v1"),
  ]
  const labels = botGroups(bots).map((group) => group.label)
  assert.deepEqual(
    labels,
    ["alpha.one.com", "one.alpha.com", "two"],
    "the short name `one` is worn twice, so both hosts that wore it name their whole address",
  )
  assert.equal(new Set(labels).size, labels.length, "no two headings read alike")
})

test("a host picker's rows are the hosts' names, whatever the bots standing for them are called", () => {
  const bots = [
    bot("a", "https://alpha.example.com/v1"),
    bot("b", "https://beta.example.com/v1"),
    bot("c", "https://gamma.example.com/v1"),
  ]
  assert.deepEqual(
    [...hostNames(bots)],
    [
      ["a", "alpha"],
      ["b", "beta"],
      ["c", "gamma"],
    ],
    "three bots sealed Hermes, and the picker says which host each stands for",
  )
  assert.equal(hostNames([bot("n", "")]).get("n"), "", "a bot with no address names no host")
})

test("no items, no group, and one host is never a second group", () => {
  assert.deepEqual(botGroups([]), [])
  assert.deepEqual(hostGroups([], [], (one) => one), [])
})

test("hostGroups draws items under their bot's host, whatever the items are", () => {
  const bots = [bot("a", "https://alpha.example.com/v1"), bot("z", "https://zeta.example.com/v1")]
  const rows = [
    { id: "r1", bot: bots[1] },
    { id: "r2", bot: bots[0] },
  ]
  assert.deepEqual(
    hostGroups(bots, rows, (row) => row.bot).map((group) => [group.label, group.items.map((row) => row.id)]),
    [
      ["alpha", ["r2"]],
      ["zeta", ["r1"]],
    ],
  )
})
