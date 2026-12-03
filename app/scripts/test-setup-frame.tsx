/**
 * One frame for every step of the first run (ADR 0196): a band drawn from the character's own art,
 * one headline, one support line, a nested card stating what the step does to you, the step's own
 * control, one full-width action, and the dots that say which step this is. The sign-in step wears
 * it, and the gate's first paint is the same frame with a loader where the words go.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { findBot } from "@/components/bot"
import { SetupStep, SetupWaiting } from "@/components/setup-step"
import { SETUP_COPY } from "@/lib/setup-copy"

import { click, find, findAll, mount, text, wordsOf } from "./component-kit.tsx"

const copy = SETUP_COPY["sign-in"]!
const card = copy.card
const CONSEQUENCE = '[data-slot="setup-card"]'
const ACTION = "Sign in with GitHub"

test("a step draws its headline as the one heading, with the support line under it", async () => {
  await mount(<SetupStep step={1} copy={copy} />, async () => {
    const heading = find("h1")
    assert.ok(heading, "the step draws a heading")
    assert.equal(wordsOf(heading), copy.title, "the heading is the step's own headline")
    assert.equal(findAll("h1").length, 1, "one heading per step")
    assert.ok(text().includes(copy.support), "the support line is on screen")
  })
})

test("a step states its consequence in one nested card, from its own words", async () => {
  await mount(<SetupStep step={1} copy={copy} />, async () => {
    const consequence = find(CONSEQUENCE)
    assert.ok(consequence, "the step draws its consequence card")
    assert.deepEqual(
      [...consequence.children].map((part) => wordsOf(part)),
      [card.eyebrow, card.title, card.body],
      "the card holds its eyebrow, its title and its body",
    )
  })
})

test("a step whose consequence is a list draws the list under the sentence", async () => {
  const notes = "Never shared: your messages."
  await mount(<SetupStep step={1} copy={copy} cardBody={<p>{notes}</p>} />, async () => {
    const consequence = find(CONSEQUENCE)!
    assert.ok(wordsOf(consequence).includes(card.body), "the sentence still stands")
    assert.ok(text().includes(notes), "and the step's own list follows it")
  })
})

test("the step's action is one button named by its label, and a disabled one can't be pressed", async () => {
  let pressed = 0
  await mount(
    <SetupStep
      step={1}
      copy={copy}
      action={{ label: ACTION, disabled: true, onClick: () => void (pressed += 1) }}
    />,
    async () => {
      const button = findAll("button").find((one) => wordsOf(one) === ACTION)
      assert.ok(button, "the action is on screen, named by its label")
      assert.ok(button.hasAttribute("disabled"), "a disabled action can't be pressed")
      await click(button)
      assert.equal(pressed, 0, "and pressing it does nothing")
    },
  )
})

test("an action that can be pressed answers the reader's tap", async () => {
  let pressed = 0
  await mount(
    <SetupStep
      step={1}
      copy={copy}
      action={{ label: ACTION, onClick: () => void (pressed += 1) }}
    />,
    async () => {
      const button = findAll("button").find((one) => wordsOf(one) === ACTION)
      assert.ok(button, "the action is on screen")
      await click(button)
      assert.equal(pressed, 1, "one tap is one press")
    },
  )
})

test("the dots announce which step of how many the reader is on", async () => {
  await mount(<SetupStep step={1} copy={copy} />, async () => {
    const dots = find('ol[aria-label="Step 1 of 4"]')
    assert.ok(dots, "the dots say Step 1 of 4")
    assert.equal(dots.children.length, 4, "one dot per step")
  })
})

test("the band is drawn from the character the device has, under the character's own name", async () => {
  await mount(<SetupStep step={1} copy={copy} character="pixel" />, async () => {
    const portrait = find('[role="img"]')
    assert.ok(portrait, "the band draws the character")
    assert.equal(
      portrait.getAttribute("aria-label"),
      findBot("pixel").name,
      "the character announces its own name",
    )
  })
})

test("a refusal the step holds is said above the headline", async () => {
  const hold = {
    words: "The host didn't answer.",
    refuse: () => {},
    write: async () => true,
    clear: () => {},
    dismiss: () => {},
  }
  await mount(<SetupStep step={1} copy={copy} hold={hold} />, async () => {
    const said = find('[role="alert"]')
    assert.ok(said, "the refusal is on screen")
    assert.ok(wordsOf(said).includes(hold.words), "in the words it holds")
    const heading = find("h1")!
    assert.ok(
      said.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING,
      "and above the headline",
    )
  })
})

test("the gate's first paint is the same frame, waiting", async () => {
  await mount(<SetupWaiting />, async () => {
    assert.ok(find('[data-slot="spinner"]'), "a loader stands where the words go")
    assert.equal(find("h1"), null, "a frame with nothing to say draws no headline")
    assert.equal(find(CONSEQUENCE), null, "and no consequence card")
    assert.equal(find('[aria-label^="Step "]'), null, "and no dots")
  })
})
