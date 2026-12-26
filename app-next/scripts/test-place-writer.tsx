import assert from "node:assert/strict"
import test from "node:test"
import { useState } from "react"
import { BookOpenTextIcon } from "lucide-react"
import { usePlaceWriter } from "@/components/place-writer"
import { StartBox, StartSend } from "@/components/start-box"
import { click, find, mount, until } from "./component-kit"

test("place row keeps the full box's controls, opens the start page without sending, and returns with the draft", async () => {
  let sent = 0
  const width = window.innerWidth
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 })
  function Place() {
    const [text, setText] = useState("A saved draft")
    const [kind, setKind] = useState("learn")
    const writer = usePlaceWriter({ enabled: true, scope: "p1", title: "Canvas" })
    const shown = writer.present(
      <StartBox
        choices={[
          { id: "learn", label: "Learn", icon: BookOpenTextIcon },
          { id: "compare", label: "Compare", icon: BookOpenTextIcon },
        ]}
        value={kind}
        onChoice={setKind}
        text={text}
        onText={setText}
        placeholder="Make something…"
        onSend={() => {
          sent++
        }}
        after={(typed) => <StartSend label="Start research" typed={typed} />}
        launcher={writer.launcher}
      />,
      null,
    )
    return (
      <>
        {shown.dock}
        {shown.over}
      </>
    )
  }
  try {
    await mount(<Place />, async () => {
      assert.ok(find("[data-place-launcher]"))
      assert.equal(find("[data-start-row]"), null)
      // The row offers what the full box does: its own end button, and no + it doesn't have.
      assert.equal(find('[data-place-launcher] button[aria-label*="Add"]'), null)
      await click(find('[data-place-launcher] button[aria-label="Start research"]'))
      await until(
        () => Boolean(find('[role="dialog"][aria-label="Canvas composer"]')),
        "writer opens",
      )
      assert.ok(find("[data-start-row]"))
      assert.equal((find("textarea") as HTMLTextAreaElement).value, "A saved draft")
      assert.equal(sent, 0)
      await click(find('button[aria-label="Back to Canvas"]'))
      await until(() => Boolean(find("[data-place-launcher]")), "compact writer restored")
      assert.match(find("[data-place-launcher]")?.textContent ?? "", /A saved draft/)
      assert.equal(sent, 0)
    })
  } finally {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: width })
  }
})
