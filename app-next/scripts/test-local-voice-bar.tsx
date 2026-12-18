/**
 * The composer's local take panel: the Dune animation's transcript carries the streamed words, and
 * Cancel, Stop and Send keep the voice bar's 44 px controls and Escape rule while a local take runs.
 */
import assert from "node:assert/strict"
import test, { afterEach } from "node:test"
import { act, useState } from "react"

import { LocalVoiceBar } from "@/components/local-voice-bar"
import { click, find, mount, settle } from "./component-kit"

const realGetContext = window.HTMLCanvasElement.prototype.getContext
afterEach(() => {
  window.HTMLCanvasElement.prototype.getContext = realGetContext
})

/** No canvas in jsdom: the panel still draws its transcript and controls, which is what this pins. */
function withoutCanvas() {
  Object.defineProperty(window.HTMLCanvasElement.prototype, "getContext", {
    configurable: true,
    writable: true,
    value: () => null,
  })
}

function panel() {
  return find('[data-slot="local-dictation"]')
}

function control(label: string) {
  return panel()?.querySelector(`[aria-label="${label}"]`) ?? null
}

test("a local take's words stream into the Dune transcript with its controls", async () => {
  withoutCanvas()
  let add: (() => void) | undefined
  const calls: string[] = []
  function Harness() {
    const [words, setWords] = useState<string[]>(["Pack", "the"])
    add = () => setWords((one) => [...one, "tent"])
    return (
      <LocalVoiceBar
        state="listening"
        words={words}
        levels={[0.2, 0.4]}
        onCancel={() => calls.push("cancel")}
        onStop={() => calls.push("stop")}
        onSend={() => calls.push("send")}
      />
    )
  }
  await mount(<Harness />, async () => {
    const box = panel()
    assert.ok(box, "the local dictation panel stands in the composer")
    if (!box) return
    assert.equal(box.getAttribute("role"), "group")
    assert.equal(box.getAttribute("aria-label"), "Talking to the bot")
    assert.match(box.textContent ?? "", /Pack\s+the/, "the streamed words are in the transcript")
    assert.ok(control("Cancel") && control("Stop") && control("Send"), "the three controls draw")
    await act(async () => add?.())
    await settle()
    assert.match(panel()?.textContent ?? "", /Pack\s+the\s+tent/, "a new word joins the transcript")
    await click(control("Stop"))
    await click(control("Send"))
    await click(control("Cancel"))
    assert.deepEqual(calls, ["stop", "send", "cancel"])
  })
})

test("while the phone writes the words down Stop and Send wait, and Escape cancels", async () => {
  withoutCanvas()
  let cancelled = 0
  await mount(
    <LocalVoiceBar
      state="hearing"
      words={["hello"]}
      onCancel={() => (cancelled += 1)}
      onStop={() => undefined}
      onSend={() => undefined}
    />,
    async () => {
      assert.equal(control("Stop")?.hasAttribute("disabled"), true)
      assert.equal(control("Send")?.hasAttribute("disabled"), true)
      assert.equal(control("Cancel")?.hasAttribute("disabled"), false)
      await act(async () => {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))
      })
      assert.equal(cancelled, 1, "Escape cancels the local take")
    },
  )
})
