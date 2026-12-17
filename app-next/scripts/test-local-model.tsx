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

function fakeBridge(initial: LocalModelsState, available = true) {
  let state: LocalModelsState = structuredClone(initial)
  const calls: string[] = []
  const bridge: LocalModelBridge = {
    available: () => available,
    state: async () => (available ? structuredClone(state) : undefined),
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
    setCleanup: async (mode) => {
      calls.push(`cleanup:${mode}`)
      state = { ...state, cleanup: mode }
    },
  }
  return { bridge, calls, state: () => state }
}

const MISSING: LocalModelsState = {
  recommended: "full",
  selected: null,
  models: [
    { id: "full", phase: "missing" },
    { id: "lite", phase: "missing" },
    { id: "smart", phase: "missing" },
  ],
  cleanup: "normal",
}

const button = (label: string) =>
  [...document.querySelectorAll("button")].find(
    (one) => one.getAttribute("aria-label") === label || one.textContent?.trim() === label,
  )

const row = () => document.querySelector('button[aria-label^="Model,"]')

test("no model is chosen until one is downloaded and chosen", async () => {
  const models = fakeBridge(MISSING)
  await mount(<BubbleSettings bridge={fakeBubble()} modelBridge={models.bridge} />, async () => {
    await until(() => Boolean(row()), "the Model row draws once the phone answers")
    const words = document.body.textContent ?? ""
    assert.match(words, /Model/)
    assert.match(words, /Local model for transcription/)
    assert.match(words, /Not selected/, "a phone with no model chosen says so")
    assert.equal(
      row()?.textContent?.includes("Fluid Speech Pro"),
      false,
      "the card never names an undownloaded model",
    )
    assert.equal(
      words.includes("Bot"),
      false,
      "the Bot row is removed when local transcription is on",
    )
    assert.equal(
      words.includes("Recommended"),
      false,
      "the card leaves the recommendation to the picker",
    )
    assert.equal(words.includes("Downloaded"), false, "the row has no Downloaded label")
    assert.equal(words.includes("Not downloaded"), false, "the row has no not-downloaded label")
    assert.equal(words.includes("1.2 GB"), false, "the row leaves the size to the picker")
    await click(row())
    const sheet = find('[role="dialog"][aria-label="Model"]')
    assert.ok(sheet, "tapping the row opens the model picker")
    assert.equal(
      button("Choose Fluid Speech Pro")?.querySelector('[aria-label="Chosen"]'),
      null,
      "an undownloaded model is not marked chosen",
    )
    assert.ok(button("Choose Normal")?.querySelector('[aria-label="Chosen"]'), "Normal cleanup is chosen by default")
    const choose = button("Choose Fluid Speech Pro") as HTMLButtonElement | undefined
    assert.ok(choose, "the model row is on the sheet")
    assert.equal(choose.disabled, true, "an undownloaded model cannot be chosen")
    await click(choose)
    assert.equal(
      models.calls.includes("select:full"),
      false,
      "pressing an undownloaded model does not select it",
    )
    assert.ok(find('[role="dialog"][aria-label="Model"]'), "the sheet stays open")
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
    await until(
      () =>
        (button("Choose Fluid Speech Pro") as HTMLButtonElement | undefined)?.disabled === false,
      "a downloaded model can then be chosen",
    )
    const readyChoose = button("Choose Fluid Speech Pro")
    assert.ok(readyChoose, "the downloaded model's row is on the sheet")
    await click(readyChoose)
    await until(
      () => models.calls.includes("select:full"),
      "choosing the downloaded model selects it",
    )
    await leave()
    assert.equal(find('[role="dialog"][aria-label="Model"]'), null, "the sheet closes")
    await settle()
    await until(
      () => Boolean(row()?.textContent?.includes("Fluid Speech Pro")),
      "the row draws the model that was chosen",
    )
    await click(row())
    await click(button("Delete Fluid Speech Pro"))
    await until(
      () => models.calls.includes("remove:full"),
      "Delete asks the phone to remove the model",
    )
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
      { id: "full", phase: "ready" },
      { id: "lite", phase: "ready" },
      { id: "smart", phase: "missing" },
    ],
    cleanup: "normal",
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
    assert.match(sheet.textContent ?? "", /0\.7 GB · Recommended/)
    assert.match(sheet.textContent ?? "", /1\.2 GB · Pro model for newer phones/)
    assert.equal(
      sheet.textContent?.includes("This phone only"),
      false,
      "the sheet carries no extra explanatory line",
    )
    assert.equal(sheet.textContent?.includes("Recommended for this phone"), false)
    await click(button("Choose Fluid Speech Pro"))
    await until(
      () => models.calls.includes("select:full"),
      "picking a model selects it on the phone",
    )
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
      () => Boolean(sheet.textContent?.includes("1.2 GB · Recommended")),
      "the newer phone's recommended Full model is marked",
    )
    assert.match(sheet.textContent ?? "", /0\.7 GB · Lite model for older phones/)
  })
})

test("a downloading model shows its progress and offers no second download", async () => {
  const models = fakeBridge({
    recommended: "full",
    selected: null,
    models: [
      { id: "full", phase: "downloading", progress: 42 },
      { id: "lite", phase: "missing" },
      { id: "smart", phase: "missing" },
    ],
    cleanup: "normal",
  })
  await mount(<BubbleSettings bridge={fakeBubble()} modelBridge={models.bridge} />, async () => {
    await until(() => Boolean(row()), "the row draws")
    assert.match(row()?.textContent ?? "", /Not selected/)
    await click(row())
    const sheet = find('[role="dialog"][aria-label="Model"]')
    assert.ok(sheet, "the model sheet opens")
    await until(() => Boolean(sheet.textContent?.includes("42%")), "progress lands")
    assert.equal(
      button("Download Fluid Speech Pro"),
      undefined,
      "no second Download while fetching",
    )
    const choose = button("Choose Fluid Speech Pro") as HTMLButtonElement | undefined
    assert.ok(choose, "the downloading row is on the sheet")
    assert.equal(choose!.disabled, true, "a downloading model cannot be chosen")
  })
})

test("a download whose first state answer still says missing keeps showing progress", async () => {
  let state: LocalModelsState = structuredClone(MISSING)
  let reads = 0
  const bridge: LocalModelBridge = {
    available: () => true,
    state: async () => {
      reads += 1
      if (reads >= 3) {
        state = {
          ...state,
          models: state.models.map((one) =>
            one.id === "full" ? { id: "full", phase: "ready" } : one,
          ),
        }
      }
      return structuredClone(state)
    },
    download: async () => undefined,
    remove: async () => undefined,
    select: async () => undefined,
    setCleanup: async () => undefined,
  }
  await mount(<BubbleSettings bridge={fakeBubble()} modelBridge={bridge} />, async () => {
    await until(() => Boolean(row()), "the Model row draws")
    await click(row())
    const sheet = find('[role="dialog"][aria-label="Model"]')
    assert.ok(sheet, "the model sheet opens")
    await click(button("Download Fluid Speech Pro"))
    await until(
      () => Boolean(sheet.textContent?.includes("0%")),
      "the row stays downloading before the phone reports progress",
    )
    await until(
      () => Boolean(button("Delete Fluid Speech Pro")),
      "the poll picks up the finished download",
    )
  })
})

test("a phone that cannot answer the model plugin shows no chosen model and no dead actions", async () => {
  const models = fakeBridge(MISSING, false)
  await mount(<BubbleSettings bridge={fakeBubble()} modelBridge={models.bridge} />, async () => {
    await until(() => Boolean(row()), "the Model row still draws")
    assert.match(row()?.textContent ?? "", /Not selected/)
    await click(row())
    const sheet = find('[role="dialog"][aria-label="Model"]')
    assert.ok(sheet, "the model sheet opens")
    assert.equal(
      button("Choose Fluid Speech Pro")?.querySelector('[aria-label="Chosen"]'),
      null,
      "nothing is shown as chosen",
    )
    const download = button("Download Fluid Speech Pro") as HTMLButtonElement | undefined
    assert.ok(download, "the missing model offers Download")
    assert.equal(
      download.disabled,
      true,
      "Download is not offered when the phone can't manage models",
    )
  })
})

test("a chosen model that is no longer downloaded is not shown as chosen", async () => {
  const models = fakeBridge({
    recommended: "full",
    selected: "full",
    models: [
      { id: "full", phase: "missing" },
      { id: "lite", phase: "missing" },
      { id: "smart", phase: "missing" },
    ],
    cleanup: "normal",
  })
  await mount(<BubbleSettings bridge={fakeBubble()} modelBridge={models.bridge} />, async () => {
    await until(() => Boolean(row()), "the row draws")
    assert.match(row()?.textContent ?? "", /Not selected/)
    await click(row())
    const sheet = find('[role="dialog"][aria-label="Model"]')
    assert.ok(sheet, "the model sheet opens")
    assert.equal(
      button("Choose Fluid Speech Pro")?.querySelector('[aria-label="Chosen"]'),
      null,
      "no tick on an undownloaded row",
    )
    assert.ok(button("Download Fluid Speech Pro"), "the undownloaded model offers Download")
  })
})
test("Cleanup offers Normal and Smart, and Smart needs its model downloaded first", async () => {
  const models = fakeBridge(MISSING)
  await mount(<BubbleSettings bridge={fakeBubble()} modelBridge={models.bridge} />, async () => {
    await until(() => Boolean(row()), "the row draws")
    const cleanupRow = () => document.querySelector('button[aria-label^="Cleanup,"]')
    await until(() => Boolean(cleanupRow()), "the Cleanup row draws with local transcription on")
    assert.match(cleanupRow()?.textContent ?? "", /Normal/)
    await click(cleanupRow())
    const sheet = find('[role="dialog"][aria-label="Model"]')
    assert.ok(sheet, "the sheet opens")
    await until(() => Boolean(sheet.textContent?.includes("Cleanup")), "the Cleanup section is drawn")
    const smart = button("Choose Smart") as HTMLButtonElement | undefined
    assert.ok(smart, "Smart is listed")
    assert.equal(smart!.disabled, true, "Smart cannot be chosen before its model is downloaded")
    await click(button("Download Smart"))
    await until(() => models.calls.includes("download:smart"), "Download fetches the Smart model")
    await until(
      () => (button("Choose Smart") as HTMLButtonElement | undefined)?.disabled === false,
      "the downloaded Smart model can be chosen",
    )
    await click(button("Choose Smart"))
    await until(() => models.calls.includes("cleanup:smart"), "choosing Smart sets the cleanup mode")
    await leave()
    await settle()
    await until(
      () => Boolean(cleanupRow()?.textContent?.includes("Smart")),
      "the Cleanup row reads Smart",
    )
    await click(cleanupRow())
    await click(button("Choose Normal"))
    await until(() => models.calls.includes("cleanup:normal"), "choosing Normal turns cleanup off")
    await click(button("Delete Smart"))
    await until(() => models.calls.includes("remove:smart"), "Delete removes the Smart model")
  })
})
