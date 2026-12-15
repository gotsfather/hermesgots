/**
 * A bot's reply is drawn as the Markdown it was written in: its emphasis, lists, code and tables are
 * shown, never their marks, and raw HTML in it is never drawn.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { BotText } from "@/components/chat-parts"
import { mount } from "./component-kit"

const REPLY = [
  "## Why the sky is blue",
  "",
  "Sunlight is **scattered** by air, and `blue` light the most.",
  "",
  "- short waves",
  "- [x] checked",
  "",
  "```sh",
  "echo hi",
  "```",
  "",
  "| colour | wave |",
  "| --- | --- |",
  "| blue | short |",
  "",
  'See [the source](https://example.com). <img src="x" onerror="alert(1)"> <b>raw</b>',
].join("\n")

test("a reply shows its formatting, not its marks", async () => {
  await mount(<BotText text={REPLY} />, async () => {
    const text = document.body.textContent ?? ""
    assert.ok(!text.includes("**"), "no bold marks")
    assert.ok(!text.includes("##"), "no heading marks")
    assert.ok(!text.includes("| --- |"), "no table marks")
    assert.equal(document.querySelector("h3")?.textContent, "Why the sky is blue")
    assert.equal(document.querySelector("strong")?.textContent, "scattered")
    assert.equal(document.querySelector("pre code")?.textContent?.trim(), "echo hi")
    assert.equal(document.querySelectorAll("td").length, 2)
    assert.ok(document.querySelector("input[type=checkbox]:checked"))
    const link = document.querySelector("a")
    assert.equal(link?.getAttribute("target"), "_blank")
    assert.equal(link?.getAttribute("rel"), "noopener noreferrer")
  })
})

test("raw HTML in a reply is never drawn", async () => {
  await mount(<BotText text={REPLY} />, async () => {
    assert.equal(document.querySelector("img"), null)
    assert.equal(document.querySelector("b"), null)
  })
})
