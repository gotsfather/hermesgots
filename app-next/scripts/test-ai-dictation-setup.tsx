import assert from "node:assert/strict"
import test, { afterEach } from "node:test"
import { act } from "react"
import { BubbleSettings } from "@/components/bubble-settings"
import { HoldSettingsCard } from "@/components/hold-settings"
import { PracticeTake } from "@/components/dictation-practice-take"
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
const globalShell = globalThis as { __TAURI_INTERNALS__?: unknown }
const realShell = globalShell.__TAURI_INTERNALS__
afterEach(async () => {
  globalThis.fetch = realFetch
  globalThis.AudioContext = realAudio
  globalThis.MediaRecorder = realRecorder
  globalShell.__TAURI_INTERNALS__ = realShell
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
function nativeModel(ready = false) {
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

test("Android AI Dictation switch opens a native-only wizard, downloads before enabling, records two device takes without a host", async () => {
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
    await until(() => !!button("Get started"), "native wizard opens")
    assert.equal(phone.calls.length, 0)
    await click(button("Get started"))
    assert.equal((button("Enable & test") as HTMLButtonElement).disabled, true)
    assert.equal(find('input[type="password"]'), null)
    await click(button("Download Fluid Speech Pro Lite"))
    await until(
      () => !(button("Enable & test") as HTMLButtonElement).disabled,
      "downloaded model selected",
    )
    assert.deepEqual(models.calls.slice(0, 2), ["download:lite", "select:lite"])
    assert.equal(phone.calls.length, 0, "downloading does not enable")
    await click(button("Enable & test"))
    await until(() => !!button("Record practice take"), "practice offered")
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
    assert.equal(button("Get started"), null)
  })
})

test("Mac AI Dictation setup uses shell preference; choosing a model does not turn it on before Enable & test", async () => {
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
    await until(() => !!button("Get started"), "native setup opens")
    assert.deepEqual(writes, [false], "effective off is pinned while choosing a first model")
    await click(button("Get started"))
    await click(button("Download Fluid Speech Pro Lite"))
    await until(() => !(button("Enable & test") as HTMLButtonElement).disabled, "ready model")
    assert.deepEqual(writes, [false])
    await click(button("Enable & test"))
    await until(() => !!button("Record practice take"), "native practice offered")
    assert.deepEqual(writes, [false, true])
    await click(button("Skip test"))
    await click(button("Skip test"))
    await click(button("Done"))
    assert.equal(toggle()?.getAttribute("aria-checked"), "true")
  })
})

test("Host STT practice reaches the selected host even with the native override enabled", async () => {
  fakeAudio()
  const native: string[] = []
  globalShell.__TAURI_INTERNALS__ = {
    invoke: async (command: string) => {
      native.push(command)
      if (command === "dictation_state")
        return {
          recommended: "lite",
          selected: "lite",
          models: [{ id: "lite", phase: "ready" }],
          cleanup: "normal",
        }
      if (command === "hold_settings")
        return { enabled: false, key: ["AltRight"], look: "dune", localTranscription: true }
      throw new Error(command)
    },
  }
  const posts: string[] = []
  globalThis.fetch = (async (input, init) => {
    const url = String(input)
    if (init?.method === "POST") posts.push(url)
    return new Response(
      JSON.stringify(
        url.endsWith("/info")
          ? { dictation: { ready: true, provider: { name: "groq" } } }
          : url.endsWith("/confirm")
            ? { text: "Host words only." }
            : { ok: true },
      ),
      { status: 200 },
    )
  }) as typeof fetch
  let result = ""
  await mount(
    <PracticeTake
      host={{ baseUrl: "https://practice-host.invalid/v1", apiKey: "mock" }}
      botId="host-bot"
      name="Hermes"
      practice={{ route: "host" }}
      index={0}
      onResult={(s) => {
        result = s
      }}
    />,
    async () => {
      await click(button("Record practice take"))
      await until(() => !!button("Stop"), "host recorder starts")
      await click(button("Stop"))
      await until(() => result === "Host words only.", "host confirms practice")
      assert.ok(posts.some((url) => url.includes("/piece?")))
      assert.ok(posts.some((url) => url.endsWith("/confirm")))
      assert.ok(posts.every((url) => url.startsWith("https://practice-host.invalid/")))
      assert.ok(!posts.some((url) => url.endsWith("/dictations") || url.includes("/runs")))
      assert.deepEqual(
        native,
        [],
        "Host STT practice never reads active device preference or native model",
      )
    },
  )
})
