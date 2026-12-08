/**
 * A file's words drawn as a document: the markdown renderer the thread draws a reply with, at the
 * reply's own type, in the column the app reads prose in. The Previewer's note and a bot's own file
 * draw through it, so this is the one place a note's look is decided.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { Note } from "@/components/chat/note"
import { COLUMN, REPLY_TEXT } from "@/lib/layout"

import { mountMarkdown } from "./component-kit.tsx"

const WORDS = "# Cleanup report\n\n- freed 2 GB\n- nothing lost\n"

test("a note is drawn as the markdown it is", async () => {
  await mountMarkdown(<Note text={WORDS} />, async () => {
    const note = document.querySelector<HTMLElement>('[data-slot="note"]')
    assert.ok(note, "the note is one body")
    assert.equal(note.querySelector("h1")?.textContent, "Cleanup report", "a heading is a heading")
    assert.deepEqual(
      [...note.querySelectorAll("li")].map((item) => item.textContent),
      ["freed 2 GB", "nothing lost"],
      "and a list is a list",
    )
  })
})

test("a note stands at the reply's type, in the reading column", async () => {
  await mountMarkdown(<Note text={WORDS} />, async () => {
    const note = document.querySelector<HTMLElement>('[data-slot="note"]')!
    for (const one of [...COLUMN.split(" "), ...REPLY_TEXT.split(" ")])
      assert.equal(note.classList.contains(one), true, `the note carries ${one}`)
  })
})

test("a note with nothing in it draws nothing rather than a heading of its own", async () => {
  await mountMarkdown(<Note text="" />, async () => {
    const note = document.querySelector<HTMLElement>('[data-slot="note"]')!
    assert.equal(note.querySelector("h1, p, li"), null, "no element of its own")
    assert.equal(note.textContent, "", "and no words")
  })
})
