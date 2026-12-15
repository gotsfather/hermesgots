// The redesign's chat rows, drawn from a thread's turns: what each kind of part becomes.
import assert from "node:assert/strict"
import test from "node:test"

import { chatRows, dayLabel, stepOf, titleOf } from "../src/chat-next/rows.ts"

const NOW = new Date(2026, 11, 15, 12).getTime()
const turn = (fields) => ({ user: "", parts: [], done: true, delivered: [], ...fields })

test("a question and its answer draw a bubble, a day line and the bot's words", () => {
  const rows = chatRows({
    turns: [turn({ user: "Is it on?", at: NOW, parts: [{ kind: "text", text: "Yes." }] })],
    now: NOW,
  })
  assert.deepEqual(
    rows.map((row) => [row.k, row.t]),
    [
      ["day", "Today"],
      ["me", "Is it on?"],
      ["bot", "Yes."],
    ],
  )
})

test("a stretch of calls is one work line, titled by its kinds and stepped by its calls", () => {
  const rows = chatRows({
    turns: [
      turn({
        user: "Check the log",
        parts: [
          {
            kind: "tools",
            calls: [
              {
                id: "1",
                name: "terminal",
                arguments: '{"command":"tail -n 40 app.log"}',
                result: '{"output":"ok","exit_code":0}',
              },
              {
                id: "2",
                name: "read_file",
                arguments: '{"path":"/var/log/app.log"}',
                result: "{}",
              },
            ],
          },
          { kind: "text", text: "All quiet." },
        ],
      }),
    ],
  })
  const work = rows.find((row) => row.k === "work")
  assert.equal(work.title, "Ran a command, read a file")
  assert.equal(work.done, true)
  assert.deepEqual(work.steps, [
    { t: "Ran a command", d: "tail -n 40 app.log" },
    { t: "Read app.log", d: "/var/log/app.log" },
  ])
})

test("a call with no result in the turn being written is still running", () => {
  const rows = chatRows({
    turns: [
      turn({
        user: "Go",
        done: false,
        parts: [{ kind: "tools", calls: [{ id: "1", name: "terminal", label: "ls" }] }],
      }),
    ],
    running: true,
  })
  const work = rows.find((row) => row.k === "work")
  assert.equal(work.done, false)
  assert.equal(work.title, "Running a command")
})

test("the words being written carry the caret; a stopped turn's are marked stopped", () => {
  const live = chatRows({
    turns: [turn({ user: "Hi", done: false, parts: [{ kind: "text", text: "Hel" }] })],
    running: true,
  })
  assert.equal(live.at(-1).caret, true)
  const stopped = chatRows({
    turns: [
      turn({
        user: "Hi",
        done: false,
        parts: [
          { kind: "tools", calls: [{ id: "1", name: "terminal", label: "sleep 9" }] },
          { kind: "text", text: "Hel" },
        ],
      }),
    ],
    running: true,
    stopped: new Set([0]),
  })
  assert.equal(stopped.find((row) => row.k === "work").title, "Stopped")
  assert.equal(stopped.at(-1).stopped, true)
})

test("thinking draws as a work line of its own, with the thought behind the toggle", () => {
  const rows = chatRows({
    turns: [
      turn({
        user: "Why?",
        parts: [
          { kind: "text", text: "Because.", thought: "Let me see.\nMore.", thoughtSpanMs: 4000 },
        ],
      }),
    ],
  })
  const work = rows.find((row) => row.k === "work")
  assert.equal(work.title, "Thought for 4s")
  assert.equal(work.steps[0].d, "Let me see.\nMore.")
})

test("a failed turn says why and keeps its request to ask again", () => {
  const rows = chatRows({
    turns: [turn({ user: "Do it", failed: { text: "The model refused the key." } })],
  })
  assert.deepEqual(rows.at(-1), {
    k: "failed",
    id: "t0-failed",
    t: "The model refused the key.",
    request: "Do it",
  })
})

test("a helper the turn set to work is a card under its call", () => {
  const rows = chatRows({
    turns: [
      turn({
        user: "Get quotes",
        parts: [
          {
            kind: "tools",
            calls: [{ id: "1", name: "delegate_task", arguments: '{"goal":"Heat pump quotes"}' }],
          },
        ],
      }),
    ],
    cards: [[{ goal: "Heat pump quotes", status: "running" }]],
  })
  const helper = rows.find((row) => row.k === "helper")
  assert.equal(helper.t, "Heat pump quotes")
  assert.equal(helper.sub, "Helper at work")
})

test("messages that didn't go stand at the end", () => {
  const row = { id: "u1", text: "Still there?", at: NOW, attachments: [] }
  const rows = chatRows({ turns: [], unsent: [row], now: NOW })
  assert.deepEqual(rows.at(-1), { k: "unsent", id: "u1", t: "Still there?", row })
})

test("days read as today, yesterday, then the date", () => {
  assert.equal(dayLabel(NOW, NOW), "Today")
  assert.equal(dayLabel(NOW - 86_400_000, NOW), "Yesterday")
  assert.notEqual(dayLabel(NOW - 5 * 86_400_000, NOW), "Yesterday")
})

test("a stretch with nothing to name is still a title", () => {
  assert.equal(titleOf([]), "Working")
  assert.deepEqual(
    stepOf({
      tool: "web_search",
      label: "heat pumps",
      status: "completed",
      toolCallId: "1",
      startedAt: 0,
    }).d,
    "heat pumps",
  )
})

test("a prompt's answer sits under the turn that asked, with your own words above it", () => {
  const rows = chatRows({
    turns: [
      turn({ user: "Fix it", at: NOW - 60_000, parts: [{ kind: "text", text: "On it." }] }),
      turn({ user: "Open a PR", at: NOW, parts: [{ kind: "text", text: "Opened." }] }),
    ],
    answers: [
      { turn: 0, text: "You didn’t allow it", deny: true },
      { turn: 1, text: "You answered in your own words", said: "Make it a draft" },
    ],
    now: NOW,
  })
  assert.deepEqual(
    rows.filter((row) => row.k !== "day").map((row) => [row.k, row.t, row.deny ?? false]),
    [
      ["me", "Fix it", false],
      ["bot", "On it.", false],
      ["answer", "You didn’t allow it", true],
      ["me", "Open a PR", false],
      ["bot", "Opened.", false],
      ["me", "Make it a draft", false],
      ["answer", "You answered in your own words", false],
    ],
  )
})

test("an answer stays when the transcript's whole-second turn replaces the live one", () => {
  const answers = [{ turn: 3, text: "You allowed it once" }]
  const lines = (at) =>
    chatRows({ turns: [turn({ user: "Run it", at })], origin: 3, answers, now: NOW })
      .filter((row) => row.k === "answer")
      .map((row) => row.t)
  assert.deepEqual(lines(NOW + 123), ["You allowed it once"])
  assert.deepEqual(lines(NOW), ["You allowed it once"])
})

test("a stopped turn stays drawn stopped once the next message has finished it", () => {
  const turns = [
    turn({
      user: "Hi",
      parts: [
        { kind: "tools", calls: [{ id: "1", name: "terminal", label: "sleep 9" }] },
        { kind: "text", text: "Hel" },
      ],
    }),
    turn({ user: "Again", parts: [{ kind: "text", text: "Sure." }] }),
  ]
  const rows = chatRows({ turns, stopped: new Set([5]), origin: 5 })
  assert.equal(rows.find((row) => row.k === "work").title, "Stopped")
  assert.equal(rows.find((row) => row.k === "bot" && row.t === "Hel").stopped, true)
  assert.equal(rows.find((row) => row.k === "bot" && row.t === "Sure.").stopped, undefined)
})

test("helpers no call claims still get their cards at the end of the turn", () => {
  const rows = chatRows({
    turns: [turn({ user: "", carried: true, parts: [{ kind: "text", text: "Picking up." }] })],
    cards: [[{ goal: "Heat pump quotes", status: "done" }]],
  })
  assert.deepEqual(rows.at(-1), {
    k: "helper",
    id: "t0-o0",
    t: "Heat pump quotes",
    sub: "Helper finished",
  })
})

test("thinking before a call is a work line of its own, ahead of the call's", () => {
  const rows = chatRows({
    turns: [
      turn({
        user: "Look",
        parts: [
          {
            kind: "tools",
            calls: [
              {
                id: "1",
                name: "terminal",
                label: "ls",
                thought: "Where is it?",
                thoughtSpanMs: 2000,
              },
            ],
          },
        ],
      }),
    ],
  })
  const work = rows.filter((row) => row.k === "work")
  assert.deepEqual(
    work.map((row) => row.title),
    ["Thought for 2s", "Ran a command"],
  )
  assert.equal(work[1].steps.length, 1)
})

test("a watched thought keeps its measured span once the transcript has replaced the stream", () => {
  const rows = chatRows({
    turns: [
      turn({
        row: 7,
        user: "Why?",
        parts: [{ kind: "text", text: "Because.", thought: "Weighing it" }],
      }),
    ],
    thinking: { 7: [{ text: "Weighing it", spanMs: 1200 }] },
    now: NOW,
  })
  assert.equal(rows.find((row) => row.k === "work")?.title, "Thought for 1s")
})
