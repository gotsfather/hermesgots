/**
 * Settings › Dictation's Model row: the model name and chevron above the footer when Local
 * Transcription is on, the sheet that picks and manages models, and its copy on newer and older
 * phones.
 */
import assert from "node:assert/strict"
import test, { afterEach } from "node:test"

import { BubbleSettings } from "@/components/bubble-settings"
import type { BubbleBridge } from "@/lib/bubble-bridge"
import type { BubbleState } from "@/lib/bubble-setup"
import type { LocalModelBridge } from "@/lib/local-model-bridge"
import type { LocalModelsState } from "@/lib/local-model"
import { db } from "@/lib/db"
import { click, find, leave, mount, settle, until } from "./component-kit"

afterEach(async () => {
  await db.profiles.clear()
  await db.settings.clear()
})

const ON: BubbleState = {
  enabled: true,
  localTranscription: true,
  microphone: true,
  overlay: true,
  accessibility: true,
}

function fakeBubble(initial: BubbleState = ON) {
  const state = { ...initial }
  const bridge: BubbleBridge = {
    available: () => true,
    state: async () => ({ ...state }),
    setLocalTranscription: async (on: boolean) => {
      state.localTranscription = on
    },
    requestMicrophone: async () => state.microphone,
    enable: async () => {
      state.enabled = true
      return { started: true }
    },
    disable: async () => {
      state.enabled = false
    },
    openOverlay: async () => undefined,
    openAccessibility: async () => undefined,
    setBot: async () => undefined,
    onReturn: () => () => undefined,
  }
  return bridge
}

function fakeBridge(initial: LocalModelsState) {
  let state: LocalModelsState = structuredClone(initial)
  const calls: string[] = []
  const bridge: LocalModelBridge = {
    available: () => true,
    state: async () => structuredClone(state),
    download: async (id) => {
      calls.push(`download:${id}`)
      state = {
        ...state,
        models: state.models.map((one) => (one.id === id ? { id, phase: "ready" } : one)),
      }
    },
    remove: async (id) => {
      calls.push(`remove:${id}`)
      state = {
        ...state,
        models: state.models.map((one) => (one.id === id ? { id, phase: "missing" } : one)),
      }
    },
    select: async (id) => {
      calls.push(`select:${id}`)
      state = { ...state, selected: id }
    },
  }
  return { bridge, calls, state: () => state }
}

const MISSING: LocalModelsState = {
  recommended: "full",
  selected: "full",
  models: [
    { id: "full", phase: "missing" },
    { id: "lite", phase: "missing" },
  ],
}

const button = (label: string) =>
  [...document.querySelectorAll("button")].find(
    (one) => one.getAttribute("aria-label") === label || one.textContent?.trim() === label,
  )

const row = () => document.querySelector('button[aria-label^="Model,"]')

test("the Model row opens the picker, downloads and shows the delete icon", async () => {
  const models = fakeBridge(MISSING)
  await mount(<BubbleSettings bridge={fakeBubble()} modelBridge={models.bridge} />, async () => {
    await until(() => Boolean(row()), "the Model row draws once the phone answers")
    const words = document.body.textContent ?? ""
    assert.match(words, /Model/)
    assert.match(words, /Local model for transcription/)
    assert.match(words, /Fluid Speech Pro/)
    assert.equal(words.includes("Bot"), false, "the Bot row is removed when local transcription is on")
    assert.equal(
      words.includes("Recommended"),
      false,
      "the card leaves the recommendation to the picker",
    )
    assert.equal(words.includes("Downloaded"), false, "the row has no Downloaded label")
    assert.equal(words.includes("Not downloaded"), false, "the row has no not-downloaded label")
    assert.equal(words.includes("3.7 GB"), false, "the row leaves the size to the picker")
    await click(row())
    const sheet = find('[role="dialog"][aria-label="Model"]')
    assert.ok(sheet, "tapping the row opens the model picker")
    const download = button("Download Fluid Speech Pro")
    assert.ok(download)
    assert.equal(download.textContent?.trim(), "", "Download is an icon only")
    await click(download)
    await until(
      () => models.calls.includes("download:full"),
      "Download asks the phone to fetch the model",
    )
    await until(
      () => Boolean(button("Delete Fluid Speech Pro")),
      "the downloaded model shows the delete icon",
    )
    assert.equal(
      sheet.textContent?.includes("Downloaded"),
      false,
      "the picker has no Downloaded label",
    )
    await click(button("Delete Fluid Speech Pro"))
    await until(() => models.calls.includes("remove:full"), "Delete asks the phone to remove the model")
    await until(
      () => Boolean(button("Download Fluid Speech Pro")),
      "a removed model offers Download again",
    )
  })
})

test("the model sheet lists both models and chooses the non-recommended one", async () => {
  const models = fakeBridge({
    recommended: "lite",
    selected: "lite",
    models: [
      { id: "full", phase: "missing" },
      { id: "lite", phase: "ready" },
    ],
  })
  await mount(<BubbleSettings bridge={fakeBubble()} modelBridge={models.bridge} />, async () => {
    await until(
      () => Boolean(row()?.textContent?.includes("Fluid Speech Pro Lite")),
      "the row draws the phone's lite pick",
    )
    assert.equal(
      document.body.textContent?.includes("Recommended"),
      false,
      "the card leaves the recommendation to the picker",
    )
    await click(row())
    const sheet = find('[role="dialog"][aria-label="Model"]')
    assert.ok(sheet, "the model sheet opens")
    await until(
      () => Boolean(sheet.textContent?.includes("Fluid Speech Pro Lite")),
      "the sheet lists both models",
    )
    assert.match(sheet.textContent ?? "", /1\.9 GB · Recommended/)
    assert.match(sheet.textContent ?? "", /3\.7 GB · Pro model for newer phones/)
    assert.equal(
      sheet.textContent?.includes("This phone only"),
      false,
      "the sheet carries no extra explanatory line",
    )
    assert.equal(sheet.textContent?.includes("Recommended for this phone"), false)
    await click(button("Choose Fluid Speech Pro"))
    await until(() => models.calls.includes("select:full"), "picking a model selects it on the phone")
    await leave()
    assert.equal(find('[role="dialog"][aria-label="Model"]'), null, "the sheet closes")
    await settle()
    await until(
      () => Boolean(row()?.textContent?.includes("Fluid Speech Pro")),
      "the row draws the model that was chosen",
    )
  })
})

test("the model sheet marks the recommended model on a newer phone", async () => {
  const models = fakeBridge(MISSING)
  await mount(<BubbleSettings bridge={fakeBubble()} modelBridge={models.bridge} />, async () => {
    await until(() => Boolean(row()), "the row draws")
    await click(row())
    const sheet = find('[role="dialog"][aria-label="Model"]')
    assert.ok(sheet)
    await until(
      () => Boolean(sheet.textContent?.includes("3.7 GB · Recommended")),
      "the newer phone's recommended Full model is marked",
    )
    assert.match(sheet.textContent ?? "", /1\.9 GB · Lite model for older phones/)
  })
})

test("a downloading model shows its progress and offers no second download", async () => {
  const models = fakeBridge({
    recommended: "full",
    selected: "full",
    models: [
      { id: "full", phase: "downloading", progress: 42 },
      { id: "lite", phase: "missing" },
    ],
  })
  await mount(<BubbleSettings bridge={fakeBubble()} modelBridge={models.bridge} />, async () => {
    await until(() => Boolean(row()), "the row draws")
    await click(row())
    const sheet = find('[role="dialog"][aria-label="Model"]')
    assert.ok(sheet)
    await until(() => Boolean(sheet.textContent?.includes("42%")), "progress lands")
    assert.equal(button("Download Fluid Speech Pro"), undefined, "no second Download while fetching")
  })
})
