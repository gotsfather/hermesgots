/**
 * What docks in the composer's place while the bot waits: a question's Skip and the choice Hermes
 * recommends, and the approval answers offered when the host names none.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { PromptDock, type PromptAnswer } from "@/components/prompt-dock"
import type { Waiting } from "@/chat-next/state"
import { click, find, mount } from "./component-kit"

const base = { run: "r1", promptId: "p1", generation: 0 }
const button = (text: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.includes(text)) ?? null
const ONE_LINE = /(^|\s)(whitespace-nowrap|text-nowrap|truncate)(\s|$)/
const FIXED_HEIGHT = /(^|\s)h-(\d|\[)/

test("a question shows Hermes's recommended choice and can be skipped", async () => {
  const answers: PromptAnswer[] = []
  const waiting: Waiting = {
    kind: "question",
    ...base,
    question: "Which colour?",
    choices: ["Red", "Blue"],
    recommended: "Red",
    multiSelect: false,
  }
  await mount(
    <PromptDock
      botName="Scout"
      waiting={waiting}
      onAnswer={(answer) => answers.push(answer)}
      onOwnWords={() => undefined}
    />,
    async () => {
      assert.equal(button("Red")?.textContent, "RedRecommended")
      assert.equal(button("Blue")?.textContent, "Blue")
      await click(button("Skip"))
      assert.deepEqual(answers, [{ value: "", text: "You skipped this one" }])
    },
  )
})

test("a long choice wraps inside a growing row", async () => {
  const long =
    "Open the saved shelf item from last week and read out its summary first so I can pick the right one"
  const waiting: Waiting = {
    kind: "question",
    ...base,
    question: "Which file should I open?",
    choices: ["Open the newest match", long],
    multiSelect: false,
  }
  await mount(
    <PromptDock
      botName="Scout"
      waiting={waiting}
      onAnswer={() => undefined}
      onOwnWords={() => undefined}
    />,
    async () => {
      const row = button(long)
      if (!row) throw new Error("the choice is a control")
      assert.ok(!FIXED_HEIGHT.test(row.className), "the choice row can grow with its words")
      const words = [...row.querySelectorAll("span")].find((el) => el.textContent === long)
      if (!words) throw new Error("the choice draws its words")
      for (let at: Element | null = words; at && at !== row.parentElement; at = at.parentElement)
        assert.ok(!ONE_LINE.test(at.getAttribute("class") ?? ""), "the choice words may wrap")
    },
  )
})

test("an approval whose host names no answers offers Allow once and Don't allow", async () => {
  const waiting: Waiting = { kind: "approval", ...base, command: "rm -rf build", choices: [] }
  await mount(
    <PromptDock
      botName="Scout"
      waiting={waiting}
      onAnswer={() => undefined}
      onOwnWords={() => undefined}
    />,
    async () => {
      assert.ok(button("Allow once"))
      assert.ok(button("Don’t allow"))
      assert.equal(button("Allow in this chat"), null)
      assert.equal(button("Always allow"), null)
      assert.ok(find("section"))
    },
  )
})
