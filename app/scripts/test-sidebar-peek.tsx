/**
 * A sidebar row's parts, in the three forms the sidebar draws them in: the open list's whole row,
 * the icon rail's mark alone, and the rail's peek — a card beside an icon it stands next to, so it
 * draws the row's content and not the mark that icon already is (a Decision on the rail's peek).
 *
 * The card's own width and its timings are geometry and time, which a DOM without layout cannot
 * measure: `pnpm e2e sidebar-collapse` reads those off the page.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { SidebarRowBody } from "@/components/sidebar-row-body"
import { sidebarRows } from "@/lib/sidebar-layout"

import { mount } from "./component-kit.tsx"

const CANVAS_TITLE = "A marked canvas"
const rows = sidebarRows([{ id: "cv-1", title: CANVAS_TITLE }])
const code = rows.find((row) => row.id === "code")
const pin = rows.find((row) => row.kind === "pin")
if (!code || !pin) throw new Error("the sidebar's table draws Code and the pin")

const words = () => document.body.textContent ?? ""
/** Every mark either kind of row draws arrives as an inline icon in one slot. */
const marks = () => document.querySelectorAll("svg").length

test("the open sidebar's row draws the mark and the name", async () => {
  await mount(<SidebarRowBody row={code} form="row" />, async () => {
    assert.equal(marks(), 1, "the row draws its one mark")
    assert.match(words(), /Code/, "and its name")
  })
})

test("a pin's row draws the canvas's mark and its title", async () => {
  await mount(<SidebarRowBody row={pin} form="row" />, async () => {
    assert.equal(marks(), 1, "the row draws the canvas's mark")
    assert.match(words(), new RegExp(CANVAS_TITLE), "and its title")
  })
})

test("the rail's row is the mark alone, since the item's own name says it", async () => {
  await mount(<SidebarRowBody row={code} form="icon" />, async () => {
    assert.equal(marks(), 1, "the rail's row keeps its mark")
    assert.doesNotMatch(words(), /Code/, "and draws no name")
  })
})

test("a peek draws the name and no mark: the icon beside it already is one", async () => {
  await mount(<SidebarRowBody row={code} form="peek" />, async () => {
    assert.equal(marks(), 0, "the peek draws no mark")
    assert.match(words(), /Code/, "and keeps the name it stands beside")
  })
})

test("a pinned canvas's peek draws its title and not its mark", async () => {
  await mount(<SidebarRowBody row={pin} form="peek" />, async () => {
    assert.equal(marks(), 0, "the peek repeats no mark")
    assert.match(words(), new RegExp(CANVAS_TITLE), "and keeps the canvas's title")
  })
})
