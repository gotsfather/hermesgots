/**
 * One list row as a selection draws it (`components/item-list.tsx`): a finger held on the row starts
 * a selection with it picked and never opens it, and while the list is selecting the row is a pick —
 * a button carrying the selection mark, whose press toggles and never navigates. A row with no hold
 * is the link it always was.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { act, useState, type ReactNode } from "react"
import { MemoryRouter, Route, Routes } from "react-router"

import { ItemRow } from "@/components/item-list"
import { HOLD_MS } from "@/lib/press-hold"

import { click, find, findText, missing, mount, Path, path, until } from "./component-kit.tsx"

/** The row under a router, so a press that navigated would land somewhere a case can read. */
const screen = (row: ReactNode) => (
  <MemoryRouter initialEntries={["/list"]}>
    <Path />
    <Routes>
      <Route path="/list" element={row} />
      <Route path="/c/:id" element={<p>the chat</p>} />
    </Routes>
  </MemoryRouter>
)

const listRow = (extra: Record<string, unknown> = {}) =>
  screen(<ItemRow title="A chat" link={{ to: "/c/1" }} {...extra} />)

/** A finger going down on the row, as a touch device sends it. */
async function pressDown(element: Element) {
  await act(async () => {
    element.dispatchEvent(
      new window.PointerEvent("pointerdown", {
        bubbles: true,
        pointerType: "touch",
        clientX: 1,
        clientY: 1,
      }),
    )
  })
}

async function lift(element: Element) {
  await act(async () => {
    element.dispatchEvent(new window.PointerEvent("pointerup", { bubbles: true }))
  })
}

test("a row with no hold is the link it always was", async () => {
  await mount(listRow(), async () => {
    await click(find("a"))
    assert.equal(path(), "/c/1", "the press opens the row")
  })
})

test("a held finger starts a selection and never opens the row", async () => {
  let held = 0
  await mount(listRow({ onHold: () => (held += 1) }), async () => {
    const link = find("a")
    assert.ok(link, "a row that is not selecting is a link")
    await pressDown(link)
    await until(async () => held === 1, "the hold to fire")
    await lift(link)
    // The click a hold ends in is swallowed: the row it was held on is not opened by it.
    await click(link)
    assert.equal(path(), "/list", "the hold never opened the row")
  })
})

test("a selecting row is a pick: a button with the mark, whose press toggles", async () => {
  const picks: string[] = []
  await mount(
    listRow({ selecting: true, picked: false, onPick: () => picks.push("pick") }),
    async () => {
      assert.ok(missing("a"), "a selecting row is no longer a link")
      const pick = find('[data-slot="row-pick"]')
      assert.equal(pick?.getAttribute("aria-pressed"), "false", "and it says it is unpicked")
      assert.equal(
        find('[data-slot="pick-mark"]')?.getAttribute("data-picked"),
        null,
        "the circle stands unmarked",
      )
      await click(pick)
      assert.deepEqual(picks, ["pick"], "the press toggles the pick")
      assert.equal(path(), "/list", "and never navigates")
    },
  )
})

test("a picked row wears the marked circle", async () => {
  await mount(listRow({ selecting: true, picked: true }), async () => {
    assert.equal(find('[data-slot="row-pick"]')?.getAttribute("aria-pressed"), "true")
    assert.equal(
      find('[data-slot="pick-mark"]')?.getAttribute("data-picked"),
      "",
      "the circle is marked",
    )
  })
})

/**
 * A row that becomes a pick the moment its hold fires, as a list wires it: the hold picks it, and the
 * row is drawn as a pick from then on. It is what the click a hold ends in arrives at.
 */
function Picking({ onPick, onHold }: { onPick: () => void; onHold: () => void }) {
  const [picked, setPicked] = useState(false)
  return (
    <ItemRow
      title="A chat"
      link={{ to: "/c/1" }}
      selecting={picked}
      picked={picked}
      onPick={() => {
        onPick()
        setPicked(false)
      }}
      onHold={() => {
        onHold()
        setPicked(true)
      }}
    />
  )
}

/**
 * A row that leaves while a finger is still on it, as a list does when a write lands and the tree
 * redraws without it: the row the hold armed is gone before the timer it started has run.
 */
function Leaving({ onHold }: { onHold: () => void }) {
  const [shown, setShown] = useState(true)
  return (
    <>
      <button type="button" onClick={() => setShown(false)}>
        hide
      </button>
      {shown && <ItemRow title="A chat" link={{ to: "/c/1" }} onHold={onHold} />}
    </>
  )
}

test("a hold whose row leaves takes its timer with it", async () => {
  // The timer is the row's, so a row that unmounts must take it: left armed, it fires into a
  // selection that no longer has a row to draw, and picks an id nothing answers for.
  let held = 0
  await mount(screen(<Leaving onHold={() => (held += 1)} />), async () => {
    await pressDown(find("a"))
    await click(findText("button", "hide"))
    assert.ok(missing("a"), "the row has gone")
    await new Promise((resolve) => setTimeout(resolve, HOLD_MS + 80))
    assert.equal(held, 0, "the timer died with the row that armed it")
  })
})

test("the click a hold ends in does not toggle the row the hold just picked", async () => {
  // The row is a pick by the time the click arrives, and the pick's press toggles: a hold disarmed by
  // the selection it started would hand that click to the button and unpick the row in the same
  // gesture. The e2e flow found exactly this on a real touchscreen.
  const picks: string[] = []
  let held = 0
  await mount(
    screen(<Picking onPick={() => picks.push("pick")} onHold={() => (held += 1)} />),
    async () => {
      const link = find("a")
      assert.ok(link, "the row starts as the link it is")
      await pressDown(link)
      await until(async () => held === 1, "the hold to fire")
      const pick = find('[data-slot="row-pick"]')
      assert.ok(pick, "and the row is a pick by then")
      await lift(pick)
      await click(pick)
      assert.deepEqual(picks, [], "the press the hold ends in is never the pick")
      assert.equal(
        pick.getAttribute("aria-pressed"),
        "true",
        "so the row the finger was held on stays picked",
      )
    },
  )
})
