/** A thread row's last line: the newest words in a page the host answers oldest first. */
import assert from "node:assert/strict"
import test from "node:test"

import { lastLineOf } from "@/lib/thread-lines"

test("the last line is the newest words, past tool rows, from a page that runs oldest first", () => {
  assert.equal(
    lastLineOf([
      { id: 1, role: "user", content: "older message" },
      { id: 2, role: "assistant", content: "newest **message**" },
      { id: 3, role: "tool", content: "{}" },
    ]),
    "newest message",
  )
  assert.equal(lastLineOf([{ id: 1, role: "tool", content: "{}" }]), undefined)
})
