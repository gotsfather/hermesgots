import assert from "node:assert/strict"
import test, { afterEach } from "node:test"
import { act } from "react"
import { BubbleSettings } from "@/components/bubble-settings"
import { HoldSettingsCard } from "@/components/hold-settings"
import type { BubbleBridge } from "@/lib/bubble-bridge"
import type { BubbleState } from "@/lib/bubble-setup"
import type { HoldBridge, HoldSettings } from "@/lib/desktop-dictation"
import type { LocalModelBridge } from "@/lib/local-model-bridge"
import type { LocalModelsState } from "@/lib/local-model"
import { db } from "@/lib/db"
import { readAIDictationSetup } from "@/lib/ai-dictation-setup"
import { click, find, mount, until } from "./component-kit"

const realFetch = globalThis.fetch
const realAudio = globalThis.AudioContext
const realMedia = Object.getOwnPropertyDescriptor(navigator, "mediaDevices")
const realRecorder = globalThis.MediaRecorder
afterEach(async () => {
  globalThis.fetch = realFetch
  globalThis.AudioContext = realAudio
  globalThis.MediaRecorder = realRecorder
  if (realMedia) Object.defineProperty(navigator, "mediaDevices", realMedia)
  else delete (navigator as { mediaDevices?: unknown }).mediaDevices
  await db.settings.clear()
  await db.profiles.clear()
})
const button = (text: string) =>
  [...document.querySelectorAll("button")].find(
    (b) => b.textContent?.trim() === text || b.getAttribute("aria-label") === text,
  ) ?? null
const toggle = () => find('[role="switch"][aria-label="AI Dictation"]')
function nativeModel(ready = false, failFirst = false) {
  let state: LocalModelsState = {
    recommended: "lite",
    selected: ready ? "lite" : null,
    cleanup: "normal",
    models: [
      { id: "full", phase: "missing" },
      { id: "lite", phase: ready ? "ready" : "missing" },
      { id: "smart", phase: "missing" },
    ],
  }
  const calls: string[] = []
  const bridge: LocalModelBridge = {
    available: () => true,
    state: async () => structuredClone(state),
    download: async (id) => {
      calls.push(`download:${id}`)
      if (failFirst) {
        failFirst = false
        state = {
          ...state,
          models: state.models.map((m) => (m.id === id ? { id, phase: "error" } : m)),
        }
        throw new Error("Couldn’t download the model.")
      }
      state = {
        ...state,
        models: state.models.map((m) => (m.id === id ? { id, phase: "ready" } : m)),
      }
    },
    select: async (id) => {
      calls.push(`select:${id}`)
      if (id !== "smart") state = { ...state, selected: id }
    },
    remove: async () => {},
    setCleanup: async (cleanup) => {
      state = { ...state, cleanup }
    },
    transcribe: async (wav) => {
      assert.equal(Buffer.from(wav, "base64").subarray(0, 4).toString(), "RIFF")
      calls.push("transcribe")
      return { text: "Device words only." }
    },
    clean: async (text) => ({ text }),
  }
  return { bridge, calls }
}
function nativeBubble() {
  const state: BubbleState = {
    enabled: false,
    running: false,
    localTranscription: false,
    microphone: true,
    overlay: true,
    accessibility: true,
    battery: true,
  }
  const calls: boolean[] = []
  const bridge: BubbleBridge = {
    available: () => true,
    state: async () => ({ ...state }),
    setLocalTranscription: async (on) => {
      calls.push(on)
      state.localTranscription = on
    },
    requestMicrophone: async () => true,
    enable: async () => ({ started: true }),
    disable: async () => {},
    openOverlay: async () => undefined,
    openAccessibility: async () => undefined,
    openBattery: async () => undefined,
    setBot: async () => {},
    onReturn: () => () => {},
  }
  return { bridge, calls, state }
}
function fakeAudio() {
  let processor: { onaudioprocess: ((event: unknown) => void) | null } | undefined
  let tracks = 0
  class FakeAudio {
    sampleRate = 16000
    destination = {}
    async resume() {}
    createMediaStreamSource() {
      return { connect() {}, disconnect() {} }
    }
    createScriptProcessor() {
      processor = { onaudioprocess: null }
      return Object.assign(processor, { connect() {}, disconnect() {} })
    }
    async close() {}
  }
  class FakeRecorder {
    static isTypeSupported = () => true
    state = "inactive"
    mimeType = "audio/webm"
    ondataavailable?: (event: { data: Blob }) => void
    onstop?: () => void
    private listeners: { type: string; fn: (e: unknown) => void }[] = []
    start() {
      this.state = "recording"
    }
    stop() {
      this.state = "inactive"
      const e = { data: new Blob(["voice"], { type: "audio/webm" }) }
      this.ondataavailable?.(e)
      this.onstop?.()
      for (const type of ["dataavailable", "stop"])
        for (const l of this.listeners) if (l.type === type) l.fn(e)
    }
    addEventListener(type: string, fn: (e: unknown) => void) {
      this.listeners.push({ type, fn })
    }
  }
  globalThis.AudioContext = FakeAudio as unknown as typeof AudioContext
  globalThis.MediaRecorder = FakeRecorder as unknown as typeof MediaRecorder
  const track = {
    stop() {
      tracks++
    },
    addEventListener() {},
  }
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      getUserMedia: async () => ({ getTracks: () => [track], getAudioTracks: () => [track] }),
    },
  })
  return {
    processor: () => processor,
    feed: () =>
      processor?.onaudioprocess?.({
        inputBuffer: { getChannelData: () => new Float32Array(8192).fill(0.1) },
      }),
    stopped: () => tracks,
  }
}

test("Android AI Dictation coach uses the real Model row and switch, then records two native takes without a host", async () => {
  const models = nativeModel(),
    phone = nativeBubble(),
    audio = fakeAudio()
  const requests: string[] = []
  globalThis.fetch = (async (input) => {
    requests.push(String(input))
    throw new Error("No host in this test")
  }) as typeof fetch
  await mount(<BubbleSettings bridge={phone.bridge} modelBridge={models.bridge} />, async () => {
    await until(() => !!toggle(), "AI Dictation toggle visible")
    await click(toggle())
    await until(() => !!button("Show me"), "native coach opens")
    assert.equal(phone.calls.length, 0)
    assert.equal(find('[role="dialog"]'), null, "coaching does not block the settings")
    await click(button("Show me"))
    await until(() => !!button("Model, Not selected. Change model"), "real model row")
    assert.equal(toggle()?.getAttribute("aria-checked"), "false")
    await click(button("Model, Not selected. Change model"))
    await until(() => !!button("Download Fluid Speech Pro Lite"), "real model picker")
    assert.equal(find('input[type="password"]'), null)
    await click(button("Download Fluid Speech Pro Lite"))
    await until(
      () => document.body.textContent?.includes("Turn on AI Dictation") === true,
      "downloaded model selected",
    )
    assert.deepEqual(models.calls.slice(0, 2), ["download:lite", "select:lite"])
    assert.equal(phone.calls.length, 0, "downloading does not enable")
    await click(toggle())
    await until(() => !!button("Try it"), "practice offered, not started")
    assert.equal(button("Record practice take"), null)
    await click(button("Try it"))
    await until(() => !!button("Record practice take"), "practice shown")
    assert.deepEqual(phone.calls, [true])
    assert.equal(await readAIDictationSetup(), true)
    for (let i = 0; i < 2; i++) {
      await click(button("Record practice take"))
      await until(() => !!audio.processor()?.onaudioprocess, "the local PCM recorder is listening")
      assert.ok(find('[data-slot="local-dictation"]'), "the local Dune recorder is used")
      await act(async () => audio.feed())
      await click(button("Stop"))
      await until(
        () => document.body.textContent?.includes("Device words only.") === true,
        "real device mock returned the transcript",
      )
      await click(button(i === 0 ? "Next test" : "Finish"))
    }
    assert.match(document.body.textContent ?? "", /2 of 2 practice takes completed/)
    assert.equal(models.calls.filter((c) => c === "transcribe").length, 2)
    assert.equal(audio.stopped(), 2)
    assert.deepEqual(
      requests,
      [],
      "no host metadata, chat, or history request was made in setup/practice",
    )
    await click(button("Done"))
    await click(toggle())
    await click(toggle())
    assert.deepEqual(phone.calls, [true, false, true], "returning device keeps ordinary switch")
    assert.equal(button("Show me"), null)
  })
})

test("Mac coach uses the actual model picker and keeps the device off until the real toggle", async () => {
  const models = nativeModel()
  let state: HoldSettings = { enabled: false, key: ["AltRight"], look: "dune" }
  const writes: (boolean | undefined)[] = []
  const bridge: HoldBridge = {
    available: () => true,
    availability: async () => ({ available: true }),
    settings: async () => ({ ...state }),
    setSettings: async (next) => {
      state = next
      writes.push(next.localTranscription)
    },
    permissions: async () => ({ accessibility: true, inputMonitoring: true }),
    request: async () => {},
    recording: async () => {},
  }
  await mount(<HoldSettingsCard bridge={bridge} modelBridge={models.bridge} />, async () => {
    await until(() => !!toggle(), "AI Dictation toggle visible")
    await click(toggle())
    await until(() => !!button("Show me"), "native coaching offered")
    assert.deepEqual(writes, [], "merely offering help makes no settings write")
    await click(button("Show me"))
    await click(button("Model, Not selected. Change model"))
    await until(() => !!button("Download Fluid Speech Pro Lite"), "real model picker is visible")
    assert.deepEqual(writes, [false], "effective off is pinned while choosing a first model")
    await click(button("Download Fluid Speech Pro Lite"))
    await until(
      () => document.body.textContent?.includes("Turn on AI Dictation") === true,
      "ready model",
    )
    assert.deepEqual(writes, [false])
    await click(toggle())
    await until(() => !!button("Skip practice"), "native practice offered")
    assert.deepEqual(writes, [false, true])
    await click(button("Skip practice"))
    assert.equal(toggle()?.getAttribute("aria-checked"), "true")
  })
})

test("Declining native coaching leaves ordinary settings available and never enables a missing model", async () => {
  const models = nativeModel()
  const phone = nativeBubble()
  await mount(<BubbleSettings bridge={phone.bridge} modelBridge={models.bridge} />, async () => {
    await until(() => !!toggle(), "AI switch")
    await click(toggle())
    await until(() => !!button("Not now"), "offer help")
    await click(button("Not now"))
    await until(() => button("Not now") === null, "guide closes")
    assert.equal(await readAIDictationSetup(), true)
    assert.deepEqual(phone.calls, [])
    await click(toggle())
    await until(() => !!button("Download Fluid Speech Pro Lite"), "ordinary model picker")
    assert.equal(button("Show me"), null)
    await click(button("Download Fluid Speech Pro Lite"))
    await until(() => !!button("Model, Fluid Speech Pro Lite. Change model"), "model selected")
    assert.deepEqual(phone.calls, [])
    await click(toggle())
    await until(() => toggle()?.getAttribute("aria-checked") === "true", "ordinary enable")
    assert.deepEqual(phone.calls, [true])
    assert.equal(button("Try it"), null)
  })
})

test("A failed download never enables AI Dictation and coaching follows the real retry", async () => {
  const models = nativeModel(false, true)
  const phone = nativeBubble()
  await mount(<BubbleSettings bridge={phone.bridge} modelBridge={models.bridge} />, async () => {
    await until(() => !!toggle(), "AI switch")
    await click(toggle())
    await click(button("Show me"))
    await click(button("Model, Not selected. Change model"))
    await until(() => !!button("Download Fluid Speech Pro Lite"), "actual picker")
    await click(button("Download Fluid Speech Pro Lite"))
    await until(
      () => document.body.textContent?.includes("Try the download again") === true,
      "failed guide",
    )
    assert.deepEqual(phone.calls, [])
    await click(button("Model, Not selected. Change model"))
    await until(() => !!button("Download Fluid Speech Pro Lite"), "retry in actual picker")
    await click(button("Download Fluid Speech Pro Lite"))
    await until(
      () => document.body.textContent?.includes("Turn on AI Dictation") === true,
      "retry ready",
    )
    assert.deepEqual(phone.calls, [])
    await click(toggle())
    await until(() => !!button("Try it"), "enable and opt-in practice offer")
    assert.deepEqual(phone.calls, [true])
  })
})
