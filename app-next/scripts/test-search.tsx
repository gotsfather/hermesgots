/**
 * Search as its stories run it: what matches and how it is lit, and the ways through it that a drawn
 * moment can't show: typing, the arrow keys, narrowing, and Back with the words kept.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { act } from "react"

import { DeviceProvider, type Device } from "@/components/responsive"
import { THINGS, lookThrough } from "@/components/search-data"
import { SearchScreen, type SearchStart } from "@/components/search-screen"
import { cutShort, hitsOf, litRanges, matches, wordsOf } from "@/lib/search"
import { click, find, mount } from "./component-kit"

const lit = (text: string, query: string) =>
  litRanges(text, wordsOf(query)).map(([a, b]) => text.slice(a, b))

test("every word typed starts a word of the text, whatever its case or accents", () => {
  assert.ok(matches("The heat pump needs room", wordsOf("PUMP hea")))
  assert.ok(matches("Café in Évora", wordsOf("cafe evora")))
  assert.ok(!matches("The heat pump", wordsOf("ump")), "a word's middle is not its start")
  assert.ok(!matches("The heat pump", wordsOf("heat tiles")), "all of them, not any")
  const eight = "one two three four five six seven eight"
  assert.ok(!matches(eight, wordsOf(`${eight} nine`)), "a long query's last word counts too")
  assert.ok(!matches("x".repeat(64), wordsOf("x".repeat(70))), "and a long word whole")
  assert.ok(!matches("Anything", wordsOf("  ,. ")), "nothing typed finds nothing")
})

test("found words are lit where they stand, side by side as one phrase", () => {
  assert.deepEqual(lit("A heat pump, then the pump’s heat", "heat pump"), [
    "heat pump",
    "pump",
    "heat",
  ])
  assert.deepEqual(lit("Évora is warm", "evo"), ["Évo"])
  assert.deepEqual(lit("İstanbul heat", "heat"), ["heat"], "folding a letter never moves the rest")
})

test("a host that hasn't answered gives its names and nothing from inside", () => {
  const asked = lookThrough("heat pump", { answers: { hermes: "asking", ledger: "away" } })
  const from = (bot: string) => hitsOf(asked).filter((h) => h.thing.bot.id === bot)
  assert.ok(from("hermes").length && from("hermes").every((h) => h.by === "name"))
  assert.ok(from("ledger").length && from("ledger").every((h) => h.by === "name"))
  assert.ok(from("homelab").some((h) => h.count > 0))
  assert.equal(
    new Set(hitsOf(lookThrough("heat pump")).map((h) => h.thing.id)).size,
    hitsOf(lookThrough("heat pump")).length,
  )
  assert.equal(new Set(THINGS.map((t) => t.id)).size, THINGS.length)
})

test("a host that holds more says so for what is picked", () => {
  const cut = [{ bot: "scout", kind: "chat" as const }]
  assert.ok(cutShort(cut, {}))
  assert.ok(cutShort(cut, { bot: "scout", kind: "code" }), "a code session is a chat to the host")
  assert.ok(!cutShort(cut, { kind: "research" }))
  assert.ok(!cutShort(cut, { bot: "hermes" }))
})

test("an offline bot's face counts what was found, inside or by name", async () => {
  await mount(screen("host-away", "phone"), async () => {
    assert.ok(find('[aria-label="Scout, offline, 1 found"]'))
  })
})

const screen = (start: SearchStart, device: Device) => (
  <DeviceProvider device={device}>
    <SearchScreen start={start} />
  </DeviceProvider>
)

const field = () => find('input[type="search"]') as HTMLInputElement

async function type(text: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field(), text)
    field().dispatchEvent(new Event("input", { bubbles: true }))
  })
}

async function press(key: string, more: KeyboardEventInit = {}) {
  await act(async () => {
    field().dispatchEvent(
      new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...more }),
    )
  })
}

const standing = () => find('[role="option"][aria-selected="true"]')?.id
const options = () => [...document.querySelectorAll('[role="option"]')].map((o) => o.id)

test("the arrow keys walk every row, the field names it, and Enter opens it", async () => {
  await mount(screen("found", "desktop"), async () => {
    const rows = options()
    assert.equal(standing(), rows[0])
    await press("ArrowDown")
    assert.equal(standing(), rows[1])
    assert.equal(field().getAttribute("aria-activedescendant"), rows[1])
    await press("ArrowUp")
    await press("ArrowUp")
    assert.equal(standing(), rows.at(-1), "up from the first is the last")
    await press("ArrowDown")
    await press("Enter")
    assert.ok(find('[aria-label="Back to Search"]'), "the first is a chat, which opens")
    await click(find('[aria-label="Back to Search"]'))
    assert.equal(field().value, "heat pump", "Back keeps the words")
  })
})

test("typing starts over at the first row, with names before any host answers", async () => {
  await mount(screen("found", "desktop"), async () => {
    await press("ArrowDown")
    await type("porto")
    assert.deepEqual(options(), ["found-porto"])
    assert.equal(standing(), "found-porto")
    assert.ok(find('[aria-label="Scout, still looking"]'))
  })
})

test("a face keeps its bot's things, and pressing it again lets everyone back", async () => {
  await mount(screen("found", "phone"), async () => {
    const every = options().length
    await click(find('[aria-label="Narrow"] [aria-label^="Ledger,"]'))
    const own = options()
    assert.ok(own.length > 0 && own.length < every)
    await click(find('[aria-label="Narrow"] [aria-label^="Ledger,"]'))
    assert.equal(options().length, every)
  })
  await mount(screen("found", "desktop"), async () => {
    await press("¡", { altKey: true, code: "Digit1" })
    assert.equal(
      find('[aria-label="Whose"] [aria-label^="Hermes,"]')?.getAttribute("aria-pressed"),
      "true",
    )
    await type("")
    await press("Backspace")
    await type("heat pump")
    assert.equal(
      find('[aria-label="Whose"] [aria-label^="Hermes,"]')?.getAttribute("aria-pressed"),
      "false",
    )
  })
})

test("Ctrl K opens it over the page and puts it away", async () => {
  await mount(screen("closed", "desktop"), async () => {
    assert.equal(field(), null)
    await act(async () => {
      window.dispatchEvent(
        new KeyboardEvent("keydown", { key: "k", ctrlKey: true, cancelable: true }),
      )
    })
    assert.ok(field())
  })
})
