/**
 * A changed file's viewer: its edits together in one diff card, stepped through the other changed
 * files, as a sheet on a phone and embedded in the work pane on a wider screen.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { useState } from "react"

import { editDiffOf } from "@/chat-next/steps"
import { changesOf } from "@/lib/session-work"
import { ChangeSheet } from "@/components/change-sheet"
import { DeviceProvider } from "@/components/responsive"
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

function Sheet({ embedded }: { embedded?: boolean }) {
  const changes = changesOf(turns)
  const [path, setPath] = useState(changes[0].path)
  return (
    <DeviceProvider device={embedded ? "desktop" : "phone"}>
      <ChangeSheet
        changes={changes}
        path={path}
        onPath={setPath}
        onClose={() => undefined}
        embedded={embedded}
      />
    </DeviceProvider>
  )
}

test("a changed file's sheet shows all its edits together and steps to the next file", async () => {
  await mount(<Sheet />, async () => {
    await settle()
    const dialog = find('[role="dialog"]')
    assert.ok(dialog, "the phone sheet is drawn")
    const sheet = () => dialog?.textContent ?? document.body.textContent ?? ""
    assert.match(sheet(), /drawer\.tsx/)
    assert.match(sheet(), /src\/app/)
    assert.match(sheet(), /\+2/)
    assert.match(sheet(), /−2/)
    assert.match(sheet(), /2 edits/)
    assert.equal(find('[role="tab"]'), null, "no per-edit picker is drawn")
    assert.doesNotMatch(sheet(), /Edit 1|Edit 2/, "the edits are not split into cards")
    const body = find('[role="group"][aria-label="Changes"]')?.textContent ?? ""
    assert.match(body, /width: 320/)
    assert.match(body, /40.*open.*40.*shut/s, "each line carries its own number in the file")

    await click(find('button[aria-label="Next file"]'))
    assert.match(sheet(), /notes\.md/)
    assert.match(sheet(), /src\/app/)
    assert.match(sheet(), /1 edit/)
    assert.equal(find('[role="tab"]'), null, "no picks for a single edit either")
    assert.match(find('[role="group"][aria-label="Changes"]')?.textContent ?? "", /Two/)
  })
})

test("an embedded viewer fills its pane and keeps Close", async () => {
  await mount(<Sheet embedded />, async () => {
    await settle()
    const dialog = find('[role="dialog"]')
    assert.equal(dialog?.tagName, "SECTION", "the embedded frame is a pane section")
    assert.match(dialog?.getAttribute("class") ?? "", /\bw-full\b/)
    assert.ok(find('button[aria-label="Close"]'), "the wide pane keeps Close")
    await click(find('button[aria-label="Next file"]'))
    assert.match(dialog?.textContent ?? "", /notes\.md/)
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
