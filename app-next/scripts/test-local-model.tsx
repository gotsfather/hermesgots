/**
 * Settings › Dictation's Transcription model card: the recommended model, its downloaded state,
 * Download and Delete, and the sheet that picks another model.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { LocalModelSettings } from "@/components/local-model-settings"
import type { LocalModelId, LocalModelsState } from "@/lib/local-model"
import type { LocalModelBridge } from "@/lib/local-model-bridge"
import { click, find, leave, mount, until } from "./component-kit"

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

test("the model card shows the recommended model, downloads it and deletes it", async () => {
  const fake = fakeBridge(MISSING)
  await mount(<LocalModelSettings bridge={fake.bridge} />, async () => {
    await until(
      () => Boolean(document.body.textContent?.includes("Fluid Speech Pro")),
      "the model card draws once the phone answers",
    )
    assert.match(document.body.textContent ?? "", /Transcription model/)
    assert.match(document.body.textContent ?? "", /Not downloaded/)
    assert.equal(
      document.body.textContent?.includes("Recommended"),
      false,
      "the card does not draw the recommendation chip",
    )
    assert.match(document.body.textContent ?? "", /3\.7 GB/)
    await click(button("Download Fluid Speech Pro"))
    await until(
      () => fake.calls.includes("download:full"),
      "Download asks the phone to fetch the model",
    )
    await until(
      () => Boolean(button("Delete Fluid Speech Pro")),
      "the card shows the delete icon once the phone reports it downloaded",
    )
    assert.equal(
      document.body.textContent?.includes("Downloaded"),
      false,
      "the card has no redundant Downloaded label",
    )
    await click(button("Delete Fluid Speech Pro"))
    await until(() => fake.calls.includes("remove:full"), "Delete asks the phone to remove it")
    await until(
      () => Boolean(document.body.textContent?.includes("Not downloaded")),
      "the card returns to Not downloaded",
    )
    assert.match(document.body.textContent ?? "", /Not downloaded/)
  })
})

test("the model sheet lists both models and chooses the non-recommended one", async () => {
  const fake = fakeBridge({
    recommended: "lite",
    selected: "lite",
    models: [
      { id: "full", phase: "missing" },
      { id: "lite", phase: "ready" },
    ],
  })
  await mount(<LocalModelSettings bridge={fake.bridge} />, async () => {
    await until(
      () => Boolean(document.body.textContent?.includes("Fluid Speech Pro Lite")),
      "the phone's lite pick draws",
    )
    assert.equal(
      document.body.textContent?.includes("Recommended"),
      false,
      "the card leaves the recommendation to the picker",
    )
    await click(button("Choose model"))
    const sheet = find('[role="dialog"][aria-label="Transcription model"]')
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
    const full = [...sheet.querySelectorAll("button")].find((one) =>
      one.textContent?.includes("Fluid Speech Pro"),
    )
    assert.ok(full)
    await click(full)
    await until(() => fake.calls.includes("select:full"), "picking a model selects it on the phone")
    await leave()
    assert.equal(find('[role="dialog"][aria-label="Transcription model"]'), null, "the sheet closes")
    await until(
      () => Boolean(document.body.textContent?.includes("Full model for newer phones")),
      "the card draws the model that was chosen",
    )
  })
})

test("the model sheet marks the recommended model on a newer phone", async () => {
  const fake = fakeBridge(MISSING)
  await mount(<LocalModelSettings bridge={fake.bridge} />, async () => {
    await until(() => Boolean(document.body.textContent?.includes("Not downloaded")), "card draws")
    await click(button("Choose model"))
    const sheet = find('[role="dialog"][aria-label="Transcription model"]')
    assert.ok(sheet)
    await until(
      () => Boolean(sheet.textContent?.includes("3.7 GB · Recommended")),
      "the newer phone's recommended Full model is marked",
    )
    assert.match(sheet.textContent ?? "", /1\.9 GB · Lite model for older phones/)
  })
})

test("a downloading model shows its progress and offers no second download", async () => {
  const fake = fakeBridge({
    recommended: "full",
    selected: "full",
    models: [
      { id: "full", phase: "downloading", progress: 42 },
      { id: "lite", phase: "missing" },
    ],
  })
  await mount(<LocalModelSettings bridge={fake.bridge} />, async () => {
    await until(
      () => Boolean(document.body.textContent?.includes("Downloading 42%")),
      "progress lands",
    )
    const download = button("Download Fluid Speech Pro") as HTMLButtonElement | undefined
    assert.ok(download)
    assert.equal(download.disabled, true, "a download in progress is not started twice")
  })
})

test("the card's ids and the chosen model survive a re-read", async () => {
  const fake = fakeBridge(MISSING)
  await mount(<LocalModelSettings bridge={fake.bridge} />, async () => {
    await until(() => Boolean(document.body.textContent?.includes("Not downloaded")), "card draws")
    await click(button("Choose model"))
    const sheet = find('[role="dialog"][aria-label="Transcription model"]')
    assert.ok(sheet)
    const lite = [...sheet.querySelectorAll("button")].find((one) =>
      one.textContent?.includes("Lite"),
    )
    const id: LocalModelId = "lite"
    assert.ok(lite)
    await click(lite)
    await until(() => fake.state().selected === id, "the phone's pick moved to Lite")
  })
})
