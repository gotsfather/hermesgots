/**
 * What this device drew before a compaction stands in for the host's archive until the host answers.
 * The `delegate-compaction-before` fixtures are one real session read before it compacted, and after:
 * the stand-in must fold to what the host's own archive folds to.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { foldTurns, standInArchive, uncoveredKey, withArchive, type Row } from "@/chat-next/fold"
import { initial, reduce, type ThreadState } from "@/chat-next/state"
import { family } from "./chat-next-fixtures"

const ask = (id: number, content: string, extra: Partial<Row> = {}): Row =>
  ({ id, role: "user", content, timestamp: id, ...extra }) as Row
const say = (id: number, content: string): Row =>
  ({ id, role: "assistant", content, timestamp: id, finish_reason: "stop" }) as Row
const seam = (id: number) => ask(id, "", { display_kind: "hidden" })

const read = (state: ThreadState, rows: Row[], more = false) =>
  reduce(state, { type: "transcript", rows, more })
const from = (rows: Row[]) => read({ ...initial, rows: [] }, rows)
const drawn = (state: ThreadState) =>
  foldTurns(withArchive(state.rows, state.archived ?? []), { summaries: state.summaries })
const said = (state: ThreadState) =>
  drawn(state).flatMap((turn) => [
    ...(turn.user ? [turn.user] : []),
    ...turn.parts.flatMap((part) => (part.kind === "text" ? [part.text] : [])),
  ])

test("the rows of a real chat stand in as the host's archive draws them", () => {
  const recorded = family("delegate-compaction-before")
  const data = (name: string): Row[] => {
    const file = recorded(`${name}.json`)
    return file.data ?? file
  }
  const summaries = new Set([data("live")[0].id])
  const before = reduce(from(data("pre")), { type: "summaries", summaries })
  const after = read(before, data("live"))
  const host = reduce(after, { type: "earlier", rows: data("archive") })
  assert.deepEqual(said(after), said(host), "the same words, once each and in the same order")
  assert.equal(drawn(after).length, drawn(host).length)
  assert.notEqual(uncoveredKey(after), "", "a read is owed")
  assert.equal(uncoveredKey(host), "", "and the host's settles it")
})

const long = [ask(1, "one"), say(2, "first"), ask(3, "two"), say(4, "second")]
// The host writes the newest turn again under new ids, its request keeping its time.
const compacted = [seam(10), ask(11, "two", { timestamp: 3 }), say(12, "second")]

test("a compaction leaves the earlier messages up, with what it carried drawn once", () => {
  assert.deepEqual(said(read(from(long), compacted)), ["one", "first", "two", "second"])
})

test("the same words said twice are only dropped as often as the host carried them", () => {
  const rows = [ask(1, "one"), say(2, "Done."), ask(3, "two"), say(4, "Done.")]
  const live = [seam(10), ask(11, "two", { timestamp: 3 }), say(12, "Done.")]
  assert.deepEqual(
    standInArchive(rows, live)?.map((row) => row.id),
    [1, 2, 11],
    "the older reply stays, and the request gives its place to its copy",
  )
})

test("an older reply stays up when a new one after the compaction says the same words", () => {
  const rows = [ask(1, "one"), say(2, "Done.")]
  const live = [seam(10), ask(11, "two"), say(12, "Done.")]
  assert.deepEqual(
    standInArchive(rows, live)?.map((row) => row.id),
    [1, 2],
  )
})

test("an undo takes its messages away for good, and a later compaction does not bring them back", () => {
  const undone = read(from(long), long.slice(0, 2))
  assert.equal(undone.archived, undefined)
  assert.deepEqual(said(undone), ["one", "first"])
  const next = read(undone, [...long.slice(0, 2), ask(5, "three"), say(6, "third")])
  const after = read(next, [seam(10), ask(11, "three", { timestamp: 5 }), say(12, "third")])
  assert.deepEqual(said(after), ["one", "first", "three", "third"])
})

test("an undo in a chat already compacted keeps the archive it had", () => {
  const first = read(from(long), compacted)
  const undone = read(first, compacted.slice(0, 1))
  assert.equal(undone.archived, first.archived)
})

test("a second compaction keeps what both archived, in order", () => {
  const first = read(from(long), compacted)
  const more = read(first, [...compacted, ask(13, "three"), say(14, "third")])
  const second = read(more, [seam(20), ask(21, "three", { timestamp: 13 }), say(22, "third")])
  assert.deepEqual(said(second), ["one", "first", "two", "second", "three", "third"])
  assert.equal(uncoveredKey(second), "20", "the new boundary is owed a read")
})

test("an open that reads in pages stands the rows in once the boundary's page has come", () => {
  const live = [...compacted, ask(13, "three"), say(14, "third")]
  const newest = read(from(long), live.slice(3), true)
  assert.equal(newest.archived, undefined, "nothing is known of a compaction yet")
  const whole = reduce(newest, { type: "older", rows: live.slice(0, 3), last: true })
  assert.ok(!whole.partial)
  assert.deepEqual(said(whole), ["one", "first", "two", "second", "three", "third"])
})

test("a boundary only the plugin's record names stands the rows in when the record lands", () => {
  const live = [
    { ...say(10, ""), display_kind: "hidden" } as Row,
    ask(11, "two", { timestamp: 3 }),
    say(12, "second"),
  ]
  const state = read(from(long), live)
  assert.equal(state.archived, undefined)
  const named = reduce(state, { type: "summaries", summaries: new Set([10]) })
  assert.deepEqual(said(named), ["one", "first", "two", "second"])
})
