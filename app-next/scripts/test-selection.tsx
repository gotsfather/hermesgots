/**
 * A list's selection: a hold picks a row without opening it, a tap then toggles rows, back leaves the
 * selection, and a batch takes its rows off the list at the press and brings back the refused ones.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { act } from "react"

import {
  SelectionBar,
  SelectionScope,
  usePick,
  useSelection,
  type Selection,
} from "@/components/selection"
import { closeTopOverlay } from "@/lib/overlay-back"
import { click, find, mount, settle, until } from "./component-kit"

function Row({ id, onOpen }: { id: string; onOpen: (id: string) => void }) {
  const pick = usePick(id, () => onOpen(id))
  return (
    <button type="button" data-row={id} {...pick.props}>
      {id}
    </button>
  )
}

let current: Selection | undefined
function List({
  ids,
  onOpen,
  task,
}: {
  ids: string[]
  onOpen: (id: string) => void
  task: (keys: string[]) => Promise<string[]>
}) {
  const sel = useSelection(ids)
  current = sel
  const rows = ids.filter((id) => !sel.gone.has(id))
  return (
    <SelectionScope value={sel}>
      {rows.map((id) => (
        <Row key={id} id={id} onOpen={onOpen} />
      ))}
      {sel.selecting && (
        <SelectionBar count={sel.picked.length} onDone={sel.clear}>
          <button
            type="button"
            data-delete
            onClick={() => sel.run(sel.picked, task, { hide: true, failed: () => "refused" })}
          >
            Delete
          </button>
        </SelectionBar>
      )}
    </SelectionScope>
  )
}

const hold = async (el: Element | null) => {
  assert.ok(el)
  await act(async () => {
    el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }))
  })
  await settle()
}

test("a hold picks a row, a tap then toggles rows instead of opening them, and back leaves", async () => {
  const opened: string[] = []
  await mount(
    <List ids={["a", "b", "c"]} onOpen={(id) => opened.push(id)} task={async () => []} />,
    async () => {
      await hold(find('[data-row="a"]'))
      assert.deepEqual(current?.picked, ["a"])
      assert.equal(find('[data-row="a"]')?.getAttribute("aria-pressed"), "true")
      await click(find('[data-row="b"]'))
      assert.deepEqual(current?.picked, ["a", "b"])
      await click(find('[data-row="a"]'))
      assert.deepEqual(current?.picked, ["b"])
      assert.ok(find('[role="toolbar"][aria-label="1 selected"]'))
      assert.deepEqual(opened, [])
      await act(async () => void closeTopOverlay())
      await settle()
      assert.equal(current?.selecting, false)
      await click(find('[data-row="c"]'))
      assert.deepEqual(opened, ["c"])
    },
  )
})

test("a batch hides its rows at the press and brings back only the ones refused", async () => {
  let finish: (refused: string[]) => void = () => {}
  const task = () => new Promise<string[]>((resolve) => (finish = resolve))
  await mount(<List ids={["a", "b", "c"]} onOpen={() => {}} task={task} />, async () => {
    await hold(find('[data-row="a"]'))
    await click(find('[data-row="b"]'))
    await click(find("[data-delete]"))
    assert.equal(current?.selecting, false, "the selection goes at the press")
    assert.equal(find('[data-row="a"]'), null)
    assert.equal(find('[data-row="b"]'), null)
    assert.ok(find('[data-row="c"]'))
    await act(async () => finish(["b"]))
    await until(() => find('[data-row="b"]') !== null, "the refused row comes back")
    assert.equal(find('[data-row="a"]'), null)
  })
})
