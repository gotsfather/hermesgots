/**
 * The Mac app's Hold to dictate card: the Key sheet records whatever keys are held and saves them
 * when the last one is let go, refuses a shortcut that would type, and pauses the saved one while it
 * listens; the overlay looks are pictures, pressed in place.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { act } from "react"

import { HoldCard, HoldKeyRecorder } from "@/components/hold-card"
import { click, find, mount, settle } from "./component-kit"

async function key(kind: "keydown" | "keyup", code: string) {
  await act(async () => {
    window.dispatchEvent(new window.KeyboardEvent(kind, { code, bubbles: true }))
  })
  await settle()
}

test("the Key sheet saves the keys held once the last is let go, and pauses the old one", async () => {
  const picked: string[][] = []
  const paused: boolean[] = []
  await mount(
    <HoldKeyRecorder
      chosen={["AltRight"]}
      onPick={(keys) => picked.push(keys)}
      onClose={() => {}}
      onRecording={(on) => paused.push(on)}
    />,
    async () => {
      assert.deepEqual(paused, [true], "the saved shortcut starts nothing while it listens")
      assert.match(find('[data-slot="hold-key-recorder"]')?.textContent ?? "", /Right ⌥/)
      await key("keydown", "ControlLeft")
      await key("keydown", "Space")
      assert.match(find('[data-slot="hold-key-recorder"]')?.textContent ?? "", /⌃\s*Space/)
      await key("keyup", "Space")
      assert.deepEqual(picked, [], "Control is still held")
      await key("keyup", "ControlLeft")
      assert.deepEqual(picked, [["ControlLeft", "Space"]])
    },
  )
  assert.deepEqual(paused, [true, false], "and listens again once the sheet is gone")
})

test("a shortcut that would type stays in the box with the reason", async () => {
  const picked: string[][] = []
  await mount(
    <HoldKeyRecorder
      chosen={["AltRight"]}
      onPick={(keys) => picked.push(keys)}
      onClose={() => {}}
    />,
    async () => {
      await key("keydown", "KeyD")
      await key("keyup", "KeyD")
      assert.deepEqual(picked, [])
      assert.match(find('[data-slot="hold-key-recorder"]')?.textContent ?? "", /Add a modifier/)
    },
  )
})

test("the overlay looks are two pictures side by side, and a press picks one", async () => {
  const looks: string[] = []
  await mount(
    <HoldCard
      settings={{ enabled: true, key: ["AltRight"], look: "dune" }}
      permissions={{ accessibility: true, inputMonitoring: true }}
      onToggle={() => {}}
      onAllow={() => {}}
      onPickKey={() => {}}
      onLook={(look) => looks.push(look)}
      onPickModel={() => {}}
      onPickCleanup={() => {}}
    />,
    async () => {
      const group = find('[role="group"][aria-label="Overlay"]')
      const cards = [...(group?.querySelectorAll("button[aria-pressed]") ?? [])]
      assert.deepEqual(
        cards.map((card) => [card.textContent, card.getAttribute("aria-pressed")]),
        [
          ["Dune", "true"],
          ["Compact", "false"],
        ],
      )
      await click(cards[1])
      assert.deepEqual(looks, ["compact"])
      // The line on when it works is under the card, not in it.
      const note = [...document.querySelectorAll("p")].find((p) =>
        p.textContent?.startsWith("Works while Gots is open"),
      )
      assert.ok(note && !note.closest(".rounded-3xl"))
    },
  )
})
