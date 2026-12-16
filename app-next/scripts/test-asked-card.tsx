/** The Receipt card: every state it draws, its screen-reader words and its choice folding. */
import assert from "node:assert/strict"
import test from "node:test"

import { AskedCard } from "@/components/asked-card"
import { BOTS } from "@/components/bots"
import { receiptOf, type Receipt } from "@/lib/clarify-receipt"
import { click, find, mount } from "./component-kit.tsx"

const replied = (
  question: string,
  choices: string[] | null,
  status: "answered" | "skipped" | "unanswered",
  user_response: string | string[] | null,
) => ({ question, choices_offered: choices, status, user_response })

const card = (
  questions: { question: string; choices?: string[]; multi_select?: boolean }[],
  responses: ReturnType<typeof replied>[],
  outcome = "submitted",
): Receipt =>
  receiptOf({
    arguments: JSON.stringify({ questions }),
    result: JSON.stringify({ responses, outcome }),
  }) ?? { questions: [] }

const button = (words: string) =>
  [...document.querySelectorAll("button")].find((one) => one.textContent?.trim() === words) ?? null

test("a receipt card draws chips, quotes, tags and screen-reader words", async () => {
  const question = "Where should the drawer remember it was open?"
  const choices = ["On this device", "Synced to the host", "Not at all"]
  await mount(
    <AskedCard
      bot={BOTS[0]}
      model={card(
        [{ question, choices: ["On this device (Recommended)", ...choices.slice(1)] }],
        [replied(question, choices, "answered", "Synced to the host")],
      )}
    />,
    async () => {
      const figure = find("figure")
      assert.ok(figure)
      assert.equal(figure.getAttribute("aria-label"), `Hermes asked: ${question}`)
      assert.match(figure.textContent ?? "", /Hermes asked/)
      assert.equal(find('[data-choice="Synced to the host"]')?.getAttribute("data-picked"), "true")
      assert.equal(find('[data-choice="Not at all"]')?.getAttribute("data-picked"), null)
      assert.ok(find('[aria-label="Recommended"]'), "the marked choice carries its star label")
      assert.match(figure.textContent ?? "", /picked/)
    },
  )

  await mount(
    <AskedCard
      bot={BOTS[0]}
      model={card(
        [
          {
            question: "What should the setting be called?",
            choices: ["Drawer memory", "Remember drawer"],
          },
        ],
        [
          replied(
            "What should the setting be called?",
            ["Drawer memory", "Remember drawer"],
            "answered",
            "Call it Restore drawer, it matches the other toggles",
          ),
        ],
      )}
    />,
    async () => {
      const text = document.body.textContent ?? ""
      assert.match(text, /Call it Restore drawer, it matches the other toggles/)
      assert.match(text, /Instead of/)
      assert.equal(find('[data-choice="Drawer memory"]')?.getAttribute("data-picked"), null)
    },
  )

  await mount(
    <AskedCard
      bot={BOTS[0]}
      model={card(
        [{ question: "Record a demo GIF for the PR?", choices: ["Yes", "No"] }],
        [replied("Record a demo GIF for the PR?", ["Yes", "No"], "skipped", null)],
      )}
    />,
    async () => {
      assert.match(document.body.textContent ?? "", /Skipped/)
      assert.equal(find("figure")?.getAttribute("data-state"), "skipped")
      assert.equal(document.querySelectorAll("[data-picked]").length, 0)
    },
  )

  await mount(
    <AskedCard
      bot={BOTS[0]}
      model={card(
        [{ question: "Record a demo GIF for the PR?", choices: ["Yes", "No"] }],
        [replied("Record a demo GIF for the PR?", ["Yes", "No"], "unanswered", null)],
      )}
    />,
    async () => {
      assert.match(document.body.textContent ?? "", /No answer/)
      assert.equal(find("figure")?.getAttribute("data-state"), "unanswered")
    },
  )
})

test("a receipt card draws a set with numbers and an inner tag", async () => {
  const first = "Open it as a draft?"
  const second = "Which checks should run on it?"
  await mount(
    <AskedCard
      bot={BOTS[0]}
      model={card(
        [
          { question: first, choices: ["Yes, as a draft", "No, ready for review"] },
          { question: second, choices: ["Lint", "Tests", "Build"] },
        ],
        [
          replied(
            first,
            ["Yes, as a draft", "No, ready for review"],
            "answered",
            "Yes, as a draft",
          ),
          replied(second, ["Lint", "Tests", "Build"], "skipped", null),
        ],
      )}
    />,
    async () => {
      const text = document.body.textContent ?? ""
      assert.match(text, /2 questions/)
      assert.match(text, /1 of 2/)
      assert.match(text, /2 of 2/)
      assert.equal(document.querySelectorAll("[data-question]").length, 2)
      assert.match(find('[data-question="2"]')?.textContent ?? "", /Skipped/)
      assert.doesNotMatch(find('[data-question="1"]')?.textContent ?? "", /Skipped/)
    },
  )
})

test("a receipt card lists long choices and folds more than four", async () => {
  await mount(
    <AskedCard
      bot={BOTS[0]}
      model={card(
        [
          {
            question: "How strict should the check be?",
            choices: [
              "Refuse the step and say what to do instead",
              "Warn in the result, never block the work",
            ],
          },
        ],
        [
          replied(
            "How strict should the check be?",
            [
              "Refuse the step and say what to do instead",
              "Warn in the result, never block the work",
            ],
            "answered",
            "Warn in the result, never block the work",
          ),
        ],
      )}
    />,
    async () => {
      assert.ok(find('[data-layout="list"]'))
      assert.equal(find('[data-layout="chips"]'), null)
      assert.equal(
        find('[data-choice="Warn in the result, never block the work"]')?.getAttribute(
          "data-picked",
        ),
        "true",
      )
    },
  )

  const regions = ["Amsterdam", "Frankfurt", "London", "Paris", "Stockholm", "Dublin"]
  const many = card(
    [{ question: "Which region should the host run in?", choices: regions }],
    [replied("Which region should the host run in?", regions, "answered", "Stockholm")],
  )
  await mount(<AskedCard bot={BOTS[0]} model={many} />, async () => {
    assert.equal(document.querySelectorAll("[data-choice]").length, 3)
    assert.equal(find('[data-choice="Stockholm"]')?.getAttribute("data-picked"), "true")
    const more = button("+3 more")
    assert.ok(more, "the folded choices offer +3 more")
    await click(more)
    assert.equal(document.querySelectorAll("[data-choice]").length, 6)
    const fewer = button("Show fewer")
    assert.ok(fewer)
    await click(fewer)
    assert.equal(document.querySelectorAll("[data-choice]").length, 3)
    assert.ok(button("+3 more"))
  })
})

test("a receipt card shows every pick when over four are all picked", async () => {
  const picks = ["A", "B", "C", "D", "E"]
  const model = card(
    [{ question: "Pick?", choices: picks, multi_select: true }],
    [replied("Pick?", picks, "answered", picks)],
  )
  await mount(<AskedCard bot={BOTS[0]} model={model} />, async () => {
    assert.equal(document.querySelectorAll("[data-choice]").length, 5)
    assert.equal(button("Show fewer"), null)
    assert.equal(button("+0 more"), null)
  })
})
