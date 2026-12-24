/**
 * The Mac app's Hold to dictate card: the Key sheet records whatever keys are held and saves them
 * when the last one is let go, refuses a shortcut that would type, and pauses the saved one while it
 * listens; the overlay looks are pictures, pressed in place.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { act } from "react"

import { HoldCard, HoldKeyRecorder } from "@/components/hold-card"
import { HoldSettingsCard } from "@/components/hold-settings"
import type { HoldBridge, HoldPermissions } from "@/lib/desktop-dictation"
import type { LocalModelBridge } from "@/lib/local-model-bridge"
import { click, find, mount, settle, until } from "./component-kit"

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

test("Local Transcription off: the Bot row stands where Model and Cleanup were", async () => {
  const switched: boolean[] = []
  let pickedBot = 0
  const card = (localTranscription: boolean, problem?: string) => (
    <HoldCard
      settings={{ enabled: true, key: ["AltRight"], look: "dune" }}
      permissions={{ accessibility: true, inputMonitoring: true }}
      problem={problem}
      localTranscription={localTranscription}
      botName="Hermes"
      modelName="Apple Speech"
      smartCleanup
      onToggle={() => {}}
      onAllow={() => {}}
      onPickKey={() => {}}
      onLook={() => {}}
      onPickModel={() => {}}
      onPickCleanup={() => {}}
      onLocalTranscription={(on) => switched.push(on)}
      onPickBot={() => (pickedBot += 1)}
    />
  )
  await mount(card(true), async () => {
    assert.ok(find('[aria-label="Model, Apple Speech. Change model"]'))
    assert.ok(find('[aria-label^="Cleanup, "]'))
    assert.equal(find('[aria-label^="Bot, "]'), null)
    await click(find('[role="switch"][aria-label="Local Transcription"]'))
    assert.deepEqual(switched, [false])
  })
  await mount(card(false), async () => {
    assert.equal(find('[aria-label^="Model, "]'), null)
    assert.equal(find('[aria-label^="Cleanup, "]'), null)
    await click(find('[aria-label="Bot, Hermes. Change bot"]'))
    assert.equal(pickedBot, 1)
    // The rows that are not about who hears a take stay.
    assert.ok(find('[aria-label^="Key, "]'))
  })
  // A Mac that runs no model of its own: no switch, and a bot hears every take.
  await mount(card(true, "Local transcription isn’t available on this Mac."), async () => {
    assert.equal(find('[role="switch"][aria-label="Local Transcription"]'), null)
    assert.ok(find('[aria-label="Bot, Hermes. Change bot"]'))
    assert.ok(find('[role="switch"][aria-label="Hold to dictate"]'))
  })
})

test("Settings: Allow on Input Monitoring turns to Restart, and a grant clears the rows", async () => {
  let granted: HoldPermissions = { accessibility: false, inputMonitoring: false }
  const asked: string[] = []
  let restarts = 0
  const bridge: HoldBridge = {
    available: () => true,
    availability: async () => ({ available: true }),
    settings: async () => ({
      enabled: true,
      key: ["AltRight"],
      look: "dune",
      localTranscription: false,
    }),
    setSettings: async () => {},
    permissions: async () => granted,
    request: async (which) => void asked.push(which),
    recording: async () => {},
    restart: async () => void (restarts += 1),
  }
  const models: LocalModelBridge = {
    available: () => true,
    state: async () => undefined,
    download: async () => {},
    remove: async () => {},
    select: async () => {},
    setCleanup: async () => {},
    transcribe: async () => ({ text: "" }),
    clean: async (text) => ({ text }),
  }
  const button = (row: string) =>
    [...document.querySelectorAll("div")]
      .find((one) => one.firstElementChild?.nextElementSibling?.textContent === row)
      ?.querySelector("button") ?? null
  await mount(<HoldSettingsCard bridge={bridge} modelBridge={models} />, async () => {
    await until(() => Boolean(button("Hear the key in other apps")), "the rows show")
    await click(button("Paste where you type"))
    await click(button("Hear the key in other apps"))
    assert.deepEqual(asked, ["accessibility", "inputMonitoring"])
    // Accessibility is read live, so its row keeps Allow; only Input Monitoring waits for a launch.
    assert.equal(button("Paste where you type")?.textContent, "Allow")
    assert.equal(button("Hear the key in other apps")?.textContent, "Restart")
    await click(button("Hear the key in other apps"))
    assert.equal(restarts, 1)
    // Accessibility switched on in System Settings: the poll sees it with no focus or click.
    granted = { accessibility: true, inputMonitoring: true }
    await act(async () => new Promise((resolve) => setTimeout(resolve, 2300)))
    await settle()
    assert.equal(button("Paste where you type"), null)
    assert.equal(button("Hear the key in other apps"), null)
  })
})
