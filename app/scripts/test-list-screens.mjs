/**
 * The rule behind Developer Settings' **Hide Chat, Projects and Code** switch: the three list
 * screens' addresses, whether a device hides them, and where a visit to one lands. Read here as the
 * rule alone — no database, no DOM, no host — because what a screen asks is the rule's answer and not
 * its conditions.
 */
import assert from "node:assert/strict"
import test from "node:test"

import {
  CHATS_PATH,
  CODE_PATH,
  HOME_PATH,
  hidesListScreens,
  isListScreen,
  landingOf,
  PROJECTS_PATH,
} from "../src/lib/list-screens.ts"

test("the three list screens answer at the addresses the app already links to", () => {
  // A stored pill, a sidebar row and a chat's way back all name these strings, so a move has to be a
  // failure here rather than every kept pill silently left behind.
  assert.equal(CHATS_PATH, "/chat", "Chat's list")
  assert.equal(PROJECTS_PATH, "/projects", "Projects' list")
  assert.equal(CODE_PATH, "/code", "Code's list")
  assert.equal(HOME_PATH, "/", "and Home, where a hidden one lands")
})

test("the switch is off until a device turns it on", () => {
  assert.equal(hidesListScreens(undefined), false, "a device whose settings have not been read")
  assert.equal(hidesListScreens(null), false, "no row at all")
  assert.equal(hidesListScreens({}), false, "a row that never wrote it")
  assert.equal(hidesListScreens({ hideListScreens: false }), false, "a device that turned it off")
  assert.equal(hidesListScreens({ hideListScreens: true }), true, "a device that turned it on")
})

test("a list screen is one of the three addresses, exactly", () => {
  for (const path of [CHATS_PATH, PROJECTS_PATH, CODE_PATH])
    assert.equal(isListScreen(path), true, `${path} is a list screen`)
  for (const path of ["/projects/bot-1/p1", "/c/chat-1", "/code/new", "/", "/chats", undefined])
    assert.equal(isListScreen(path), false, `${String(path)} is a screen of its own, not a list's`)
})

test("a visit to a hidden list screen lands Home, and every other screen is untouched", () => {
  for (const path of [CHATS_PATH, PROJECTS_PATH, CODE_PATH])
    assert.equal(landingOf(path, true), HOME_PATH, `${path} lands Home while hidden`)
  assert.equal(landingOf("/projects/bot-1/p1", true), "/projects/bot-1/p1", "a project's screen stays")
  assert.equal(landingOf("/c/chat-1", true), "/c/chat-1", "a chat stays")
  assert.equal(landingOf(CHATS_PATH, false), CHATS_PATH, "and Chat answers while the switch is off")
  assert.equal(landingOf(CHATS_PATH, undefined), CHATS_PATH, "as it does before the device answers")
  assert.equal(landingOf(undefined, true), undefined, "nothing to name still names nothing")
})
