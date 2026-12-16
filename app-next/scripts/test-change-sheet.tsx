/**
 * A changed file's sheet: its edits apart, one at a time or all together, and Previous and Next
 * stepping through the other changed files.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { useState } from "react"

import { editDiffOf } from "@/chat-next/steps"
import { changesOf } from "@/lib/session-work"
import { ChangeSheet } from "@/components/change-sheet"
import { click, find, mount, settle } from "./component-kit"

const patch = (path: string, from: string, to: string, at = 1) => ({
  name: "patch",
  arguments: JSON.stringify({ path, old_string: from, new_string: to }),
  result: JSON.stringify({
    success: true,
    diff: `--- a\n+++ b\n@@ -${at} +${at} @@\n-${from}\n+${to}`,
  }),
})

const turns = [
  {
    parts: [
      {
        kind: "tools",
        calls: [
          patch("src/app/drawer.tsx", "width: 280", "width: 320"),
          {
            name: "write_file",
            arguments: JSON.stringify({ path: "src/app/notes.md", content: "One\nTwo" }),
          },
          patch("src/app/drawer.tsx", "open", "shut", 40),
        ],
      },
    ],
  },
]

const button = (words: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === words) ?? null

function Sheet() {
  const changes = changesOf(turns)
  const [path, setPath] = useState(changes[0].path)
  return <ChangeSheet changes={changes} path={path} onPath={setPath} onClose={() => undefined} />
}

test("a changed file's sheet lists its edits apart and steps to the next file", async () => {
  await mount(<Sheet />, async () => {
    await settle()
    const sheet = () => find('[role="dialog"]')?.textContent ?? document.body.textContent ?? ""
    assert.match(sheet(), /drawer\.tsx/)
    assert.match(sheet(), /src\/app · 2 edits/)
    assert.ok(find('section[aria-label="Edit 1"]') && find('section[aria-label="Edit 2"]'))
    assert.match(find('section[aria-label="Edit 1"]')?.textContent ?? "", /width: 320/)
    assert.match(
      find('section[aria-label="Edit 2"]')?.textContent ?? "",
      /40.*open.*40.*shut/s,
      "each line carries its own number in the file",
    )

    await click(find('[role="tab"]:nth-child(3)'))
    assert.equal(find('section[aria-label="Edit 1"]'), null, "one edit at a time when picked")
    assert.match(find('section[aria-label="Edit 2"]')?.textContent ?? "", /shut/)

    await click(button("Next file"))
    assert.match(sheet(), /notes\.md/)
    assert.match(sheet(), /src\/app · 1 edit/)
    assert.equal(find('[role="tab"]'), null, "no picks for a single edit")
    assert.match(find('section[aria-label="Edit 1"]')?.textContent ?? "", /Two/)
  })
})

test("a write that failed shows no diff, since the file never changed", () => {
  const failed = {
    name: "write_file",
    arguments: JSON.stringify({ path: "src/a.ts", content: "one\ntwo" }),
    result: JSON.stringify({ success: false, error: "permission denied" }),
  }
  assert.deepEqual(editDiffOf(failed), [])
  assert.deepEqual(changesOf([{ parts: [{ kind: "tools", calls: [failed] }] }]), [])
})
