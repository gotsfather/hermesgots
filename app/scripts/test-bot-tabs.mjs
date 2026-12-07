/**
 * A bot's addresses as data: its profile leads, its settings pages are Advanced's, and every one of
 * them is built by one rule rather than typed by a screen.
 */
import assert from "node:assert/strict"
import test from "node:test"

import {
  ADVANCED_SEGMENT,
  botAdvancedPath,
  botMainPath,
  botPath,
  botProfileTabPath,
  botTabPath,
  profileTabOf,
  PROFILE_TABS,
} from "../src/lib/bot-tabs.ts"

test("a bot's own address is its profile", () => {
  assert.equal(botPath("bot-1"), "/settings/bots/bot-1")
  assert.equal(botMainPath("bot-1"), "/b/bot-1", "and its chat is the bot's own root")
})

test("a page's address hangs off the bot's, at the segment the page has always had", () => {
  assert.equal(botTabPath("bot-1", "general"), "/settings/bots/bot-1/general")
  assert.equal(botTabPath("bot-1", "speech-to-text"), "/settings/bots/bot-1/speech-to-text")
})

test("the settings pages are listed under Advanced, and only listed there", () => {
  assert.equal(ADVANCED_SEGMENT, "advanced")
  assert.equal(botAdvancedPath("bot-1"), "/settings/bots/bot-1/advanced")
  assert.equal(
    botAdvancedPath("bot-1").startsWith(`${botPath("bot-1")}/`),
    true,
    "one address under the bot's own",
  )
})

test("a tab's address names the tab, and all but the first take a segment", () => {
  assert.equal(PROFILE_TABS.length, 5, "five tabs, and one bar")
  assert.equal(botProfileTabPath("bot-1", "threads"), botPath("bot-1"), "the first is the profile's")
  for (const tab of PROFILE_TABS.slice(1)) {
    assert.equal(botProfileTabPath("bot-1", tab), `${botPath("bot-1")}/${tab}`)
  }
})

test("a segment reads back as its tab, and nothing else reads as one", () => {
  for (const tab of PROFILE_TABS) {
    assert.equal(profileTabOf(tab), tab, `${tab} reads back as itself`)
  }
  assert.equal(profileTabOf("general"), undefined, "a settings page is not a tab")
  assert.equal(profileTabOf(undefined), undefined, "and the bare address names none")
  assert.equal(profileTabOf("advanced"), undefined, "nor does the settings list")
})
