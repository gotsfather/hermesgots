// What each step of a reply's work shows when its block is open: a command's input and output, an
// edit's diff, and what is left when Hermes trimmed a result or the stream cut it short.
import assert from "node:assert/strict"
import test from "node:test"

import { callStep, itemOf, lineDiff, thoughtStep, unifiedLines } from "../src/chat-next/steps.ts"

const tool = (fields) => ({
  toolCallId: "1",
  status: "completed",
  startedAt: 0,
  label: "",
  ...fields,
})

test("a command shows what ran, the end of what it printed, and its exit code", () => {
  const lines = Array.from({ length: 500 }, (_, i) => `line ${i}`).join("\n")
  const step = callStep(
    {
      id: "1",
      name: "terminal",
      arguments: '{"command":"make"}',
      result: JSON.stringify({ output: lines, exit_code: 2 }),
    },
    tool({ tool: "terminal", label: "make", status: "failed" }),
    "Ran a command",
  )
  assert.equal(step.kind, "command")
  assert.equal(step.input, "make")
  assert.equal(step.exit, 2)
  assert.equal(step.failed, true)
  assert.equal(step.output.length, 400)
  assert.equal(step.output.at(-1), "line 499")
})

test("a running command shows only what it runs; the host sends its output at the end", () => {
  const step = callStep(
    { id: "1", name: "terminal", label: "sleep 9" },
    tool({ tool: "terminal", label: "sleep 9", status: "running" }),
    "Running a command",
  )
  assert.deepEqual(step, {
    kind: "command",
    t: "Running a command",
    running: true,
    input: "sleep 9",
  })
})

test("an output Hermes cleared says so rather than showing the notice", () => {
  const step = callStep(
    {
      id: "1",
      name: "terminal",
      arguments: '{"command":"du -sh"}',
      result: "[terminal] ran du -sh (2,204 chars result)",
    },
    tool({ tool: "terminal", label: "du -sh" }),
    "Ran a command",
  )
  assert.equal(step.trimmed, true)
  assert.equal(step.output, undefined)
})

test("a live result cut at 500 characters keeps what came and is marked partial", () => {
  const cut =
    JSON.stringify({ success: true, diff: "@@ -1 +1 @@\n-a\n+b\n+c" }).slice(0, 40) + "..."
  const step = callStep(
    {
      id: "1",
      name: "patch",
      arguments: '{"path":"/x/a.ts","old_string":"a","new_string":"b\\nc"}',
      result: cut,
    },
    tool({ tool: "patch", label: "/x/a.ts" }),
    "Edited a.ts",
  )
  assert.equal(step.partial, true)
  assert.deepEqual(step.diff, [{ k: "del", t: "a", n: 1 }])
})

test("an edit with no diff in its result is worked out from the strings it swapped", () => {
  assert.deepEqual(lineDiff("one\ntwo\nthree", "one\n2\nthree"), [
    { k: "ctx", t: "one" },
    { k: "del", t: "two" },
    { k: "add", t: "2" },
    { k: "ctx", t: "three" },
  ])
})

test("a new file's text is all added lines, and the counts come with it", () => {
  const step = callStep(
    {
      id: "1",
      name: "write_file",
      arguments: JSON.stringify({ path: "/x/n.md", content: "# Hi\nthere\n" }),
    },
    tool({ tool: "write_file", label: "/x/n.md", added: 2, removed: 0 }),
    "Created n.md",
  )
  assert.equal(step.kind, "edit")
  assert.equal(step.input, "/x/n.md")
  assert.deepEqual(step.diff, [
    { k: "add", t: "# Hi", n: 1 },
    { k: "add", t: "there", n: 2 },
  ])
  assert.equal(step.added, 2)
})

test("a failed edit shows no diff, since nothing changed", () => {
  const step = callStep(
    {
      id: "1",
      name: "patch",
      arguments: '{"path":"/x/a.ts","old_string":"a","new_string":"b"}',
      result: '{"success":false,"error":"no match"}',
    },
    tool({ tool: "patch", label: "/x/a.ts", status: "failed", error: "no match" }),
    "Edited a.ts",
  )
  assert.equal(step.diff, undefined)
  assert.equal(step.error, "no match")
})

test("a unified diff drops its headers, numbers its lines and marks the gap between hunks", () => {
  assert.deepEqual(
    unifiedLines(
      "--- a/f\n+++ b/f\n@@ -1 +1 @@\n-a\n+b\n@@ -9,3 +10,4 @@\n c\n-d\n+e\n+f\n g\n\\ No newline at end of file\n",
    ),
    [
      { k: "del", t: "a", n: 1 },
      { k: "add", t: "b", n: 1 },
      { k: "gap", t: "" },
      { k: "ctx", t: "c", n: 10 },
      { k: "del", t: "d", n: 10 },
      { k: "add", t: "e", n: 11 },
      { k: "add", t: "f", n: 12 },
      { k: "ctx", t: "g", n: 13 },
    ],
  )
})

test("a diff with no hunk head leaves its lines unnumbered", () => {
  assert.deepEqual(unifiedLines("-a\n+b\n"), [
    { k: "del", t: "a" },
    { k: "add", t: "b" },
  ])
})

test("a thought keeps its own words, and a folded read names the file", () => {
  assert.deepEqual(thoughtStep("  Hmm.\n"), { kind: "thought", t: "Hmm." })
  assert.equal(itemOf({ kind: "read", t: "Read a.ts", input: "/src/a.ts" }), "a.ts")
  assert.equal(itemOf({ kind: "search", t: "Searched code", input: "setCookie" }), "“setCookie”")
})
