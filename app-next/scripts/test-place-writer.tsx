import assert from "node:assert/strict"
import test from "node:test"
import { useState } from "react"
import { BookOpenTextIcon } from "lucide-react"
import { usePlaceWriter } from "@/components/place-writer"
import { StartBox, StartSend } from "@/components/start-box"
import { click, find, mount, until } from "./component-kit"

test("place launcher hides context, opens existing draft without sending, and returns with it", async () => {
  let sent = 0
  const width = window.innerWidth
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 })
  function Place() {
    const [text, setText] = useState("A saved draft")
    const [kind, setKind] = useState("learn")
    const writer = usePlaceWriter({
      enabled: true,
      scope: "p1",
      title: "Canvas",
      text,
      placeholder: "Make something…",
    })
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
        after={(typed) => <StartSend typed={typed} />}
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
      await click(find('button[aria-label="Review and send"]'))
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
