/**
 * What a message carries, in the box that sends it: the staged and quoted files stand inside the
 * composer, above the words, so one surface holds what will be sent — not a row on the box's edge.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { Composer } from "@/components/composer"
import { act } from "react"
import { click, find, mount, settle } from "./component-kit.tsx"

const chip = (name: string) => document.querySelector(`button[aria-label="Take ${name} out"]`)

const files = (taken: string[] = []) => (
  <ul aria-label="Files in your message">
    {["notes.md", "chart.png"].map((name) => (
      <li key={name}>
        <span>{name}</span>
        <button type="button" aria-label={`Take ${name} out`} onClick={() => taken.push(name)}>
          x
        </button>
      </li>
    ))}
  </ul>
)

test("a staged file stands inside the box, above the words", async () => {
  await mount(<Composer botName="Hermes" value="" files={files()} />, async () => {
    const box = find("[data-slot='composer-box']")
    assert.ok(box, "the box the words are typed in")
    const chipButton = chip("notes.md")
    assert.ok(chipButton, "the file's own chip")
    assert.ok(box?.contains(chipButton), "the chip stands inside the box, not above it")
    assert.ok(
      box?.querySelector("[data-slot='composer-files']"),
      "and the row it sits in is the box's own top edge",
    )
  })
})

test("taking a file out of the box is still its own press", async () => {
  const taken: string[] = []
  await mount(<Composer botName="Hermes" value="" files={files(taken)} />, async () => {
    await click(chip("chart.png"))
    assert.deepEqual(taken, ["chart.png"], "the press is the caller's, once")
  })
})

test("the box opens into two rows the moment the field is used", async () => {
  await mount(<Composer botName="Hermes" value="" files={files()} />, async () => {
    const form = find("[data-slot='composer-field']")?.closest("form")
    assert.ok(form, "the box's form")
    assert.equal(form.className.includes("flex-wrap"), false, "one row until the field is used")

    const field = find("[data-slot='composer-field'] textarea")
    assert.ok(field, "the words field")
    await act(async () => {
      field.dispatchEvent(new Event("focusin", { bubbles: true }))
    })
    await settle()
    assert.ok(
      (find("[data-slot='composer-field']")?.closest("form")?.className ?? "").includes(
        "flex-wrap",
      ),
      "two rows: the words on their own line, the controls under them",
    )
    assert.ok(
      (find("[data-slot='composer-field']")?.className ?? "").includes("order-first"),
      "and the words above the controls",
    )
  })
})
