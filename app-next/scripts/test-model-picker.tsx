/**
 * The model picker's leading column wears each provider's own artwork: the vendor's logo for a
 * provider the app knows, and a neutral glyph for a host's own endpoint, never a first letter.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { ModelChooser } from "@/components/model-picker"
import { click, mount } from "./component-kit"

const MENU = {
  providers: [
    { slug: "openai", name: "OpenAI", models: ["gpt-4o"] },
    { slug: "custom:my-router", name: "My Router", models: ["local"] },
  ],
}

const rowNamed = (name: string) =>
  [...document.querySelectorAll("button")].find((button) => button.textContent?.includes(name)) ??
  null

const markOf = (button: Element | null) =>
  button?.querySelector("[data-provider-mark]")?.getAttribute("data-provider-mark") ?? null

const tileOf = (button: Element | null) =>
  (button?.querySelector("[data-provider-mark]")?.parentElement as HTMLElement | null) ?? null

test("the model picker draws a provider's logo instead of its first letter", async () => {
  await mount(
    <ModelChooser
      botName="Hermes"
      menu={MENU}
      recent={[]}
      onPick={() => undefined}
      onRefresh={() => undefined}
      onClose={() => undefined}
    />,
    async () => {
      const openai = rowNamed("OpenAI")
      assert.equal(markOf(openai), "openai", "OpenAI's provider row wears its own logo")
      assert.equal(
        openai?.querySelector("[data-provider-mark]")?.parentElement?.textContent,
        "",
        "the tile holds the logo, not the first letter",
      )
      assert.equal(
        markOf(rowNamed("My Router")),
        "none",
        "a provider with no artwork wears the neutral glyph",
      )
      const backgrounds = [...(tileOf(openai)?.classList ?? [])].filter((name) =>
        name.startsWith("bg-"),
      )
      assert.deepEqual(
        backgrounds,
        ["bg-muted"],
        "every provider's tile keeps the same neutral grey, never a random colour",
      )
      const scores = [...document.querySelectorAll("p")].find((p) =>
        p.textContent?.startsWith("Scores: BenchLM overall"),
      )
      assert.ok(scores?.classList.contains("text-center"), "the BenchLM score note is centred")

      await click(openai)
      assert.equal(
        markOf(rowNamed("gpt-4o")),
        "openai",
        "the provider's model rows wear the same logo",
      )
    },
  )
})
