/** What a tool row puts beside its verb, and what its sheet says (ADR 0096, ADR 0098). */
import assert from "node:assert/strict"
import test from "node:test"

import { MessageItem } from "@/components/chat/message-item"
import type { Message, ToolEvent } from "@/lib/db"
import { PR_TOOL } from "@/lib/tools"
import { click, find, findAll, missing, mount } from "./component-kit.tsx"

/** A call as the thread keeps it: its tool and the label its arguments were worded into. */
function call(toolCallId: string, tool: string, label: string): ToolEvent {
  return { toolCallId, tool, label, status: "completed", startedAt: 1, endedAt: 2 }
}

function reply(tools: ToolEvent[]): Message {
  return {
    id: "m-1",
    conversationId: "c-1",
    role: "assistant",
    content: "",
    status: "done",
    createdAt: 2,
    tools,
  }
}

/** Each call's own row in the sheet the group opens, which is where its words are read. */
const callRows = () => findAll("ol li").map((row) => (row.textContent ?? "").trim())

test("a row drops an envelope's arguments but keeps words that only open on a brace", async () => {
  // A pull request call's transcript label is its arguments as JSON; a terminal command that starts
  // with `{` is not an envelope, so its words stay on the row.
  await mount(
    <MessageItem
      message={reply([
        call("c-brace", "terminal", "{ cat package.json; }"),
        call("c-pr", PR_TOOL, '{"action":"status","number":7}'),
      ])}
    />,
    async () => {
      await click(find('[data-slot="tool-group"]'))
      const rows = callRows()
      assert.equal(rows[0], "Ran { cat package.json; }", "the command's own words")
      assert.doesNotMatch(rows[1], /\{/, "the arguments never stand in for the row's words")
      assert.equal(rows[1], "Checked a pull request", "and the action words the call itself")
    },
  )
})

test("a failed group says so under its words, and its own row keeps the muted tone", async () => {
  await mount(
    <MessageItem
      message={reply([
        {
          ...call("c-fail", "terminal", "ls -la"),
          status: "failed",
          error: "Exited 2",
        },
      ])}
    />,
    async () => {
      const row = find('[data-slot="tool-group"]')
      const label = row?.querySelector("span")
      assert.equal(
        row?.firstElementChild,
        label,
        "the words lead the row: no mark stands ahead of them (ADR 0092)",
      )
      assert.equal(row?.querySelector('[data-slot="work-sign"]'), null, "and no sign is drawn")
      assert.doesNotMatch(
        label?.className ?? "",
        /text-destructive/,
        "the row's own words keep the muted tone: what failed is said under them (ADR 0096)",
      )
      assert.match(
        row?.getAttribute("aria-label") ?? "",
        /(^|,\s)failed$/,
        "the row's own name is what says it failed",
      )
      const reason = find('[data-slot="tool-group-reason"]')
      assert.equal(reason?.textContent, "Exited 2", "the host's reason stands under the label")
      assert.match(
        reason?.className ?? "",
        /text-destructive/,
        "and carries the failure's colour alone",
      )
      assert.doesNotMatch(
        reason?.className ?? "",
        /pl-6/,
        "on the row's own edge: there is no sign to clear",
      )
      assert.equal(
        reason?.previousElementSibling?.getAttribute("data-slot"),
        "tool-group",
        "and it follows the row it explains",
      )
    },
  )
})

/**
 * jsdom measures nothing, so a case that needs a fit lends the page its own widths — the row's
 * `clientWidth`, and the width of a line drawn in it. Answers the undo, since these prototypes outlive
 * the case.
 */
function withLayout(room: number) {
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => room })
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
    configurable: true,
    get(this: Element) {
      return (this.textContent ?? "").length * 7
    },
  })
  return () => {
    for (const name of ["clientWidth", "offsetWidth"])
      delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name]
  }
}

test("a cut row says its count, and the sheet it opens names the whole run", async () => {
  // The row needs a width for a cut to exist at all: with no room the fit leaves every phrase in the
  // line, and the heading assertion below would be comparing it with itself.
  const calls = [
    call("c-1", "terminal", "ls"),
    call("c-2", "read_file", "/etc/hosts"),
    call("c-3", "patch", "/etc/hosts"),
    call("c-4", "write_file", "/etc/notes"),
  ]
  const restore = withLayout(220)
  try {
    await mount(<MessageItem message={reply(calls)} />, async () => {
      const row = find('[data-slot="tool-group"]')
      assert.match(
        row?.textContent ?? "",
        /\(\+\d+\)$/,
        "the row cuts its line, and says how many phrases it left out",
      )
      await click(row)
      const heading = find("h2")
      assert.equal(
        heading?.textContent,
        "Ran a command, read a file, edited a file, created a file",
        "while the heading says every phrase the run holds",
      )
      assert.doesNotMatch(heading?.textContent ?? "", /\(\+\d+\)/, "and carries no cut count")
      assert.equal(callRows().length, 4, "with one row per call beneath it")
    })
  } finally {
    restore()
  }
})

test("a call the reader refused wears no failure, and its sheet says so", async () => {
  await mount(
    <MessageItem
      message={reply([
        {
          ...call("c-no", "terminal", "rm -rf /var/log"),
          status: "refused",
          result: JSON.stringify({
            output: "",
            exit_code: -1,
            error: "BLOCKED: Command denied by user.",
            status: "blocked",
          }),
        },
      ])}
    />,
    async () => {
      const row = find('[data-slot="tool-group"]')
      assert.doesNotMatch(row?.getAttribute("aria-label") ?? "", /failed/, "the row is not a failure")
      assert.ok(missing('[data-slot="tool-group-reason"]'), "and draws no reason under it")
      await click(row)
      await click(find("ol li button"))
      const sheets = [...document.querySelectorAll("[data-popup-form]")]
        .map((one) => one.textContent ?? "")
        .join(" ")
      assert.match(sheets, /Refused/, "the call's sheet says it was refused, not Completed")
      assert.doesNotMatch(sheets, /Exit code/, "and reports no exit code for a command that never ran")
      assert.equal(
        document.querySelectorAll("[data-popup-form] .text-destructive").length,
        0,
        "nothing in its sheet wears the failure's colour",
      )
    },
  )
})

/** The row's timeline, read as what each item of the list is, in the order it stands. */
const timeline = () =>
  findAll("ol li").map((row) => (row.getAttribute("data-slot") === "thought" ? "thought" : "call"))

/** One stretch of a reply's thinking, as its row keeps it. */
const run = (text: string, afterToolId?: string) => ({
  text,
  ...(afterToolId ? { afterToolId } : {}),
})

test("a thought reads in the row's list where it fell, under a brain mark", async () => {
  await mount(
    <MessageItem
      message={{
        ...reply([call("c-1", "terminal", "ls"), call("c-2", "read_file", "parse.ts")]),
        reasoningRuns: [run("Weighing the parser first."), run("Its blocks, then.", "c-1")],
      }}
    />,
    async () => {
      const rows = findAll('[data-slot="tool-group"]')
      assert.equal(rows.length, 2, "the thought between the calls splits their row in two")
      assert.ok(
        rows[0].querySelector('[data-slot="brain"]'),
        "the row that holds thinking wears the brain mark",
      )
      assert.ok(
        !rows[1].querySelector('[data-slot="brain"]'),
        "and the row that holds none does not",
      )
      assert.match(
        rows[0].getAttribute("aria-label") ?? "",
        /thought it through/,
        "the row's name says what the thinking came to",
      )

      await click(rows[0])
      assert.deepEqual(
        timeline(),
        ["thought", "call", "thought"],
        "the list reads the thought that opened it, the call, then the thought it led into",
      )
      const thoughts = findAll('[data-slot="thought"]')
      assert.equal(thoughts.length, 2, "each stretch is its own row")
      assert.ok(
        thoughts[0].querySelector("svg"),
        "each thought is led by a brain mark of its own",
      )
      assert.match(thoughts[0].textContent ?? "", /Weighing the parser first/, "its words read")
      assert.match(thoughts[1].textContent ?? "", /Its blocks, then/, "in the order they came")
      assert.ok(
        !thoughts[0].textContent?.includes("Read it all"),
        "a thought short enough to read whole offers no control",
      )
    },
  )
})

test("a long thought is cut at two lines, and a tap opens the whole of it", async () => {
  const long = `${"The parser keeps its scan. ".repeat(8)}That is the whole of it.`
  await mount(
    <MessageItem
      message={{ ...reply([call("c-1", "terminal", "ls")]), reasoningRuns: [run(long, "c-1")] }}
    />,
    async () => {
      await click(find('[data-slot="tool-group"]'))
      const item = find('[data-slot="thought-item"]')
      const words = item?.querySelector('[data-slot="markdown"]')
      assert.match(words?.className ?? "", /\bline-clamp-2\b/, "the words are cut at two lines")
      const control = find('[data-slot="thought-item"] button')
      assert.equal(control?.textContent, "Read it all", "with one control under them")
      assert.equal(control?.getAttribute("aria-expanded"), "false", "shut to start with")

      await click(control)
      assert.doesNotMatch(
        words?.className ?? "",
        /\bline-clamp-2\b/,
        "a tap opens the whole of the thought where it stands",
      )
      assert.equal(
        find('[data-slot="thought-item"] button')?.textContent,
        "Show less",
        "and the control offers the way back",
      )
    },
  )
})
