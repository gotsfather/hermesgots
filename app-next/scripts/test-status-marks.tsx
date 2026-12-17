/**
 * The status dot stays on the bot profile beside the host line, and no longer sits over the coin on
 * the sidebar card or a Roster row. The coin's own boundary already carries its state.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { BOTS } from "@/components/bots"
import { ProfileTop } from "@/components/profile-parts"
import { RosterRow } from "@/components/roster"
import { BotCard } from "@/components/sidebar"
import { mount } from "./component-kit"

const hermes = BOTS[0]

/** The inline-sized dots a StatusDot draws; CountBadge has no inline width. */
const dots = (root: ParentNode) =>
  [...root.querySelectorAll("span.rounded-full")].filter(
    (span) => (span as HTMLElement).style.width !== "",
  )

test("the sidebar card keeps its written status and drops the coin dot", async () => {
  await mount(<BotCard bot={{ ...hermes, presence: "idle" }} />, async () => {
    const button = document.querySelector("button")
    assert.ok(button, "the bot card is on screen")
    assert.equal(dots(button).length, 0, "no status dot on the coin")
    assert.match(button.textContent ?? "", /Home server · online/)
  })
})

test("a Roster row keeps its written status and drops the coin dot", async () => {
  await mount(<RosterRow bot={{ ...hermes, presence: "idle" }} withHost />, async () => {
    const button = document.querySelector("button")
    assert.ok(button, "the Roster row is on screen")
    assert.equal(dots(button).length, 0, "no status dot on the coin")
    assert.match(button.textContent ?? "", /Online · Home server/)
  })
})

test("the bot profile keeps the dot beside the host and drops the written status", async () => {
  await mount(<ProfileTop bot={{ ...hermes, presence: "idle" }} />, async () => {
    const line = document.querySelector("p")
    assert.ok(line, "the host line is on screen")
    assert.equal(line.textContent?.trim(), "Home server")
    const found = dots(line)
    assert.equal(found.length, 1, "the presence dot remains")
    assert.ok(found[0].classList.contains("bg-success"), "green while online")
  })
})

test("the offline profile host line keeps its grey dot and no written status", async () => {
  await mount(<ProfileTop bot={{ ...hermes, presence: "offline" }} />, async () => {
    const line = document.querySelector("p")
    assert.ok(line, "the host line is on screen")
    assert.equal(line.textContent?.trim(), "Home server")
    const found = dots(line)
    assert.equal(found.length, 1, "the presence dot remains")
    assert.ok(found[0].classList.contains("bg-muted-foreground"), "grey while offline")
  })
})
