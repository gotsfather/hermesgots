/**
 * The foot's search at the width where the field is the foot's own: a list narrowed by words keeps the
 * field that shows them, even when those words were typed into the bar at a wider width. A reader who
 * narrows the window must not be left with rows missing and no field to clear.
 *
 * The screen holds the words and the foot holds whether its field is up, so this draws the pair over a
 * real state, not a stub.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { useState } from "react"

import { ListFoot } from "@/components/list-foot"

import { click, find, missing, mount } from "./component-kit.tsx"

/** The foot, with its words held by the screen the way every list holds them. */
function Foot({ words = "" }: { words?: string }) {
  const [query, setQuery] = useState(words)
  return (
    <ListFoot
      searchable
      query={query}
      onQueryChange={setQuery}
      searchLabel="Search projects"
      onNew={() => {}}
      newLabel="New project"
    />
  )
}

test("a foot whose words narrow the list draws the field that holds them", async () => {
  await mount(<Foot words="web" />, async () => {
    const field = find("#chats-search") as HTMLInputElement | undefined
    assert.ok(field, "the field stands with the words, though no circle was pressed")
    assert.equal(field?.value, "web", "and it holds them")

    await click(find('[aria-label="Close search"]'))
    assert.ok(missing("#chats-search"), "closing puts the field away")
    assert.ok(find('[data-search-toggle]'), "and the circle is back in its place")
  })
})
