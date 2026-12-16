/**
 * A reply's work: a command's output opens at its last line, and opens there again when the
 * output grows, as a cut live result gives way to the whole one on the same row.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { act } from "react"
import { createRoot } from "react-dom/client"

import type { Step } from "@/chat-next/rows"
import { WorkRow } from "@/components/work-row"
import { settle } from "./component-kit"

/** The title and the subtitle a work row's header draws. */
async function header(steps: Step[], done?: boolean) {
  const container = document.createElement("div")
  document.body.append(container)
  const root = createRoot(container)
  try {
    await act(async () => root.render(<WorkRow title="Work" steps={steps} done={done} />))
    await settle()
    const spans = [...container.querySelectorAll("button[aria-expanded] span.min-w-0 > span")].map(
      (span) => span.textContent,
    )
    return { title: spans[0], subtitle: spans[1] }
  } finally {
    await act(async () => root.unmount())
    container.remove()
  }
}

test("the subtitle names the call still at work in continuous wording, not a later call that finished", async () => {
  const atWork = await header([
    { kind: "command", t: "Running a command", input: "pnpm test", running: true },
    { kind: "read", t: "Read app.log", input: "/tmp/app.log" },
  ])
  assert.equal(atWork.subtitle, "Running a command")
})

test("with no call running, the subtitle keeps the last step's wording rather than Thinking…", async () => {
  const waiting = await header([
    { kind: "command", t: "Ran a command", input: "pnpm test", output: ["ok"], exit: 0 },
  ])
  assert.equal(waiting.subtitle, "Ran a command")
})

const command = (lines: number): Step => ({
  kind: "command",
  t: "Ran a command",
  input: "ls -R",
  output: Array.from({ length: lines }, (_, i) => `line ${i}`),
})

test("a command's output opens at its end, and goes back there when it grows", async () => {
  // The DOM here has no layout, so a box is as tall as its lines.
  const height = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollHeight")
  Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
    configurable: true,
    get() {
      return (this as HTMLElement).querySelectorAll("span").length * 20
    },
  })
  const container = document.createElement("div")
  document.body.append(container)
  const root = createRoot(container)
  const draw = (lines: number) =>
    act(async () => root.render(<WorkRow title="Work" steps={[command(lines)]} done defaultOpen />))
  try {
    await draw(1)
    await settle()
    const out = () => container.querySelector('pre[aria-label="Output"]') as HTMLElement
    assert.equal(out().scrollTop, 20)
    await draw(300)
    await settle()
    assert.equal(out().scrollTop, 6000, "the grown output opens at its last line")
  } finally {
    await act(async () => root.unmount())
    container.remove()
    if (height) Object.defineProperty(HTMLElement.prototype, "scrollHeight", height)
    else delete (HTMLElement.prototype as { scrollHeight?: number }).scrollHeight
  }
})
