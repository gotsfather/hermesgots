/**
 * The routines screen's drawing, as this device remembers it: the list of cards or the agenda of the
 * days. It is the device's own record — the account's appearance record is never read for it and
 * never written by it — and a record this build cannot read draws the list, since a screen that
 * opened on a calendar nobody asked for is the worse of the two mistakes.
 *
 * The store a fake `localStorage` needs before the module loads is installed here, because the record
 * is read once, when the module is first imported.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { installLocalStorage, refuseWrites } from "./local-storage.mjs"

// The record is read once, when the module is first imported, so the store it reads is installed here.
const stored = installLocalStorage()

const { KEY, parseView, routineView, setRoutineView } = await import("../src/lib/routine-view.ts")

test("a device that never chose draws the list", () => {
  assert.equal(parseView(null), "list", "nothing stored is the list")
  assert.equal(routineView(), "list", "and the device's own record says the same")
})

test("a record this build cannot read reads as the list", () => {
  assert.equal(parseView('"agenda'), "list", "a truncated record is no choice at all")
  assert.equal(parseView("agenda"), "list", "a bare word is not the record this build writes")
  assert.equal(parseView('"calendar"'), "list", "a value this build never writes is not a drawing")
  assert.equal(parseView('"agenda"'), "agenda", "and the one it did write is read back")
})

test("the reader's pick is written whole and read back", () => {
  setRoutineView("agenda")
  assert.equal(routineView(), "agenda", "the agenda is what the device now says")
  assert.equal(stored.get(KEY), '"agenda"', "written as the one value on its own")
  setRoutineView("list")
  assert.equal(routineView(), "list", "and a pick back to the list is the same record")
  assert.equal(stored.get(KEY), '"list"', "with nothing else beside it")
})

test("storage that refuses the write still draws the pick for this session", () => {
  const restore = refuseWrites()
  try {
    setRoutineView("agenda")
    assert.equal(routineView(), "agenda", "the pick holds while the app is open")
  } finally {
    restore()
    setRoutineView("list")
  }
})
